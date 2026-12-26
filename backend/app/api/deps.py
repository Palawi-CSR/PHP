from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import get_settings
from app.db.mongodb import get_database
from app.services import auth

Database = Annotated[AsyncDatabase, Depends(get_database)]


async def current_user(db: Database, authorization: Annotated[str | None, Header()] = None) -> dict:
    """The signed-in user, from the `Authorization: Bearer <token>` header; 401 if none or invalid."""
    unauthorized = HTTPException(
        status.HTTP_401_UNAUTHORIZED, "Please sign in again.", headers={"WWW-Authenticate": "Bearer"}
    )
    if not authorization or not authorization.lower().startswith("bearer "):
        raise unauthorized
    user_id = auth.read_token(get_settings(), authorization[7:].strip())
    if not user_id:
        raise unauthorized
    user = await auth.get_user(db, user_id)
    if user is None or not user.get("active", True):
        raise unauthorized
    return user


async def admin_user(user: Annotated[dict, Depends(current_user)]) -> dict:
    """The signed-in user, who must be an Admin; 403 for employees."""
    if user.get("role") != "Admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only an admin can do this.")
    return user


CurrentUser = Annotated[dict, Depends(current_user)]
AdminUser = Annotated[dict, Depends(admin_user)]
# For routers and routes: `dependencies=[SignedIn]` / `[AdminOnly]`.
SignedIn = Depends(current_user)
AdminOnly = Depends(admin_user)
