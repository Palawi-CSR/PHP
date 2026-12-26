"""Sign-in with email and password, for the Admin and Employee accounts of PHP Office."""

from fastapi import APIRouter, HTTPException, status

from app.api.deps import CurrentUser, Database
from app.core.config import get_settings
from app.models.auth import LoginRequest, PasswordChange
from app.services import auth

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
async def login(payload: LoginRequest, db: Database) -> dict:
    user = await auth.authenticate(db, payload.email, payload.password)
    if user is None:
        # Same answer for an unknown email, a wrong password and a disabled account.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong email or password.")
    return {"token": auth.make_token(get_settings(), user), "user": user}


@router.get("/me")
async def me(user: CurrentUser) -> dict:
    return user


@router.post("/change-password")
async def change_password(payload: PasswordChange, user: CurrentUser, db: Database) -> dict:
    if await auth.authenticate(db, user["email"], payload.currentPassword) is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The current password is wrong.")
    try:
        await auth.set_password(db, user["id"], payload.newPassword)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from None
    return {"ok": True}
