import base64
import hashlib
import hmac
import json
import secrets
import time

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import Business, BusinessMembership, User
from backend.settings import settings

PASSWORD_ROUNDS = 310_000
TOKEN_TTL_SECONDS = 8 * 60 * 60


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ROUNDS)
    return f"pbkdf2_sha256${PASSWORD_ROUNDS}${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, rounds, salt_text, digest_text = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        salt = base64.urlsafe_b64decode(salt_text + "=" * (-len(salt_text) % 4))
        expected = base64.urlsafe_b64decode(digest_text + "=" * (-len(digest_text) % 4))
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, int(rounds))
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(user: User) -> str:
    header = _b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps({"sub": user.id, "ver": user.token_version, "exp": int(time.time()) + TOKEN_TTL_SECONDS}, separators=(",", ":")).encode())
    signing_input = f"{header}.{payload}".encode("ascii")
    signature = hmac.new(settings.auth_secret_key.encode(), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64(signature)}"


def get_current_user(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Please log in to continue.", headers={"WWW-Authenticate": "Bearer"})
    token = authorization[7:].strip()
    try:
        header, payload, signature = token.split(".", 2)
        signing_input = f"{header}.{payload}".encode("ascii")
        expected = _b64(hmac.new(settings.auth_secret_key.encode(), signing_input, hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected):
            raise ValueError("signature")
        body = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if not isinstance(body.get("sub"), str) or int(body.get("exp", 0)) < int(time.time()):
            raise ValueError("expired")
    except (ValueError, TypeError, json.JSONDecodeError):
        raise HTTPException(status_code=401, detail="Your session expired. Please log in again.", headers={"WWW-Authenticate": "Bearer"}) from None
    user = db.get(User, body["sub"])
    if user is None or int(body.get("ver", -1)) != user.token_version:
        raise HTTPException(status_code=401, detail="Account not found. Please log in again.", headers={"WWW-Authenticate": "Bearer"})
    return user


def require_business_access(db: Session, user: User, business_id: str) -> Business:
    business = db.scalar(
        select(Business)
        .join(BusinessMembership, BusinessMembership.business_id == Business.id)
        .where(Business.id == business_id, BusinessMembership.user_id == user.id)
    )
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found in your account.")
    return business
