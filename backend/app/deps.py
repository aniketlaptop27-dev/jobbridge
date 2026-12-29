from collections.abc import Callable

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.db import get_db
from app.errors import AppError, forbidden, unauthorized
from app.models import Role, User
from app.security import decode_access_token

_bearer = HTTPBearer(auto_error=False)


def _unauthorized() -> AppError:
    return unauthorized("Sign in to continue")


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise _unauthorized()
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
    except jwt.ExpiredSignatureError:
        # A separate code, so the web app can say "your session expired" instead of a vague error.
        raise unauthorized(
            "Your session has expired. Sign in again.", code="token_expired"
        ) from None
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise _unauthorized() from None
    user = db.get(User, user_id)
    if user is None:
        raise _unauthorized()
    return user


def require_role(*roles: Role) -> Callable[..., User]:
    """Route dependency: `user: User = Depends(require_role(Role.RECRUITER))`."""

    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            allowed = " or ".join(r.value for r in roles)
            raise forbidden(f"Only a {allowed} can do this")
        return user

    return checker
