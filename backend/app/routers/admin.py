from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.deps import staff_user
from app.models import AuditLog, Escalation, Refund, Ticket, User

router = APIRouter(prefix="/api", tags=["admin"])


@router.get("/admin/stats")
def stats(db: Session = Depends(get_db), user: User = Depends(staff_user)):
    count = lambda *w: db.execute(select(func.count()).select_from(Ticket).where(*w)).scalar_one()
    return {
        "total_tickets": count(), "open_tickets": count(Ticket.status.in_(("open", "in_progress", "awaiting_customer", "escalated"))),
        "resolved_tickets": count(Ticket.status.in_(("resolved", "closed"))), "escalated_tickets": count(Ticket.status == "escalated"),
        "pending_refunds": db.execute(select(func.count()).select_from(Refund).where(Refund.status == "pending_review")).scalar_one(),
        "pending_escalations": db.execute(select(func.count()).select_from(Escalation).where(Escalation.status.in_(("pending", "needs_info")))).scalar_one(),
        "refunded_amount": float(db.execute(select(func.coalesce(func.sum(Refund.amount), 0)).where(Refund.status == "processed")).scalar_one()),
    }


@router.get("/audit")
def audit_log(limit: int = 100, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    rows = db.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(min(max(limit, 1), 500))).scalars().all()
    return [{"id": r.id, "actor_id": r.actor_id, "actor_type": r.actor_type, "action": r.action, "entity_type": r.entity_type,
             "entity_id": r.entity_id, "details": r.details, "created_at": r.created_at} for r in rows]


@router.get("/health", tags=["health"])
def health(db: Session = Depends(get_db)):
    db.execute(text("select 1"))
    return {"status": "ok"}
