"""The four agent tools. The agent supplies ONLY the arguments in each schema. Identity (customer),
ticket and authorization are injected from the authenticated request, never from model output."""
from dataclasses import dataclass
from decimal import Decimal
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from app.core.errors import AppError
from app.models import Ticket, User
from app.services import policy
from app.services.access import find_order
from app.services.escalations import create_escalation
from app.services.refunds import request_refund

TOOL_SCHEMAS = [
    {"name": "get_order_details", "description": "Get status, delivery date, category and price of one of the customer's orders.",
     "parameters": {"type": "object", "properties": {"order_id": {"type": "string", "description": "Order ID like ORD-1001"}}, "required": ["order_id"]}},
    {"name": "search_return_policy", "description": "Search the return/refund policy for a product category.",
     "parameters": {"type": "object", "properties": {"category": {"type": "string"}}, "required": ["category"]}},
    {"name": "process_refund", "description": "Request a refund. The backend validates everything and may refuse or send it for human review.",
     "parameters": {"type": "object", "properties": {"order_id": {"type": "string"}, "amount": {"type": "number", "description": "Omit for full refund"}, "reason": {"type": "string"}}, "required": ["order_id", "reason"]}},
    {"name": "escalate_to_human", "description": "Hand the ticket to a human support agent with a summary.",
     "parameters": {"type": "object", "properties": {"ticket_id": {"type": "integer"}, "summary": {"type": "string"}, "priority": {"type": "string", "enum": ["low", "medium", "high", "urgent"]}}, "required": ["ticket_id", "summary"]}},
]


@dataclass
class ToolContext:
    db: Session
    user: User
    ticket: Ticket


def get_order_details(ctx: ToolContext, order_id: str) -> dict:
    try:
        o = find_order(ctx.db, ctx.user, order_id)
    except AppError:
        return {"ok": False, "error": "order_not_found", "message": "No order with that ID on this account."}
    except SQLAlchemyError:
        ctx.db.rollback()
        return {"ok": False, "error": "system_error", "message": "Order lookup is unavailable right now."}
    return {"ok": True, "order_id": o.order_number, "status": o.status, "delivery_date": o.delivery_date.isoformat() if o.delivery_date else None,
            "category": o.category, "item": o.item_name, "price": str(o.total_amount), "owned_by_requester": True}


def search_return_policy(ctx: ToolContext, category: str) -> dict:
    hits = policy.search(f"{category} return refund window", k=3)
    return {"ok": True, "category": category, "rules": policy.rules_for(category), "passages": hits}


def process_refund(ctx: ToolContext, order_id: str, reason: str, amount=None) -> dict:
    out = request_refund(ctx.db, customer=ctx.user, order_ref=order_id, amount=amount, reason=reason, ticket=ctx.ticket,
                         idempotency_key=f"agent:{ctx.ticket.id}:{str(order_id).upper()}", actor_type="ai_agent")
    return {"ok": out.ok, "status": out.code, "message": out.message, "refund_id": out.refund.id if out.refund else None,
            "amount": str(out.refund.amount) if out.refund else None, "escalation_id": out.escalation_id}


def escalate_to_human(ctx: ToolContext, ticket_id: int, summary: str, priority: str = "high") -> dict:
    if ticket_id != ctx.ticket.id:  # an agent can only escalate the ticket it is serving
        return {"ok": False, "error": "forbidden", "message": "Cannot escalate a different ticket."}
    try:
        esc = create_escalation(ctx.db, ticket=ctx.ticket, summary=summary, priority=priority, actor_id=ctx.user.id, actor_type="ai_agent")
        ctx.db.commit()
        return {"ok": True, "escalation_id": esc.id, "message": "Escalated to the support team."}
    except SQLAlchemyError:
        ctx.db.rollback()
        return {"ok": False, "error": "system_error", "message": "Could not create the escalation."}


REGISTRY = {"get_order_details": get_order_details, "search_return_policy": search_return_policy,
            "process_refund": process_refund, "escalate_to_human": escalate_to_human}
ALLOWED_ARGS = {t["name"]: set(t["parameters"]["properties"]) for t in TOOL_SCHEMAS}


def execute(ctx: ToolContext, name: str, args: dict) -> dict:
    """Allow-list + argument filtering: unknown tools/args from the model are dropped, not executed."""
    fn = REGISTRY.get(name)
    if not fn or not isinstance(args, dict):
        return {"ok": False, "error": "unknown_tool", "message": "Tool not available."}
    clean = {k: v for k, v in args.items() if k in ALLOWED_ARGS[name]}
    try:
        return fn(ctx, **clean)
    except TypeError:
        return {"ok": False, "error": "bad_arguments", "message": "Missing or invalid tool arguments."}
