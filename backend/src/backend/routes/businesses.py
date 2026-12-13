from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.auth import get_current_user
from backend.models import Business, BusinessMembership, User

router = APIRouter(prefix="/businesses", tags=["businesses"])


class BusinessCreate(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    currency: str = Field(default="PKR", min_length=3, max_length=3)


def serialize_business(business: Business) -> dict:
    return {"id": business.id, "name": business.name, "currency": business.currency, "timezone": business.timezone}


@router.get("")
def list_businesses(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    rows = db.scalars(
        select(Business).join(BusinessMembership, BusinessMembership.business_id == Business.id)
        .where(BusinessMembership.user_id == user.id).order_by(Business.created_at)
    ).all()
    return [serialize_business(item) for item in rows]


@router.post("", status_code=201)
def create_business(payload: BusinessCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    currency = payload.currency.upper()
    if not currency.isalpha():
        raise HTTPException(status_code=422, detail="Currency must be a three-letter code.")
    business = Business(name=payload.name.strip(), currency=currency)
    db.add(business)
    db.flush()
    db.add(BusinessMembership(user_id=user.id, business_id=business.id, role="owner"))
    db.commit()
    db.refresh(business)
    return serialize_business(business)
