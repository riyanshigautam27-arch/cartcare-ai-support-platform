from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.deps import STAFF, current_user, staff_user
from app.core.errors import AppError, NotFound
from app.models import Refund, Ticket, User
from app.schemas import RefundCreate, RefundOut, RefundReview
from app.services.access import find_order, find_ticket
from app.services.audit import audit
from app.services.refunds import request_refund, review_refund

router = APIRouter(prefix="/api/refunds", tags=["refunds"])
HTTP = {"order_not_found": (404, "not_found"), "duplicate_refund": (409, "duplicate_refund"), "system_error": (503, "service_unavailable")}


@router.post("", response_model=RefundOut, status_code=201)
def create_refund(body: RefundCreate, db: Session = Depends(get_db), user: User = Depends(current_user),
                  idempotency_key: str | None = Header(default=None, max_length=100)):
    """Customer refund request. Same backend service the AI agent's process_refund tool uses."""
    if user.role in STAFF:
        raise AppError(403, "forbidden", "Refunds are requested by customers")
    order = find_order(db, user, body.order_id)  # 404 for foreign/non-existent orders
    ticket = find_ticket(db, user, body.ticket_id) if body.ticket_id else None
    if not ticket:
        ticket = Ticket(customer_id=user.id, order_id=order.id, subject=f"Refund request for {order.order_number}",
                        description=body.reason, category="refund", status="open", priority="high")
        db.add(ticket)
        db.flush()
        audit(db, actor_id=user.id, actor_type="customer", action="ticket_created", entity_type="ticket", entity_id=ticket.id)
        db.commit()
    key = f"user:{user.id}:{idempotency_key}" if idempotency_key else None
    out = request_refund(db, customer=user, order_ref=order.order_number, amount=body.amount, reason=body.reason, ticket=ticket, idempotency_key=key)
    if not out.ok:
        status, code = HTTP.get(out.code, (422, "refund_not_eligible"))
        raise AppError(status, code, out.message, {"reason": out.code, "ticket_id": ticket.id, **(out.details or {})})
    return out.refund


@router.get("", response_model=list[RefundOut])
def list_refunds(status: str | None = None, db: Session = Depends(get_db), user: User = Depends(current_user)):
    q = select(Refund).order_by(Refund.id.desc()).limit(200)
    if user.role not in STAFF:
        q = q.where(Refund.requested_by == user.id)
    if status:
        q = q.where(Refund.status == status)
    return db.execute(q).scalars().all()


@router.get("/{refund_id}", response_model=RefundOut)
def get_refund(refund_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    r = db.get(Refund, refund_id)
    if not r or (user.role not in STAFF and r.requested_by != user.id):
        raise NotFound("Refund not found")
    return r


@router.post("/{refund_id}/review", response_model=RefundOut)
def review(refund_id: int, body: RefundReview, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    return review_refund(db, reviewer=user, refund_id=refund_id, decision=body.decision, note=body.note)
