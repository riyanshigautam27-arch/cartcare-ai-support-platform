"""Server-side authorization helpers. Customers get 404 (never 403) for other people's records so
existence is not leaked."""
import re
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.deps import STAFF
from app.core.errors import NotFound
from app.models import Order, Ticket, User

ORDER_REF = re.compile(r"^[A-Za-z0-9-]{1,20}$")


def find_order(db: Session, user: User, ref: str | int) -> Order:
    """Order by public number (ORD-1001) or numeric id; customers can only see their own."""
    ref = str(ref).strip()
    if not ORDER_REF.match(ref):
        raise NotFound("Order not found")
    q = select(Order).where(Order.order_number == ref.upper())
    if ref.isdigit():
        q = select(Order).where((Order.order_number == f"ORD-{ref}") | (Order.id == int(ref)))
    order = db.execute(q).scalars().first()
    if not order or (user.role not in STAFF and order.customer_id != user.id):
        raise NotFound("Order not found")
    return order


def find_ticket(db: Session, user: User, ticket_id: int) -> Ticket:
    t = db.get(Ticket, ticket_id)
    if not t or (user.role not in STAFF and t.customer_id != user.id):
        raise NotFound("Ticket not found")
    return t
