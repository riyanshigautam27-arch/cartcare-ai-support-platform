import logging
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session
from app.agent.orchestrator import run_agent
from app.core.db import get_db
from app.core.deps import STAFF, current_user, staff_user
from app.core.errors import AppError, Conflict
from app.models import Escalation, InternalNote, Message, Order, Refund, Ticket, User
from app.schemas import (MessageIn, MessageOut, NoteIn, NoteOut, TicketCreate, TicketDetail, TicketOut, TicketUpdate)
from app.services.access import find_order, find_ticket
from app.services.audit import audit

router = APIRouter(prefix="/api/tickets", tags=["tickets"])
log = logging.getLogger("tickets")
PRIORITY_RANK = case({"urgent": 4, "high": 3, "medium": 2, "low": 1}, value=Ticket.priority, else_=0)


def _detail(db: Session, t: Ticket, user: User) -> TicketDetail:
    msgs = db.execute(select(Message).where(Message.ticket_id == t.id).order_by(Message.id)).scalars().all()
    refunds = db.execute(select(Refund).where(Refund.ticket_id == t.id).order_by(Refund.id)).scalars().all()
    escs = db.execute(select(Escalation).where(Escalation.ticket_id == t.id).order_by(Escalation.id)).scalars().all()
    is_staff = user.role in STAFF
    notes = db.execute(select(InternalNote).where(InternalNote.ticket_id == t.id).order_by(InternalNote.id)).scalars().all() if is_staff else None
    data = TicketDetail.model_validate({**{k: getattr(t, k) for k in ("id", "subject", "category", "status", "priority", "order_id", "order_number",
                                                                         "customer_id", "customer_name", "created_at", "updated_at", "description")},
                                        "customer": t.customer, "order": t.order, "messages": msgs, "refunds": refunds, "escalations": escs, "notes": notes})
    if not is_staff:  # customers never see staff-only fields
        for e in data.escalations:
            e.internal_note, e.context = None, None
    return data


def _ai_turn(db: Session, user: User, ticket: Ticket, text: str) -> Message:
    result = run_agent(db, user, ticket, text)
    db.refresh(ticket)
    reply = Message(ticket_id=ticket.id, sender_type="ai_agent", content=result["reply"],
                    meta={"tools": result["tools"], "injection_flagged": result["injection"]})
    db.add(reply)
    if ticket.status == "open" and any(t["name"] in ("get_order_details", "process_refund") for t in result["tools"]):
        ticket.status = "in_progress"
    db.commit()
    return reply


@router.post("", response_model=TicketDetail, status_code=201)
def create_ticket(body: TicketCreate, db: Session = Depends(get_db), user: User = Depends(current_user)):
    if user.role in STAFF:
        raise AppError(403, "forbidden", "Tickets are created by customers")
    order = find_order(db, user, body.order_id) if body.order_id else None  # 404 if not the caller's order
    t = Ticket(customer_id=user.id, order_id=order.id if order else None, subject=body.subject.strip(),
               description=body.description.strip(), category=body.category, status="open",
               priority="medium" if body.category != "refund" else "high")
    db.add(t)
    db.flush()
    db.add(Message(ticket_id=t.id, sender_type="customer", sender_id=user.id, content=t.description))
    audit(db, actor_id=user.id, actor_type="customer", action="ticket_created", entity_type="ticket", entity_id=t.id)
    db.commit()  # ticket + first message are durable before the AI is involved
    _ai_turn(db, user, t, t.description)
    return _detail(db, t, user)


@router.get("", response_model=list[TicketOut])
def list_tickets(q: str | None = Query(None, max_length=100), status: str | None = None, priority: str | None = None,
                 category: str | None = None, sort: str = Query("created_at", pattern="^(created_at|updated_at|priority|status)$"),
                 order: str = Query("desc", pattern="^(asc|desc)$"), limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                 db: Session = Depends(get_db), user: User = Depends(current_user)):
    stmt = select(Ticket).join(User, User.id == Ticket.customer_id)
    if user.role not in STAFF:
        stmt = stmt.where(Ticket.customer_id == user.id)
    if status: stmt = stmt.where(Ticket.status == status)
    if priority: stmt = stmt.where(Ticket.priority == priority)
    if category: stmt = stmt.where(Ticket.category == category)
    if q:
        like = f"%{q.strip()}%"
        cond = [Ticket.subject.ilike(like), Ticket.description.ilike(like)]
        if q.strip().lstrip("#").isdigit(): cond.append(Ticket.id == int(q.strip().lstrip("#")))
        if user.role in STAFF: cond += [User.name.ilike(like), User.email.ilike(like)]
        stmt = stmt.where(or_(*cond))
    col = PRIORITY_RANK if sort == "priority" else getattr(Ticket, sort)
    stmt = stmt.order_by(col.desc() if order == "desc" else col.asc(), Ticket.id.desc()).limit(limit).offset(offset)
    return db.execute(stmt).scalars().all()


@router.get("/{ticket_id}", response_model=TicketDetail)
def get_ticket(ticket_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    return _detail(db, find_ticket(db, user, ticket_id), user)


@router.patch("/{ticket_id}", response_model=TicketOut)
def update_ticket(ticket_id: int, body: TicketUpdate, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    t = find_ticket(db, user, ticket_id)
    changes = {}
    for f in ("status", "priority"):
        v = getattr(body, f)
        if v and v != getattr(t, f):
            changes[f] = [getattr(t, f), v]
            setattr(t, f, v)
    if changes:
        audit(db, actor_id=user.id, actor_type="staff", action="ticket_updated", entity_type="ticket", entity_id=t.id, details=changes)
        db.commit()
    return t


@router.get("/{ticket_id}/messages", response_model=list[MessageOut])
def list_messages(ticket_id: int, db: Session = Depends(get_db), user: User = Depends(current_user)):
    t = find_ticket(db, user, ticket_id)
    return db.execute(select(Message).where(Message.ticket_id == t.id).order_by(Message.id)).scalars().all()


@router.post("/{ticket_id}/messages", response_model=list[MessageOut], status_code=201)
def post_message(ticket_id: int, body: MessageIn, db: Session = Depends(get_db), user: User = Depends(current_user)):
    t = find_ticket(db, user, ticket_id)
    if t.status == "closed":
        raise Conflict("This ticket is closed. Please open a new ticket.", "ticket_closed")
    is_staff = user.role in STAFF
    msg = Message(ticket_id=t.id, sender_type="staff" if is_staff else "customer", sender_id=user.id, content=body.content.strip())
    db.add(msg)
    if not is_staff and t.status in ("resolved", "awaiting_customer"):
        t.status = "open" if t.status == "resolved" else "in_progress"
    t.updated_at = datetime.now(timezone.utc)
    db.commit()  # customer message persisted before the agent runs
    out = [msg]
    if not is_staff and t.status != "escalated":  # escalated tickets are owned by humans; no AI auto-replies
        out.append(_ai_turn(db, user, t, body.content))
    return out


@router.post("/{ticket_id}/notes", response_model=NoteOut, status_code=201)
def add_note(ticket_id: int, body: NoteIn, db: Session = Depends(get_db), user: User = Depends(staff_user)):
    t = find_ticket(db, user, ticket_id)
    n = InternalNote(ticket_id=t.id, author_id=user.id, content=body.content.strip())
    db.add(n)
    audit(db, actor_id=user.id, actor_type="staff", action="note_added", entity_type="ticket", entity_id=t.id)
    db.commit()
    return n
