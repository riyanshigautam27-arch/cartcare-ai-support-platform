"""Refund business rules. This module is the FINAL AUTHORITY on eligibility and execution.
The LLM/agent can only *request* a refund through request_refund(); it cannot set status, amount
limits or bypass any check. Payment is simulated (no real payment rails)."""
import logging
import secrets
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.errors import AppError, BadRequest, Conflict
from app.models import Order, Refund, Ticket, User
from app.services import policy
from app.services.access import find_order
from app.services.audit import audit
from app.services.escalations import create_escalation

log = logging.getLogger("refunds")
LIVE = ("processed", "pending_review")


def today() -> date:  # indirection so tests can pin the date
    return date.today()


@dataclass
class RefundOutcome:
    ok: bool
    code: str  # processed | pending_review | window_expired | not_delivered | not_refundable | invalid_amount | duplicate_refund | order_not_found | system_error
    message: str
    refund: Refund | None = None
    escalation_id: int | None = None
    replayed: bool = False
    details: dict | None = None


def _money(v) -> Decimal:
    try:
        d = Decimal(str(v)).quantize(Decimal("0.01"))
    except (InvalidOperation, ValueError):
        raise ValueError("invalid amount")
    return d


def _simulated_gateway(order: Order, amount: Decimal) -> str:
    """Stand-in for a payment provider. Always succeeds with a fake transaction reference."""
    return "SIM-" + secrets.token_hex(5).upper()


def _create_refund(db: Session, **kw) -> Refund:  # separate seam: tests simulate DB failure here
    r = Refund(**kw)
    db.add(r)
    db.flush()
    return r


def request_refund(db: Session, *, customer: User, order_ref, amount, reason: str, ticket: Ticket | None,
                   idempotency_key: str | None = None, actor_type: str = "customer") -> RefundOutcome:
    """Validate ownership, delivery, window, amount, existing refunds -> create exactly one refund record."""
    s = get_settings()
    actor_id = customer.id
    try:
        try:
            order = find_order(db, customer, order_ref)
        except AppError:
            audit(db, actor_id=actor_id, actor_type=actor_type, action="refund_rejected", entity_type="order",
                  details={"reason": "order_not_accessible"})
            db.commit()
            return RefundOutcome(False, "order_not_found", "I couldn't find that order on your account. Please check the order ID.")
        if order.customer_id != customer.id:  # staff acting for a customer is not supported through this path
            return RefundOutcome(False, "order_not_found", "I couldn't find that order on your account.")

        key = idempotency_key or f"auto:{customer.id}:{order.id}"
        prior = db.execute(select(Refund).where(Refund.idempotency_key == key)).scalars().first()
        if prior and prior.order_id == order.id:
            return RefundOutcome(True, prior.status, "This refund request was already received.", prior, replayed=True)

        def reject(code, msg, **d):
            audit(db, actor_id=actor_id, actor_type=actor_type, action="refund_rejected", entity_type="order",
                  entity_id=order.id, details={"reason": code, "ticket_id": ticket.id if ticket else None, **d})
            db.commit()
            return RefundOutcome(False, code, msg, details=d or None)

        rules = policy.rules_for(order.category)
        if order.status != "delivered" or order.delivery_date is None:
            return reject("not_delivered", f"Order {order.order_number} has not been delivered yet (status: {order.status}), so it can't be refunded. If you no longer want it, you can cancel it instead.")
        if not rules["refundable"]:
            return reject("not_refundable", f"Items in the {order.category} category aren't eligible for refunds under our policy.")
        age = (today() - order.delivery_date).days
        if age > rules["window_days"]:
            return reject("window_expired",
                          f"Order {order.order_number} was delivered {age} days ago and the {order.category} return window is {rules['window_days']} days, so it is no longer eligible for a refund.",
                          days_since_delivery=age, window_days=rules["window_days"])

        already = db.execute(select(func.coalesce(func.sum(Refund.amount), 0)).where(
            Refund.order_id == order.id, Refund.status.in_(LIVE))).scalar_one()
        if already and Decimal(already) > 0:
            return reject("duplicate_refund", f"Order {order.order_number} already has a refund processed or under review. A second refund can't be created.")
        refundable = Decimal(order.total_amount) - Decimal(already or 0)
        try:
            amt = refundable if amount in (None, "") else _money(amount)
        except ValueError:
            return reject("invalid_amount", "That refund amount isn't valid.")
        if amt <= 0 or amt > refundable:
            return reject("invalid_amount", f"The refund amount must be between ₹0.01 and the refundable amount of ₹{refundable:,.2f}.", refundable=str(refundable))

        needs_review = amt > Decimal(str(s.refund_escalation_threshold))
        try:
            refund = _create_refund(db, order_id=order.id, ticket_id=ticket.id if ticket else None, amount=amt,
                                    reason=reason[:1000], status="pending_review" if needs_review else "processed",
                                    requested_by=customer.id, idempotency_key=key,
                                    transaction_ref=None if needs_review else _simulated_gateway(order, amt))
        except IntegrityError:  # concurrent duplicate beat us to the DB constraint
            db.rollback()
            return RefundOutcome(False, "duplicate_refund", f"Order {order.order_number} already has a refund processed or under review.")
        audit(db, actor_id=actor_id, actor_type=actor_type, action="refund_requested", entity_type="refund",
              entity_id=refund.id, details={"order_id": order.id, "amount": str(amt), "status": refund.status})
        esc_id = None
        if needs_review:
            if not ticket:  # every escalation needs a ticket for staff context
                raise BadRequest("A ticket is required for refunds that need review")
            esc = create_escalation(db, ticket=ticket, refund=refund, priority="high", actor_id=actor_id, actor_type=actor_type,
                                    summary=f"Refund of ₹{amt:,.2f} for {order.order_number} ({order.item_name}) exceeds the ₹{s.refund_escalation_threshold:,.0f} auto-approval limit. Reason: {reason[:300]}")
            esc_id = esc.id
        elif ticket:
            ticket.status = "resolved"
        db.commit()
        msg = (f"Your refund of ₹{amt:,.2f} is above our automatic limit, so it has been sent to our support team for review (reference #{refund.id})."
               if needs_review else
               f"Your refund of ₹{amt:,.2f} for {order.order_number} has been processed (transaction {refund.transaction_ref}). It should reach your original payment method in 5–7 business days.")
        return RefundOutcome(True, refund.status, msg, refund, escalation_id=esc_id)
    except SQLAlchemyError as e:
        db.rollback()
        log.error("refund_db_failure type=%s", type(e).__name__)
        return RefundOutcome(False, "system_error", "A system error prevented the refund from being processed. No refund was created.")


def review_refund(db: Session, *, reviewer: User, refund_id: int, decision: str, note: str | None) -> Refund:
    """Staff decision on a refund pending review. decision: approve | reject."""
    refund = db.execute(select(Refund).where(Refund.id == refund_id).with_for_update()).scalars().first()
    if not refund:
        raise AppError(404, "not_found", "Refund not found")
    if refund.status != "pending_review":
        raise Conflict("This refund is not pending review", "refund_not_pending")
    refund.reviewed_by, refund.reviewed_at, refund.review_note = reviewer.id, datetime.now(timezone.utc), note
    if decision == "approve":
        refund.status, refund.transaction_ref = "processed", _simulated_gateway(refund.order, refund.amount)
    else:
        refund.status = "rejected"
    from app.models import Escalation, Message
    esc = db.execute(select(Escalation).where(Escalation.refund_id == refund.id, Escalation.status != "decided")).scalars().first()
    if esc:
        esc.status, esc.decision, esc.internal_note, esc.assigned_to = "decided", "approved" if decision == "approve" else "rejected", note, reviewer.id
        esc.decided_at = refund.reviewed_at
    if refund.ticket_id:
        t = db.get(Ticket, refund.ticket_id)
        t.status = "resolved"
        text = (f"Good news: our support team approved your refund of ₹{refund.amount:,.2f} (transaction {refund.transaction_ref})."
                if decision == "approve" else
                f"Our support team reviewed your refund request and couldn't approve it." + (f" Reason: {note}" if note else ""))
        db.add(Message(ticket_id=t.id, sender_type="system", content=text))
    audit(db, actor_id=reviewer.id, actor_type="staff", action="refund_approved" if decision == "approve" else "refund_rejected",
          entity_type="refund", entity_id=refund.id, details={"note_provided": bool(note)})
    db.commit()
    return refund
