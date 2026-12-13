from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.auth import create_access_token, get_current_user, hash_password, verify_password
from backend.database import get_db
from backend.models import Business, BusinessMembership, User

router = APIRouter(prefix="/auth", tags=["authentication"])


class RegisterInput(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=128)
    business_name: str = Field(min_length=1, max_length=160)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if "@" not in normalized or "." not in normalized.rsplit("@", 1)[-1]:
            raise ValueError("Enter a valid email address.")
        return normalized


class LoginInput(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128)


def _session(user: User) -> dict:
    return {
        "access_token": create_access_token(user),
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email},
    }


@router.post("/register", status_code=201)
def register(payload: RegisterInput, db: Session = Depends(get_db)) -> dict:
    if db.scalar(select(User.id).where(User.email == payload.email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    user = User(email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.flush()

    businesses = db.scalars(select(Business).order_by(Business.created_at)).all()
    memberships = db.scalars(select(BusinessMembership.business_id)).all()
    member_business_ids = set(memberships)
    unclaimed = [item for item in businesses if item.id not in member_business_ids]
    if unclaimed:
        business = unclaimed[0]
        if business.name == "My Business":
            business.name = payload.business_name.strip()
    else:
        business = Business(name=payload.business_name.strip(), currency="PKR")
        db.add(business)
        db.flush()
    db.add(BusinessMembership(user_id=user.id, business_id=business.id, role="owner"))
    db.commit()
    db.refresh(user)
    return _session(user)


@router.post("/login")
def login(payload: LoginInput, db: Session = Depends(get_db)) -> dict:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return _session(user)


@router.post("/logout")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    user.token_version += 1
    db.commit()
    return {"ok": True}


@router.get("/me")
def me(user: User = Depends(get_current_user)) -> dict:
    return {"id": user.id, "email": user.email}
