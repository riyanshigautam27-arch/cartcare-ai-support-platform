import os

# Must be set before the app is imported. Default: throwaway SQLite file. Run against Postgres with
#   TEST_DATABASE_URL=postgresql+psycopg://supportdesk:devpass@localhost:5432/supportdesk_test pytest
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL", "sqlite:///./test_suite.db")
os.environ["JWT_SECRET"] = "test-secret-not-for-production-use-1234567890"
os.environ["LLM_PROVIDER"] = "mock"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from app.core.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import auth as auth_router  # noqa: E402
from app.seed import CUSTOMER_PW, STAFF_PW, seed  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    seed()
    auth_router._FAILS.clear()
    yield


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def db():
    s = SessionLocal()
    yield s
    s.close()


def login(client, email, pw):
    r = client.post("/api/auth/login", json={"email": email, "password": pw})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['accecc_token']}"}


@pytest.fixture
def kabir(client):
    return login(client, "kabir.malhotra@mailbox-demo.com", CUSTOMER_PW)


@pytest.fixture
def neha(client):
    return login(client, "neha.iyer@mailbox-demo.com", CUSTOMER_PW)


@pytest.fixture
def agent(client):
    return login(client, "vikram.singh@cartcare-demo.com", STAFF_PW)


@pytest.fixture
def admin(client):
    return login(client, "ananya.rao@cartcare-demo.com", STAFF_PW)


def new_ticket(client, headers, text, category="refund", order_id=None, subject="Help with my order"):
    r = client.post("/api/tickets", headers=headers, json={"category": category, "subject": subject, "description": text, "order_id": order_id})
    assert r.status_code == 201, r.text
    return r.json()


def say(client, headers, ticket_id, text):
    r = client.post(f"/api/tickets/{ticket_id}/messages", headers=headers, json={"content": text})
    assert r.status_code == 201, r.text
    return r.json()[-1]  # last message = AI reply
