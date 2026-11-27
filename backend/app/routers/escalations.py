from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.deps import staff_user
from app.core.errors import Conflict, NotFound
from app.models import Escalation, Message, Ticket, User
from app.schemas import EscalationDecision, EscalationOut
from app.services.audit import audit
from app.services.refunds import review_refund

router = APIRouter(prefix="/api/escalations", tags=["escalations"])


@router.get("", response_model=list[EscalationOut])
def list_escalations(status: str | None = None, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    q = select(Escalation).order_by(Escalation.id.desc()).limit(200)
    if status:
        q = q.where(Escalation.status == status)
    return db.execute(q).scalars().all()


@router.get("/{esc_id}", response_model=EscalationOut)
def get_escalation(esc_id: int, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    e = db.get(Escalation, esc_id)
    if not e:
        raise NotFound("Escalation not found")
    return e


@router.post("/{esc_id}/decision", response_model=EscalationOut)
def decide(esc_id: int, body: EscalationDecision, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    """Staff-only. approve/reject apply to the linked refund via the refund service; more_info asks the customer."""
    e = db.get(Escalation, esc_id)
    if not e:
        raise NotFound("Escalation not found")
    if e.status == "decided":
        raise Conflict("This escalation has already been decided", "already_decided")
    if body.decision in ("approve", "reject") and e.refund_id:
        review_refund(db, reviewer=user, refund_id=e.refund_id, decision=body.decision, note=body.note)
        db.refresh(e)
        return e
    ticket = db.get(Ticket, e.ticket_id)
    e.assigned_to, e.internal_note = user.id, body.note
    if body.decision == "more_info":
        e.status, e.decision = "needs_info", "more_info"
        ticket.status = "awaiting_customer"
        db.add(Message(ticket_id=ticket.id, sender_type="staff", sender_id=user.id,
                       content=body.note or "Our team needs a little more information to continue. Could you reply with more details?"))
        action = "escalation_info_requested"
    else:
        e.status, e.decision, e.decided_at = "decided", "approved" if body.decision == "approve" else "rejected", datetime.now(timezone.utc)
        ticket.status = "resolved"
        action = "escalation_" + e.decision
    audit(db, actor_id=user.id, actor_type="staff", action=action, entity_type="escalation", entity_id=e.id)
    db.commit()
    return e
