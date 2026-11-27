from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.deps import STAFF, current_user
from app.models import Order, Refund, User
from app.schemas import OrderOut, RefundOut
from app.services.access import find_order

router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.get("", response_model=list[OrderOut])
def list_orders(db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Order).order_by(Order.created_at.desc())
    if user.role not in STAFF:
        q = q.where(Order.customer_id == user.id)
    return db.execute(q.limit(200)).scalars().all()


@router.get("/{order_ref}")
def get_order(order_ref: str, db: Session = Depends(get_db), user: User = Depends(current_user)):
    order = find_order(db, user, order_ref)
    refunds = db.execute(select(Refund).where(Refund.order_id == order.id).order_by(Refund.created_at.desc())).scalars().all()
    return {"order": OrderOut.model_validate(order), "refunds": [RefundOut.model_validate(r) for r in refunds]}
