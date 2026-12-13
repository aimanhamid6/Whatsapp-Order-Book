from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.auth import get_current_user, require_business_access
from backend.database import get_db
from backend.models import Order, OrderPayment, PaymentReversal, User

router = APIRouter(prefix="/orders", tags=["orders"])


class PaymentCreate(BaseModel):
    amount_minor: int = Field(gt=0)
    method: str = Field(min_length=1, max_length=40)
    received_at: datetime | None = None
    notes: str | None = None


class RefundCreate(BaseModel):
    amount_minor: int = Field(gt=0)
    reason: str | None = Field(default=None, max_length=500)


def serialize_order(order: Order) -> dict:
    refunded = sum(reversal.amount_minor for payment in order.payments for reversal in payment.reversals)
    paid = max(0, sum(payment.amount_minor for payment in order.payments) - refunded)
    total = order.stated_total_minor
    return {
        "id": order.id,
        "business_id": order.business_id,
        "source_candidate_id": order.source_candidate_id,
        "customer_id": order.customer_id,
        "customer_name": order.customer_name,
        "customer_phone": order.customer_phone,
        "ordered_at": order.ordered_at,
        "currency": order.currency,
        "stated_total_minor": order.stated_total_minor,
        "delivery_address": order.delivery_address,
        "notes": order.notes,
        "status": order.status,
        "paid_minor": paid,
        "refunded_minor": refunded,
        "net_sales_minor": max(0, total - refunded) if total is not None else None,
        "balance_due_minor": max(0, total - paid) if total is not None else None,
        "payment_status": "unknown" if total is None else "paid" if paid >= total else "partially_paid" if paid else "unpaid",
        "payments": [
            {"id": payment.id, "amount_minor": payment.amount_minor, "method": payment.method,
             "received_at": payment.received_at.isoformat(), "notes": payment.notes,
             "refunded_minor": sum(reversal.amount_minor for reversal in payment.reversals),
             "reversals": [{"id": reversal.id, "amount_minor": reversal.amount_minor, "reason": reversal.reason, "created_at": reversal.created_at.isoformat()} for reversal in payment.reversals]}
            for payment in order.payments
        ],
        "created_at": order.created_at.isoformat(),
        "items": [
            {
                "product_name": item.product_name,
                "quantity": item.quantity,
                "unit": item.unit,
                "unit_price_minor": item.unit_price_minor,
                "line_total_minor": item.line_total_minor,
                "notes": item.notes,
            }
            for item in order.items
        ],
    }


@router.get("")
def list_orders(
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[dict]:
    require_business_access(db, user, business_id)
    rows = db.scalars(
        select(Order)
        .where(Order.business_id == business_id)
        .options(selectinload(Order.items), selectinload(Order.payments).selectinload(OrderPayment.reversals))
        .order_by(Order.created_at.desc())
        .limit(200)
    ).all()
    return [serialize_order(order) for order in rows]


@router.post("/{order_id}/payments", status_code=201)
def record_order_payment(
    order_id: str,
    payload: PaymentCreate,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.business_id == business_id)
        .options(selectinload(Order.items), selectinload(Order.payments).selectinload(OrderPayment.reversals))
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found in this business.")
    if order.stated_total_minor is None:
        raise HTTPException(status_code=422, detail="Add a confirmed order total before recording a payment.")
    paid = max(0, sum(payment.amount_minor for payment in order.payments) - sum(reversal.amount_minor for payment in order.payments for reversal in payment.reversals))
    balance = order.stated_total_minor - paid
    if payload.amount_minor > balance:
        raise HTTPException(status_code=422, detail="Payment is greater than the remaining order balance.")
    received_at = payload.received_at or datetime.now(timezone.utc)
    if received_at.tzinfo is not None:
        received_at = received_at.astimezone(timezone.utc).replace(tzinfo=None)
    payment = OrderPayment(
        business_id=business_id,
        order_id=order.id,
        amount_minor=payload.amount_minor,
        method=payload.method.strip(),
        received_at=received_at,
        notes=payload.notes,
    )
    db.add(payment)
    db.commit()
    db.expire(order, ["payments"])
    return serialize_order(order)


@router.post("/{order_id}/payments/{payment_id}/refund", status_code=201)
def reverse_order_payment(
    order_id: str,
    payment_id: str,
    payload: RefundCreate,
    business_id: str = Header(alias="X-Business-Id"),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict:
    require_business_access(db, user, business_id)
    order = db.scalar(
        select(Order)
        .where(Order.id == order_id, Order.business_id == business_id)
        .options(selectinload(Order.items), selectinload(Order.payments).selectinload(OrderPayment.reversals))
    )
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found in this business.")
    payment = next((item for item in order.payments if item.id == payment_id), None)
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found for this order.")
    already_refunded = sum(reversal.amount_minor for reversal in payment.reversals)
    refundable = payment.amount_minor - already_refunded
    if payload.amount_minor > refundable:
        raise HTTPException(status_code=422, detail="Refund is greater than the unrefunded part of this payment.")
    db.add(PaymentReversal(business_id=business_id, payment_id=payment.id, amount_minor=payload.amount_minor, reason=payload.reason))
    db.commit()
    db.expire(order, ["payments"])
    return serialize_order(order)
