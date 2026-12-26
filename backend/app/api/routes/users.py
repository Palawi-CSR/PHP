"""Admin: the PHP Office accounts. Add employees or admins, change roles, reset passwords and
disable accounts (accounts are disabled, never deleted, so their history stays readable)."""

from fastapi import APIRouter, HTTPException, status

from app.api.deps import AdminUser, Database
from app.models.auth import PasswordReset, UserCreate, UserUpdate
from app.services import auth

router = APIRouter(prefix="/users", tags=["users"])


@router.get("")
async def list_users(_: AdminUser, db: Database) -> list[dict]:
    return await auth.list_users(db)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_user(payload: UserCreate, _: AdminUser, db: Database) -> dict:
    try:
        return await auth.create_user(db, payload.name, payload.email, payload.role, payload.password)
    except auth.EmailTaken as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from None
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from None


@router.patch("/{user_id}")
async def update_user(user_id: str, payload: UserUpdate, admin: AdminUser, db: Database) -> dict:
    target = await auth.get_user(db, user_id)
    if target is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Account not found")
    demoting = target["role"] == "Admin" and target.get("active", True) and (
        payload.role == "Employee" or payload.active is False
    )
    # Never leave PHP Office without an admin who can sign in.
    if demoting and await auth.active_admin_count(db) <= 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "This is the only active admin. Make another admin first.")
    if user_id == admin["id"] and payload.active is False:
        raise HTTPException(status.HTTP_409_CONFLICT, "You cannot disable your own account.")
    return await auth.update_user(db, user_id, payload.model_dump(exclude_unset=True))


@router.post("/{user_id}/password")
async def reset_password(user_id: str, payload: PasswordReset, _: AdminUser, db: Database) -> dict:
    try:
        found = await auth.set_password(db, user_id, payload.password)
    except ValueError as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from None
    if not found:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Account not found")
    return {"ok": True}
