from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models import Escalation, Message, Ticket, Refund
from app.services.audit import audit

PRIORITIES = ("low", "medium", "high", "urgent")


def create_escalation(db: Session, *, ticket: Ticket, summary: str, priority: str, actor_id, actor_type: str,
                      refund: Refund | None = None) -> Escalation:
    """Creates (or returns the existing open) escalation for the ticket/refund. Caller commits."""
    q = select(Escalation).where(Escalation.ticket_id == ticket.id, Escalation.status.in_(("pending", "needs_info")))
    if refund:
        q = q.where(Escalation.refund_id == refund.id)
    existing = db.execute(q).scalars().first()
    if existing:
        return existing
    priority = priority if priority in PRIORITIES else "high"
    recent = db.execute(select(Message).where(Message.ticket_id == ticket.id).order_by(Message.id.desc()).limit(8)).scalars().all()
    context = [{"sender": m.sender_type, "content": m.content[:500], "at": m.created_at.isoformat()} for m in reversed(recent)]
    esc = Escalation(ticket_id=ticket.id, refund_id=refund.id if refund else None, summary=summary[:1000],
                     priority=priority, status="pending", context=context)
    db.add(esc)
    ticket.status = "escalated"
    if priority in ("high", "urgent"):
        ticket.priority = priority
    db.flush()
    audit(db, actor_id=actor_id, actor_type=actor_type, action="escalation_created", entity_type="escalation",
          entity_id=esc.id, details={"ticket_id": ticket.id, "refund_id": refund.id if refund else None, "priority": priority})
    return esc
