import re

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import Order, OrderPayment, User
from backend.routes.orders import serialize_order

router = APIRouter(prefix="/assistant", tags=["business assistant"])


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


@router.post("/messages")
def ask_business_assistant(
    payload: AssistantQuestion,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    rows = db.scalars(
        select(Order).where(Order.business_id == business_id)
        .options(selectinload(Order.items), selectinload(Order.payments).selectinload(OrderPayment.reversals))
        .order_by(Order.created_at.desc()).limit(200)
    ).all()
    question = payload.question.casefold()
    orders = [serialize_order(row) for row in rows]
    active = [order for order in orders if order["status"] != "cancelled"]
    currencies = sorted({order["currency"] for order in active})

    if re.search(r"\b(due|unpaid|balance|baqi|baki|kitna dena)\b", question):
        matched = [order for order in active if order["balance_due_minor"] and order["stated_total_minor"] is not None]
        amounts = {currency: sum(o["balance_due_minor"] or 0 for o in matched if o["currency"] == currency) for currency in currencies}
        label = "Outstanding balance"
    elif re.search(r"\b(payment|paid|received|wasool|mila|jama)\b", question):
        matched = active
        amounts = {currency: sum(o["paid_minor"] for o in matched if o["currency"] == currency) for currency in currencies}
        label = "Net payments received"
    elif re.search(r"\b(sale|sales|revenue|total|orders|order|karobar)\b", question):
        matched = [order for order in active if order["stated_total_minor"] is not None]
        amounts = {currency: sum(o["net_sales_minor"] or 0 for o in matched if o["currency"] == currency) for currency in currencies}
        label = "Net sales"
    else:
        return {"answer": "I can answer questions about confirmed order totals, net sales, payments received, and outstanding balances. Try asking about one of those.", "evidence": []}

    if not matched:
        return {"answer": "I could not find confirmed records for that in this business yet.", "evidence": []}
    format_amount = lambda minor, currency: f"{currency} {minor / 100:,.2f}"
    summary = ", ".join(format_amount(value, currency) for currency, value in amounts.items())
    evidence = [{"order_id": order["id"], "customer": order["customer_name"], "currency": order["currency"], "total_minor": order["stated_total_minor"]} for order in matched[:5]]
    return {"answer": f"{label} across {len(matched)} matching confirmed order(s): {summary}.", "evidence": evidence}
