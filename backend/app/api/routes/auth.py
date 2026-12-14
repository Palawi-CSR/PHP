"""Sign-in.

Admin sign-in is still a placeholder (no password): any email signs in as the demo admin.
Employee (gate register) accounts belong to the separate Gate Register tool.

Super Admin sign-in is real: it checks SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD and returns a
signed session token that the head office endpoints require.
"""

import asyncio

from fastapi import APIRouter, HTTPException, status

from app.api.deps import SuperAdmin
from app.core.config import get_settings
from app.core.security import SUPER_ADMIN_ROLE, check_super_admin_credentials, create_token, super_admin_enabled
from app.models.auth import LoginRequest, SuperAdminLoginRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

_DEMO_ADMIN = UserOut(id="usr_1", name="Admin", email="admin@palawi.org", role="Admin")


@router.post("/login")
async def login(payload: LoginRequest) -> dict:
    user = _DEMO_ADMIN.model_copy(update={"email": payload.email or _DEMO_ADMIN.email})
    return {"success": True, "user": user}


@router.post("/super-admin/login")
async def super_admin_login(payload: SuperAdminLoginRequest) -> dict:
    settings = get_settings()
    if not super_admin_enabled(settings):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Super Admin sign-in is not set up: add SUPER_ADMIN_PASSWORD to the environment.",
        )
    if not check_super_admin_credentials(settings, payload.email, payload.password):
        # Slow down password guessing.
        await asyncio.sleep(1)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")
    token, expires = create_token(settings, settings.super_admin_email)
    user = UserOut(id="usr_super", name="Super Admin", email=settings.super_admin_email, role=SUPER_ADMIN_ROLE)
    return {"success": True, "token": token, "expiresAt": expires, "user": user}


@router.get("/session", response_model=UserOut)
async def session(current: SuperAdmin) -> UserOut:
    """The signed-in Super Admin; 401 when the token is missing, invalid or expired."""
    return UserOut(id="usr_super", name="Super Admin", email=current["sub"], role=current["role"])


@router.get("/me", response_model=UserOut)
async def me() -> UserOut:
    return _DEMO_ADMIN
