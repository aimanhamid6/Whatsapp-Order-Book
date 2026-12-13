from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import Customer, Order, OrderPayment, User

router = APIRouter(prefix="/customers", tags=["customers"])


class CustomerInput(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    phone: str | None = Field(default=None, max_length=40)

    @field_validator("name")
    @classmethod
    def non_blank_name(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Name cannot be blank.")
        return value.strip()


def _summary(customer: Customer, orders: list[Order]) -> dict:
    related = [order for order in orders if order.customer_id == customer.id]
    per_currency: dict[str, dict[str, int]] = {}
    for order in related:
        summary = per_currency.setdefault(order.currency, {"total_spend_minor": 0, "paid_minor": 0, "balance_due_minor": 0})
        total = order.stated_total_minor or 0
        paid = max(0, sum(payment.amount_minor for payment in order.payments) - sum(reversal.amount_minor for payment in order.payments for reversal in payment.reversals))
        summary["total_spend_minor"] += total
        summary["paid_minor"] += paid
        summary["balance_due_minor"] += max(0, total - paid)
    return {
        "id": customer.id,
        "business_id": customer.business_id,
        "name": customer.name,
        "phone": customer.phone,
        "order_count": len(related),
        "totals_by_currency": [{"currency": currency, **values} for currency, values in sorted(per_currency.items())],
        "created_at": customer.created_at.isoformat(),
    }


@router.get("")
def list_customers(
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    require_business_access(db, user, business_id)
    customers = db.scalars(select(Customer).where(Customer.business_id == business_id).order_by(Customer.name).limit(300)).all()
    orders = db.scalars(select(Order).where(Order.business_id == business_id).options(selectinload(Order.payments).selectinload(OrderPayment.reversals)).limit(500)).all()
    return [_summary(customer, orders) for customer in customers]


@router.post("", status_code=201)
def create_customer(
    payload: CustomerInput,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    customer = Customer(business_id=business_id, name=payload.name.strip(), phone=payload.phone.strip() if payload.phone else None)
    db.add(customer)
    db.commit()
    db.refresh(customer)
    orders = db.scalars(select(Order).where(Order.business_id == business_id, Order.customer_id == customer.id).options(selectinload(Order.payments).selectinload(OrderPayment.reversals))).all()
    return _summary(customer, orders)


@router.patch("/{customer_id}")
def update_customer(
    customer_id: str,
    payload: CustomerInput,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    customer = db.scalar(select(Customer).where(Customer.id == customer_id, Customer.business_id == business_id))
    if customer is None:
        raise HTTPException(status_code=404, detail="Customer not found in this business.")
    customer.name = payload.name.strip()
    customer.phone = payload.phone.strip() if payload.phone else None
    db.commit()
    db.refresh(customer)
    orders = db.scalars(select(Order).where(Order.business_id == business_id, Order.customer_id == customer.id).options(selectinload(Order.payments).selectinload(OrderPayment.reversals))).all()
    return _summary(customer, orders)
