from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
import jwt
from app.core.db import get_db
from app.core.errors import AppError, Forbidden
from app.core.security import decode_token
from app.models import User

bearer = HTTPBearer(auto_error=False)
STAFF = ("agent", "admin")


def current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if not creds:
        raise AppError(401, "unauthenticated", "Authentication required")
    try:
        payload = decode_token(creds.credentials)
        user = db.get(User, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise AppError(401, "invalid_token", "Invalid or expired token")
    if not user or not user.is_active:
        raise AppError(401, "invalid_token", "Invalid or expired token")
    return user


def staff_user(user: User = Depends(current_user)) -> User:
    if user.role not in STAFF:
        raise Forbidden("Support staff access required")
    return user
