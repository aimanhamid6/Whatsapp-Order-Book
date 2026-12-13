from datetime import datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from backend.models import CandidateSource, ChatImport, ChatMessage, ExtractionCandidate, Order
from backend.storage import remove_chat_file


def delete_import_data(db: Session, chat_import: ChatImport) -> str | None:
    """Delete source evidence while preserving confirmed order/payment records."""
    business_id = chat_import.business_id
    import_id = chat_import.id
    storage_key = chat_import.storage_key
    candidate_ids = select(ExtractionCandidate.id).where(
        ExtractionCandidate.business_id == business_id,
        ExtractionCandidate.chat_import_id == import_id,
    )
    db.execute(
        Order.__table__.update()
        .where(Order.business_id == business_id, Order.source_candidate_id.in_(candidate_ids))
        .values(source_candidate_id=None)
    )
    db.execute(delete(CandidateSource).where(CandidateSource.candidate_id.in_(candidate_ids)))
    db.execute(delete(ExtractionCandidate).where(
        ExtractionCandidate.business_id == business_id,
        ExtractionCandidate.chat_import_id == import_id,
    ))
    db.execute(delete(ChatMessage).where(
        ChatMessage.business_id == business_id,
        ChatMessage.chat_import_id == import_id,
    ))
    db.delete(chat_import)
    return storage_key


def purge_expired_imports(db: Session) -> int:
    expired = db.scalars(
        select(ChatImport).where(ChatImport.delete_after <= datetime.utcnow())
    ).all()
    removed = 0
    for chat_import in expired:
        storage_key = delete_import_data(db, chat_import)
        db.commit()
        remove_chat_file(storage_key)
        removed += 1
    return removed
