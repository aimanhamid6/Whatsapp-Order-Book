from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import CandidateSource, ChatImport, ChatMessage, Customer, ExtractionCandidate, Order, OrderItem, User
from backend.order_extraction import extract_orders
from backend.schemas import CandidatePayload
from backend.routes.orders import serialize_order

router = APIRouter(tags=["AI extraction"])


def _candidate_response(candidate: ExtractionCandidate) -> dict:
    source_lines = sorted(source.chat_message.source_line_number for source in candidate.sources)
    return {
        "id": candidate.id,
        "type": candidate.candidate_type,
        "status": candidate.status,
        "confidence": candidate.confidence,
        "payload": candidate.payload,
        "source_lines": source_lines,
        "sources": [
            {
                "line_number": source.chat_message.source_line_number,
                "sent_at": source.chat_message.sent_at.isoformat() if source.chat_message.sent_at else None,
                "sender": source.chat_message.sender_name,
                "body": source.chat_message.body_text,
            }
            for source in sorted(candidate.sources, key=lambda item: item.chat_message.source_line_number)
        ],
        "created_at": candidate.created_at.isoformat(),
    }


def _get_candidate(db: Session, import_id: str, candidate_id: str, business_id: str) -> ExtractionCandidate:
    candidate = db.scalar(
        select(ExtractionCandidate)
        .where(
            ExtractionCandidate.id == candidate_id,
            ExtractionCandidate.chat_import_id == import_id,
            ExtractionCandidate.business_id == business_id,
        )
        .options(selectinload(ExtractionCandidate.sources).selectinload(CandidateSource.chat_message))
    )
    if candidate is None:
        raise HTTPException(status_code=404, detail="Draft order not found.")
    return candidate


def _finish_review_if_empty(db: Session, chat_import: ChatImport) -> None:
    pending = db.scalar(
        select(ExtractionCandidate.id).where(
            ExtractionCandidate.chat_import_id == chat_import.id,
            ExtractionCandidate.business_id == chat_import.business_id,
            ExtractionCandidate.status == "needs_review",
        ).limit(1)
    )
    if pending is None:
        chat_import.status = "completed"


@router.post("/chat-imports/{import_id}/process")
def process_chat_import(
    import_id: str,
    business_id: str = Header(alias="X-Business-Id"),
    force: bool = Query(default=False),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    chat_import = db.scalar(
        select(ChatImport).where(ChatImport.id == import_id, ChatImport.business_id == business_id)
    )
    if chat_import is None:
        raise HTTPException(status_code=404, detail="Chat import not found.")

    existing = db.scalars(
        select(ExtractionCandidate)
        .where(ExtractionCandidate.business_id == business_id, ExtractionCandidate.chat_import_id == import_id)
        .options(selectinload(ExtractionCandidate.sources).selectinload(CandidateSource.chat_message))
        .order_by(ExtractionCandidate.created_at)
    ).all()
    if existing and not force:
        return {"provider": None, "model": None, "already_processed": True,
                "orders": [_candidate_response(candidate) for candidate in existing]}
    if chat_import.status == "completed" and not force:
        return {"provider": None, "model": None, "already_processed": True, "orders": []}
    if force and existing:
        candidate_ids = select(ExtractionCandidate.id).where(
            ExtractionCandidate.business_id == business_id,
            ExtractionCandidate.chat_import_id == import_id,
        )
        db.execute(delete(CandidateSource).where(CandidateSource.candidate_id.in_(candidate_ids)))
        db.execute(delete(ExtractionCandidate).where(
            ExtractionCandidate.business_id == business_id,
            ExtractionCandidate.chat_import_id == import_id,
        ))
        db.commit()

    messages = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.business_id == business_id, ChatMessage.chat_import_id == import_id)
        .order_by(ChatMessage.source_line_number)
    ).all()
    if not messages:
        raise HTTPException(status_code=422, detail="This import has no parsed messages to process.")

    message_data = [{
        "line_number": message.source_line_number,
        "sent_at": message.sent_at.isoformat() if message.sent_at else None,
        "sender": message.sender_name,
        "body": message.body_text,
    } for message in messages]
    source_by_line = {message.source_line_number: message for message in messages[-100:]}
    chat_import.status = "processing"
    db.commit()
    try:
        extraction, provider, model, chunks_processed = extract_orders(message_data)
        created_count = 0
        for order in extraction.orders:
            source_lines = sorted({line for line in order.source_lines if line in source_by_line})
            if not source_lines or not order.items:
                continue
            payload = order.model_dump(exclude={"confidence", "source_lines"})
            candidate = ExtractionCandidate(
                business_id=business_id,
                chat_import_id=import_id,
                candidate_type="order",
                status="needs_review",
                payload=payload,
                confidence=order.confidence,
            )
            db.add(candidate)
            db.flush()
            created_count += 1
            for line_number in source_lines:
                db.add(CandidateSource(candidate_id=candidate.id, chat_message_id=source_by_line[line_number].id))
        chat_import.status = "review_ready" if created_count else "completed"
        db.commit()
    except Exception as exc:
        db.rollback()
        failed_import = db.get(ChatImport, import_id)
        if failed_import is not None:
            failed_import.status = "failed"
            db.commit()
        if isinstance(exc, RuntimeError) and str(exc).startswith("Add an OpenRouter or Groq API key"):
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=502, detail="AI providers could not return a usable order response. Check backend logs for the provider, failure stage, and safe validation details.") from exc

    candidates = db.scalars(
        select(ExtractionCandidate)
        .where(ExtractionCandidate.business_id == business_id, ExtractionCandidate.chat_import_id == import_id)
        .options(selectinload(ExtractionCandidate.sources).selectinload(CandidateSource.chat_message))
        .order_by(ExtractionCandidate.created_at)
    ).all()
    return {
        "provider": provider,
        "model": model,
        "already_processed": False,
        "orders": [_candidate_response(candidate) for candidate in candidates],
        "message_limit": 100,
        "messages_considered": min(len(messages), 100),
        "older_messages_skipped": max(len(messages) - 100, 0),
        "chunks_processed": chunks_processed,
    }


@router.get("/chat-imports/{import_id}/candidates")
def list_import_candidates(
    import_id: str,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    require_business_access(db, user, business_id)
    rows = db.scalars(
        select(ExtractionCandidate)
        .where(ExtractionCandidate.business_id == business_id, ExtractionCandidate.chat_import_id == import_id)
        .options(selectinload(ExtractionCandidate.sources).selectinload(CandidateSource.chat_message))
        .order_by(ExtractionCandidate.created_at)
    ).all()
    return [_candidate_response(candidate) for candidate in rows]


@router.patch("/chat-imports/{import_id}/candidates/{candidate_id}")
def update_candidate(
    import_id: str,
    candidate_id: str,
    payload: CandidatePayload,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    candidate = _get_candidate(db, import_id, candidate_id, business_id)
    if candidate.status != "needs_review":
        raise HTTPException(status_code=409, detail="Only draft orders awaiting review can be edited.")
    candidate.payload = payload.model_dump(mode="json")
    db.commit()
    db.refresh(candidate)
    return _candidate_response(_get_candidate(db, import_id, candidate_id, business_id))


@router.post("/chat-imports/{import_id}/candidates/{candidate_id}/approve")
def approve_candidate(
    import_id: str,
    candidate_id: str,
    payload: CandidatePayload,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    candidate = _get_candidate(db, import_id, candidate_id, business_id)
    existing_order = db.scalar(select(Order).where(Order.source_candidate_id == candidate.id))
    if existing_order is not None:
        return {"already_approved": True, "order": serialize_order(existing_order)}
    if candidate.status != "needs_review":
        raise HTTPException(status_code=409, detail="This draft is no longer awaiting review.")
    if not candidate.sources:
        raise HTTPException(status_code=422, detail="This draft has no source message evidence and cannot be confirmed safely.")
    chat_import = db.get(ChatImport, import_id)
    if chat_import is None:
        raise HTTPException(status_code=404, detail="Chat import not found.")

    data = payload.model_dump(mode="json")
    try:
        customer = None
        if data["customer_name"] or data["customer_phone"]:
            customer = Customer(
                business_id=business_id,
                name=data["customer_name"] or "Customer not identified",
                phone=data["customer_phone"],
            )
            db.add(customer)
            db.flush()
        order = Order(
            business_id=business_id,
            source_candidate_id=candidate.id,
            customer_id=customer.id if customer else None,
            customer_name=data["customer_name"],
            customer_phone=data["customer_phone"],
            ordered_at=data["ordered_at"],
            currency=data["currency"],
            stated_total_minor=data["stated_total_minor"],
            delivery_address=data["delivery_address"],
            notes=data["notes"],
        )
        db.add(order)
        db.flush()
        for item in data["items"]:
            db.add(OrderItem(order_id=order.id, **item))
        candidate.payload = data
        candidate.status = "approved"
        db.flush()
        _finish_review_if_empty(db, chat_import)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(order)
    return {"already_approved": False, "order": serialize_order(order)}


@router.post("/chat-imports/{import_id}/candidates/{candidate_id}/reject")
def reject_candidate(
    import_id: str,
    candidate_id: str,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    candidate = _get_candidate(db, import_id, candidate_id, business_id)
    if candidate.status == "approved":
        raise HTTPException(status_code=409, detail="An approved order cannot be rejected as a draft.")
    if candidate.status == "needs_review":
        candidate.status = "rejected"
        db.flush()
        chat_import = db.get(ChatImport, import_id)
        if chat_import is not None:
            _finish_review_if_empty(db, chat_import)
        db.commit()
    return _candidate_response(_get_candidate(db, import_id, candidate_id, business_id))
