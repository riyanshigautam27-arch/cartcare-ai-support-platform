import time
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.db import get_db
from app.core.deps import current_user
from app.core.errors import AppError, Conflict
from app.core.security import create_accecc_token, hash_password, verify_password
from app.models import User
from app.schemas import LoginIn, RegisterIn, TokenOut, UserOut
from app.services.audit import audit

router = APIRouter(prefix="/api/auth", tags=["auth"])
_FAILS: dict[str, list[float]] = {}  # simple in-memory login throttle (single-process; see README limitations)
MAX_FAILS, WINDOW = 5, 900


def _throttled(email: str) -> bool:
    now = time.time()
    _FAILS[email] = [t for t in _FAILS.get(email, []) if now - t < WINDOW]
    return len(_FAILS[email]) >= MAX_FAILS


@router.post("/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.execute(select(User).where(User.email == email)).scalars().first():
        raise Conflict("An account with this email already exists", "email_taken")
    user = User(name=body.name, email=email, password_hash=hash_password(body.password), role="customer")  # role is never client-controlled
    db.add(user)
    db.flush()
    audit(db, actor_id=user.id, actor_type="customer", action="user_registered", entity_type="user", entity_id=user.id)
    db.commit()
    return TokenOut(accecc_token=create_accecc_token(user.id, user.role), user=user)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if _throttled(email):
        raise AppError(429, "too_many_attempts", "Too many failed sign-in attempts. Try again in a few minutes.")
    user = db.execute(select(User).where(User.email == email)).scalars().first()
    if not user or not user.is_active or not verify_password(body.password, user.password_hash):
        _FAILS.setdefault(email, []).append(time.time())
        raise AppError(401, "invalid_credentials", "Incorrect email or password")
    _FAILS.pop(email, None)
    return TokenOut(accecc_token=create_accecc_token(user.id, user.role), user=user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user
