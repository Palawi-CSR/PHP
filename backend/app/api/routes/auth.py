"""Sign-in: one Admin login.

Admin sign-in is still a placeholder (no password): any email signs in as the admin.
Employee accounts and the Sanjeevani password belong to the separate Gate Register tool.
"""

from fastapi import APIRouter

from app.models.auth import LoginRequest, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])

_ADMIN = UserOut(id="usr_1", name="Admin", email="admin@palawi.org", role="Admin")


@router.post("/login")
async def login(payload: LoginRequest) -> dict:
    user = _ADMIN.model_copy(update={"email": payload.email or _ADMIN.email})
    return {"success": True, "user": user}


@router.get("/me", response_model=UserOut)
async def me() -> UserOut:
    return _ADMIN
