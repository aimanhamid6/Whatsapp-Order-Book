import calendar
import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.chat_parser import parse_whatsapp_export
from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import ChatImport, ChatMessage, User
from backend.import_cleanup import delete_import_data
from backend.settings import settings
from backend.storage import remove_chat_file, store_chat_file

router = APIRouter(tags=["chat imports"])


def _six_months_from(value: datetime) -> datetime:
    month = value.month - 1 + 6
    year = value.year + month // 12
    month = month % 12 + 1
    day = min(value.day, calendar.monthrange(year, month)[1])
    return value.replace(year=year, month=month, day=day)


def _message_data(message: ChatMessage | dict) -> dict:
    sent_at = message.sent_at if isinstance(message, ChatMessage) else message["sent_at"]
    return {
        "line_number": message.source_line_number if isinstance(message, ChatMessage) else message["line_number"],
        "sent_at": sent_at.isoformat() if sent_at else None,
        "sender": message.sender_name if isinstance(message, ChatMessage) else message["sender"],
        "body": message.body_text if isinstance(message, ChatMessage) else message["body"],
    }


def _serialize_import(chat_import: ChatImport, messages: list[ChatMessage], *, duplicate: bool = False) -> dict:
    return {
        "import_id": chat_import.id,
        "business_id": chat_import.business_id,
        "filename": chat_import.original_filename,
        "status": chat_import.status,
        "duplicate": duplicate,
        "total_messages": chat_import.message_count,
        "warnings": [],
        "preview": [_message_data(message) for message in messages[:20]],
    }


@router.post("/chat-imports", status_code=201)
async def create_chat_import(
    file: UploadFile = File(...),
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    business = require_business_access(db, user, business_id)

    filename = file.filename or "chat.txt"
    if not filename.lower().endswith(".txt"):
        raise HTTPException(status_code=415, detail="Please upload a WhatsApp TXT export.")

    content = await file.read(settings.upload_limit_bytes + 1)
    if len(content) > settings.upload_limit_bytes:
        raise HTTPException(status_code=413, detail="The file is larger than the 10 MB upload limit.")
    if not content.strip():
        raise HTTPException(status_code=422, detail="The uploaded file is empty.")
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(status_code=422, detail="The TXT file must use UTF-8 text encoding.") from exc

    checksum = hashlib.sha256(content).hexdigest()
    existing = db.scalar(
        select(ChatImport)
        .where(ChatImport.business_id == business_id, ChatImport.file_sha256 == checksum)
        .options(selectinload(ChatImport.messages))
    )
    if existing:
        return _serialize_import(existing, existing.messages, duplicate=True)

    parsed, warnings = parse_whatsapp_export(text)
    uploaded_at = datetime.now(timezone.utc).replace(tzinfo=None)
    storage_key = store_chat_file(content)
    chat_import = ChatImport(
        business_id=business_id,
        original_filename=filename[:255],
        storage_key=storage_key,
        file_sha256=checksum,
        file_size_bytes=len(content),
        status="uploaded",
        message_count=len(parsed),
        uploaded_at=uploaded_at,
        delete_after=_six_months_from(uploaded_at),
    )
    try:
        db.add(chat_import)
        db.flush()
        for message in parsed:
            db.add(ChatMessage(
                business_id=business_id,
                chat_import_id=chat_import.id,
                source_line_number=message["line_number"],
                sent_at=message["sent_at"],
                sender_name=message["sender"],
                body_text=message["body"],
            ))
        db.commit()
        db.refresh(chat_import)
        db.refresh(chat_import, attribute_names=["messages"])
    except Exception:
        db.rollback()
        remove_chat_file(storage_key)
        raise

    response = _serialize_import(chat_import, chat_import.messages)
    response["warnings"] = warnings
    return response


@router.get("/chat-imports")
def list_chat_imports(
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    require_business_access(db, user, business_id)
    rows = db.scalars(
        select(ChatImport)
        .where(ChatImport.business_id == business_id)
        .order_by(ChatImport.uploaded_at.desc())
    ).all()
    return [
        {"import_id": row.id, "filename": row.original_filename, "status": row.status,
         "total_messages": row.message_count, "uploaded_at": row.uploaded_at.isoformat()}
        for row in rows
    ]


@router.get("/chat-imports/{import_id}")
def get_chat_import(
    import_id: str,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    row = db.scalar(
        select(ChatImport)
        .where(ChatImport.id == import_id, ChatImport.business_id == business_id)
        .options(selectinload(ChatImport.messages))
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Chat import not found.")
    return _serialize_import(row, row.messages)


@router.delete("/chat-imports/{import_id}", status_code=204)
def delete_chat_import(
    import_id: str,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> None:
    require_business_access(db, user, business_id)
    row = db.scalar(
        select(ChatImport).where(ChatImport.id == import_id, ChatImport.business_id == business_id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="Chat import not found.")

    storage_key = delete_import_data(db, row)
    db.commit()
    remove_chat_file(storage_key)
