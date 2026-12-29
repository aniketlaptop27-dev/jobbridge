from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.errors import conflict, unauthorized
from app.models import User
from app.ratelimit import RateLimiter, check, client_ip
from app.schemas import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    hash_password,
    verify_password,
)

router = APIRouter(tags=["auth"])

_settings = get_settings()
# Per email and address: slows down guessing one account's password.
login_per_account = RateLimiter(_settings.login_rate_limit, 60)
# Per address: slows down trying many accounts from one place.
login_per_ip = RateLimiter(_settings.login_rate_limit * 3, 60)
register_per_ip = RateLimiter(_settings.register_rate_limit, 3600)
LIMITERS = (login_per_account, login_per_ip, register_per_ip)


@router.post("/auth/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, request: Request, db: Session = Depends(get_db)) -> User:
    check(register_per_ip, client_ip(request))
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise conflict("email_taken", "An account with this email already exists")
    user = User(
        email=body.email,
        password_hash=hash_password(body.password),
        full_name=body.full_name,
        role=body.role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # two sign-ups with the same email at the same moment
        db.rollback()
        raise conflict("email_taken", "An account with this email already exists") from None
    db.refresh(user)
    return user


@router.post("/auth/login", response_model=TokenResponse)
def login(body: LoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    ip = client_ip(request)
    check(login_per_ip, ip)
    check(login_per_account, f"{ip}|{body.email.lower()}")
    user = db.scalar(select(User).where(User.email == body.email))
    # Always run one hash check so response time doesn't reveal whether the email exists.
    password_ok = verify_password(
        body.password, user.password_hash if user else DUMMY_PASSWORD_HASH
    )
    if user is None or not password_ok:
        raise unauthorized("Incorrect email or password", code="invalid_credentials")
    return TokenResponse(
        access_token=create_access_token(user.id, user.role.value),
        expires_in=get_settings().jwt_expire_minutes * 60,
    )


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user
