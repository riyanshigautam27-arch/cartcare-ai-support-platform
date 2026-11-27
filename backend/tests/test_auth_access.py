from sqlalchemy import select
from app.models import User
from tests.conftest import login, new_ticket, say


def test_register_and_login(client, db):
    r = client.post("/api/auth/register", json={"name": "Test User", "email": "New@Mailbox-Demo.com", "password": "Passw0rdX1"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "customer"
    assert r.json()["user"]["email"] == "new@mailbox-demo.com"
    u = db.execute(select(User).where(User.email == "new@mailbox-demo.com")).scalar_one()
    assert u.password_hash.startswith("$argon2") and "Passw0rdX1" not in u.password_hash
    assert login(client, "new@mailbox-demo.com", "Passw0rdX1")


def test_register_cannot_choose_role_and_validates(client):
    r = client.post("/api/auth/register", json={"name": "Evil", "email": "evil@mailbox-demo.com", "password": "Passw0rdX1", "role": "admin"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "customer"
    assert client.post("/api/auth/register", json={"name": "A", "email": "bad", "password": "short"}).status_code == 422
    dup = client.post("/api/auth/register", json={"name": "Dup User", "email": "kabir.malhotra@mailbox-demo.com", "password": "Passw0rdX1"})
    assert dup.status_code == 409 and dup.json()["error"]["code"] == "email_taken"


def test_invalid_login_and_throttle(client):
    r = client.post("/api/auth/login", json={"email": "kabir.malhotra@mailbox-demo.com", "password": "wrong-pass"})
    assert r.status_code == 401 and r.json()["error"]["code"] == "invalid_credentials"
    nouser = client.post("/api/auth/login", json={"email": "ghost@mailbox-demo.com", "password": "wrong-pass"})
    assert nouser.json()["error"]["message"] == r.json()["error"]["message"]  # no user enumeration
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "kabir.malhotra@mailbox-demo.com", "password": "wrong-pass"})
    assert client.post("/api/auth/login", json={"email": "kabir.malhotra@mailbox-demo.com", "password": "Customer@123"}).status_code == 429


def test_unauthenticated_and_tampered_token_blocked(client, kabir):
    for path in ("/api/orders", "/api/tickets", "/api/refunds", "/api/escalations", "/api/admin/stats"):
        assert client.get(path).status_code == 401
    bad = {"Authorization": kabir["Authorization"][:-3] + "abc"}
    assert client.get("/api/orders", headers=bad).status_code == 401


def test_customer_cannot_access_other_customers_order(client, kabir):
    other = client.get("/api/orders/ORD-2001", headers=kabir)
    missing = client.get("/api/orders/ORD-9999", headers=kabir)
    assert other.status_code == 404 and missing.status_code == 404
    assert other.json() == missing.json()  # identical response: existence is not leaked
    assert "Smartwatch" not in other.text and "Neha" not in other.text
    assert {o["order_number"] for o in client.get("/api/orders", headers=kabir).json()} == {"ORD-1001", "ORD-1002", "ORD-1003", "ORD-1004", "ORD-1005"}
    assert client.get("/api/orders/ORD-1001", headers=kabir).status_code == 200


def test_customer_cannot_access_other_customers_ticket(client, kabir, neha):
    t = new_ticket(client, neha, "Question about ORD-2002 sizing please", category="product")
    assert client.get(f"/api/tickets/{t['id']}", headers=kabir).status_code == 404
    assert client.get(f"/api/tickets/{t['id']}/messages", headers=kabir).status_code == 404
    assert client.post(f"/api/tickets/{t['id']}/messages", headers=kabir, json={"content": "hi there"}).status_code == 404
    assert t["id"] not in [x["id"] for x in client.get("/api/tickets", headers=kabir).json()]


def test_cannot_create_ticket_or_refund_on_foreign_order(client, kabir):
    r = client.post("/api/tickets", headers=kabir, json={"category": "refund", "subject": "Refund foreign", "description": "refund please for this order", "order_id": "ORD-2001"})
    assert r.status_code == 404
    r = client.post("/api/refunds", headers=kabir, json={"order_id": "ORD-2002", "reason": "I want a refund please"})
    assert r.status_code == 404


def test_customer_cannot_use_staff_endpoints(client, kabir, agent):
    assert client.get("/api/escalations", headers=kabir).status_code == 403
    assert client.get("/api/admin/stats", headers=kabir).status_code == 403
    assert client.get("/api/audit", headers=kabir).status_code == 403
    t = new_ticket(client, kabir, "Need help with something about ORD-1005", category="product")
    assert client.patch(f"/api/tickets/{t['id']}", headers=kabir, json={"status": "closed"}).status_code == 403
    assert client.post(f"/api/tickets/{t['id']}/notes", headers=kabir, json={"content": "x"}).status_code == 403
    assert client.get("/api/escalations", headers=agent).status_code == 200


def test_ticket_creation_validation_and_message_persistence(client, kabir, neha):
    bad = client.post("/api/tickets", headers=kabir, json={"category": "nope", "subject": "x", "description": "short"})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "validation_error"
    t = new_ticket(client, kabir, "Where is ORD-1004? It has not arrived.", category="delivery", order_id="ORD-1004")
    assert t["order_number"] == "ORD-1004" and t["status"] in ("open", "in_progress")
    say(client, kabir, t["id"], "Also, how long is the return window for cookware?")
    msgs = client.get(f"/api/tickets/{t['id']}/messages", headers=kabir).json()
    assert [m["sender_type"] for m in msgs] == ["customer", "ai_agent", "customer", "ai_agent"]
    assert msgs[0]["content"].startswith("Where is ORD-1004")
    # reopen later: history still there for the owner
    assert len(client.get(f"/api/tickets/{t['id']}", headers=kabir).json()["messages"]) == 4


def test_staff_can_search_filter_and_see_notes_customers_cannot(client, kabir, agent):
    t = new_ticket(client, kabir, "Where is ORD-1004? It has not arrived.", category="delivery")
    assert client.post(f"/api/tickets/{t['id']}/notes", headers=agent, json={"content": "Checked courier: delayed"}).status_code == 201
    staff_view = client.get(f"/api/tickets/{t['id']}", headers=agent).json()
    assert staff_view["notes"][0]["content"] == "Checked courier: delayed"
    assert client.get(f"/api/tickets/{t['id']}", headers=kabir).json()["notes"] is None
    assert any(x["id"] == t["id"] for x in client.get("/api/tickets?q=Kabir", headers=agent).json())
    assert all(x["category"] == "refund" for x in client.get("/api/tickets?category=refund", headers=agent).json())
    assert client.get("/api/tickets?sort=priority&order=desc", headers=agent).status_code == 200
    assert client.patch(f"/api/tickets/{t['id']}", headers=agent, json={"status": "in_progress", "priority": "urgent"}).json()["priority"] == "urgent"
    assert client.get("/api/admin/stats", headers=agent).json()["total_tickets"] >= 4
