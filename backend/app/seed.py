"""Idempotent demo seed. DEV-ONLY credentials (documented in README). Dates are relative to today so
the return-window scenarios always behave the same. Run: python -m app.seed"""
from datetime import timedelta
from decimal import Decimal
from sqlalchemy import select
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import Escalation, InternalNote, Message, Order, Refund, Ticket, User
from app.services.refunds import today

CUSTOMER_PW, STAFF_PW = "Customer@123", "Admin@12345"  # dev only


def seed(db=None) -> bool:
    own = db is None
    db = db or SessionLocal()
    try:
        if db.execute(select(User.id).limit(1)).first():
            return False
        d = today()
        mk = lambda n, e, r, pw: User(name=n, email=e, role=r, password_hash=hash_password(pw))
        admin, agent = mk("Ananya Rao", "ananya.rao@cartcare-demo.com", "admin", STAFF_PW), mk("Vikram Singh", "vikram.singh@cartcare-demo.com", "agent", STAFF_PW)
        kabir, neha = mk("Kabir Malhotra", "kabir.malhotra@mailbox-demo.com", "customer", CUSTOMER_PW), mk("Neha Iyer", "neha.iyer@mailbox-demo.com", "customer", CUSTOMER_PW)
        db.add_all([admin, agent, kabir, neha]); db.flush()

        def order(num, cust, item, cat, amt, status, days_ago):
            o = Order(order_number=num, customer_id=cust.id, item_name=item, category=cat, total_amount=Decimal(amt), status=status,
                      delivery_date=d - timedelta(days=days_ago) if days_ago is not None else None)
            db.add(o); return o
        o1 = order("ORD-1001", kabir, "JBL Tune 510BT Headphones", "electronics", "2499.00", "delivered", 3)
        o2 = order("ORD-1002", kabir, "HP Pavilion 14 Laptop", "electronics", "64990.00", "delivered", 5)
        o3 = order("ORD-1003", kabir, "Levi's Trucker Jacket", "fashion", "3299.00", "delivered", 45)
        o4 = order("ORD-1004", kabir, "Hawkins Pressure Cooker Set", "home", "1899.00", "shipped", None)
        o5 = order("ORD-1005", kabir, "Atomic Habits (Paperback)", "books", "499.00", "delivered", 2)
        p1 = order("ORD-2001", neha, "boAt Wave Smartwatch", "electronics", "8999.00", "delivered", 4)
        p2 = order("ORD-2002", neha, "Adidas Running Shoes", "fashion", "4599.00", "delivered", 10)
        p3 = order("ORD-2003", neha, "Mamaearth Skincare Combo", "beauty", "1299.00", "delivered", 6)
        db.flush()

        def ticket(cust, order_, subj, desc, cat, status, prio, convo):
            t = Ticket(customer_id=cust.id, order_id=order_.id if order_ else None, subject=subj, description=desc, category=cat, status=status, priority=prio)
            db.add(t); db.flush()
            for sender, text in convo:
                db.add(Message(ticket_id=t.id, sender_type=sender, content=text))
            return t
        t1 = ticket(kabir, o4, "Where is my cookware set?", "My order ORD-1004 hasn't arrived yet. Can you tell me the status?", "delivery", "open", "medium", [
            ("customer", "My order ORD-1004 hasn't arrived yet. Can you tell me the status?"),
            ("ai_agent", "Order ORD-1004 (Hawkins Pressure Cooker Set, ₹1,899.00) is currently **shipped**. Would you like help with a refund or return?")])
        t2 = ticket(neha, p1, "Smartwatch stopped charging", "My boAt Wave watch (ORD-2001) stopped charging after 3 days. I want a refund.", "refund", "escalated", "high", [
            ("customer", "My boAt Wave watch (ORD-2001) stopped charging after 3 days. I want a refund."),
            ("ai_agent", "Your refund of ₹8,999.00 is above our automatic limit, so it has been sent to our support team for review.")])
        t3 = ticket(neha, p3, "Skincare combo refund", "Please refund ORD-2003, the products were not what I expected.", "refund", "resolved", "medium", [
            ("customer", "Please refund ORD-2003, the products were not what I expected."),
            ("ai_agent", "Your refund of ₹1,299.00 for ORD-2003 has been processed. It should reach your original payment method in 5–7 business days.")])
        r2 = Refund(order_id=p1.id, ticket_id=t2.id, amount=Decimal("8999.00"), reason="Watch stopped charging", status="pending_review", requested_by=neha.id, idempotency_key="seed:ORD-2001")
        r3 = Refund(order_id=p3.id, ticket_id=t3.id, amount=Decimal("1299.00"), reason="Not as expected", status="processed", requested_by=neha.id, idempotency_key="seed:ORD-2003", transaction_ref="SIM-SEED0001")
        db.add_all([r2, r3]); db.flush()
        db.add(Escalation(ticket_id=t2.id, refund_id=r2.id, priority="high", status="pending",
                          summary="Refund of ₹8,999.00 for ORD-2001 (boAt Wave Smartwatch) exceeds the ₹5,000 auto-approval limit. Reason: Watch stopped charging",
                          context=[{"sender": "customer", "content": t2.description, "at": ""}]))
        db.add(InternalNote(ticket_id=t2.id, author_id=agent.id, content="Customer is within the 10-day electronics window. Checking warranty replacement option."))
        db.commit()
        return True
    finally:
        if own:
            db.close()


if __name__ == "__main__":
    print("seeded" if seed() else "already seeded, skipped")
