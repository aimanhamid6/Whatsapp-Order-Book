import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.routes.imports import router as imports_router
from backend.routes.businesses import router as businesses_router
from backend.routes.extraction import router as extraction_router
from backend.routes.orders import router as orders_router
from backend.routes.auth import router as auth_router
from backend.routes.customers import router as customers_router
from backend.routes.assistant import router as assistant_router
from backend.settings import settings
from backend.database import Base, SessionLocal, engine
from backend.models import Business
from sqlalchemy import inspect
from backend.import_cleanup import purge_expired_imports

logger = logging.getLogger(__name__)


def _upgrade_existing_schema() -> None:
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    with engine.begin() as connection:
        if "users" in tables:
            user_columns = {column["name"] for column in inspector.get_columns("users")}
            if "token_version" not in user_columns:
                connection.exec_driver_sql("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0")
        if "businesses" in tables:
            business_columns = {column["name"] for column in inspector.get_columns("businesses")}
            if "timezone" not in business_columns:
                connection.exec_driver_sql("ALTER TABLE businesses ADD COLUMN timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Karachi'")
        if "orders" in tables:
            order_columns = {column["name"] for column in inspector.get_columns("orders")}
            if "customer_id" not in order_columns:
                connection.exec_driver_sql("ALTER TABLE orders ADD COLUMN customer_id VARCHAR(36)")
            if "customer_phone" not in order_columns:
                connection.exec_driver_sql("ALTER TABLE orders ADD COLUMN customer_phone VARCHAR(40)")
            connection.exec_driver_sql("CREATE INDEX IF NOT EXISTS ix_orders_customer_id ON orders (customer_id)")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.environment.lower() == "production" and (
        len(settings.auth_secret_key) < 32
        or "change-before-deployment" in settings.auth_secret_key
        or "replace-with" in settings.auth_secret_key
    ):
        raise RuntimeError("Set a unique AUTH_SECRET_KEY before starting in production.")
    Base.metadata.create_all(bind=engine)
    _upgrade_existing_schema()
    with SessionLocal() as db:
        if db.query(Business).count() == 0:
            db.add(Business(name="My Business", currency="PKR"))
            db.commit()
    cleanup_task = asyncio.create_task(_retention_cleanup_loop())
    yield
    cleanup_task.cancel()
    with suppress(asyncio.CancelledError):
        await cleanup_task


async def _retention_cleanup_loop() -> None:
    while True:
        try:
            with SessionLocal() as db:
                removed = purge_expired_imports(db)
            if removed:
                logger.info("Expired chat imports purged: count=%s", removed)
        except Exception:
            logger.exception("Scheduled chat retention cleanup failed")
        await asyncio.sleep(3600)

app = FastAPI(
    title="WhatsApp Order Book API",
    version="0.1.0",
    description="API for importing and organizing WhatsApp order chats.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list({settings.frontend_origin, "http://localhost:3000", "http://127.0.0.1:3000"}),
    allow_origin_regex=r"^http://(localhost|127\.0\.0\.1):300[0-3]$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Business-Id"],
)

app.include_router(imports_router, prefix="/api/v1")
app.include_router(businesses_router, prefix="/api/v1")
app.include_router(extraction_router, prefix="/api/v1")
app.include_router(orders_router, prefix="/api/v1")
app.include_router(auth_router, prefix="/api/v1")
app.include_router(customers_router, prefix="/api/v1")
app.include_router(assistant_router, prefix="/api/v1")


@app.get("/api/v1/health", tags=["system"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "whatsapp-order-book-api"}
