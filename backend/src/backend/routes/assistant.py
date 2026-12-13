import logging
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.assistant_graph import ask_with_graph
from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/assistant", tags=["business assistant"])


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    thread_id: str = Field(default_factory=lambda: str(uuid4()), min_length=8, max_length=64)


class AssistantEvidence(BaseModel):
    order_id: str
    customer: str | None = None
    currency: str
    total_minor: int | None = None
    paid_minor: int | None = None
    balance_due_minor: int | None = None


class AssistantResponse(BaseModel):
    answer: str
    evidence: list[AssistantEvidence]
    agent: str
    agent_label: str
    routing_reason: str
    thread_id: str


@router.post("/messages", response_model=AssistantResponse)
def ask_business_assistant(
    payload: AssistantQuestion,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> AssistantResponse:
    require_business_access(db, user, business_id)
    try:
        result = ask_with_graph(
            db=db,
            business_id=business_id,
            user_id=user.id,
            question=payload.question.strip(),
            thread_id=payload.thread_id,
        )
        return AssistantResponse.model_validate(result)
    except Exception as exc:
        logger.exception("Business assistant graph failed: %s", type(exc).__name__)
        raise HTTPException(status_code=503, detail="The business assistant could not complete that request. Please try again.") from None
