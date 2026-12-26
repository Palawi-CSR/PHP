"""Sign-in accounts: password hashing, signed sign-in tokens and the user store.

Passwords are stored only as scrypt hashes. A sign-in token is `<payload>.<signature>`, where
the payload says who signed in and until when, and the signature (HMAC-SHA256 with the app's
secret) proves this server issued it. Every request still loads the user, so disabling an
account or changing its role takes effect at once.
"""

import base64
import hashlib
import hmac
import json
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Literal

from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import Settings
from app.db.collections import APP_USERS
from app.services.repository import new_id

Role = Literal["Admin", "Employee"]
ROLES: tuple[Role, ...] = ("Admin", "Employee")
MIN_PASSWORD_LENGTH = 8

# scrypt cost: about 50 ms per check, which makes guessing passwords slow.
_SCRYPT = {"n": 2**14, "r": 8, "p": 1, "dklen": 32}

# Fields of a user that the API returns.
PUBLIC_FIELDS = {"_id": 0, "id": 1, "name": 1, "email": 1, "role": 1, "active": 1, "createdAt": 1, "lastLoginAt": 1}


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# --- passwords --------------------------------------------------------------------------------


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, **_SCRYPT)
    return f"scrypt${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt, digest = stored.split("$")
    except (AttributeError, ValueError):
        return False
    if scheme != "scrypt":
        return False
    candidate = hashlib.scrypt(password.encode(), salt=_unb64(salt), **_SCRYPT)
    return hmac.compare_digest(candidate, _unb64(digest))


# A hash to check against when the email is unknown, so a wrong email takes as long as a wrong
# password (no way to tell which accounts exist from the response time).
_DUMMY_HASH = hash_password(secrets.token_hex(8))


def check_password_rules(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"The password must be at least {MIN_PASSWORD_LENGTH} characters")


# --- tokens -----------------------------------------------------------------------------------


def _secret(settings: Settings) -> bytes:
    if settings.auth_secret:
        return settings.auth_secret.encode()
    # Stable across server copies without extra setup; AUTH_SECRET should still be set.
    return hashlib.sha256(f"php-office-auth:{settings.mongodb_uri}".encode()).digest()


def make_token(settings: Settings, user: dict) -> str:
    payload = {"sub": user["id"], "exp": int(time.time()) + settings.session_hours * 3600}
    body = _b64(json.dumps(payload, separators=(",", ":")).encode())
    signature = _b64(hmac.new(_secret(settings), body.encode(), hashlib.sha256).digest())
    return f"{body}.{signature}"


def read_token(settings: Settings, token: str) -> str | None:
    """The user id in a valid, unexpired token; None otherwise."""
    try:
        body, signature = token.split(".")
        expected = _b64(hmac.new(_secret(settings), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(signature, expected):
            return None
        payload = json.loads(_unb64(body))
    except (ValueError, TypeError):
        return None
    if not isinstance(payload, dict) or payload.get("exp", 0) < time.time():
        return None
    return payload.get("sub")


# --- users ------------------------------------------------------------------------------------


def normalise_email(email: str) -> str:
    return email.strip().lower()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


async def authenticate(db: AsyncDatabase, email: str, password: str) -> dict | None:
    """The active user with this email and password, or None."""
    user = await db[APP_USERS].find_one({"email": normalise_email(email)})
    if user is None:
        verify_password(password, _DUMMY_HASH)
        return None
    if not verify_password(password, user.get("passwordHash", "")) or not user.get("active", True):
        return None
    now = _now()
    await db[APP_USERS].update_one({"id": user["id"]}, {"$set": {"lastLoginAt": now}})
    # PUBLIC_FIELDS lists "_id" only to exclude it: keep the fields marked 1.
    return {k: v for k, v in user.items() if PUBLIC_FIELDS.get(k) == 1} | {"lastLoginAt": now}


async def get_user(db: AsyncDatabase, user_id: str) -> dict | None:
    return await db[APP_USERS].find_one({"id": user_id}, PUBLIC_FIELDS)


async def list_users(db: AsyncDatabase) -> list[dict]:
    return await db[APP_USERS].find({}, PUBLIC_FIELDS).sort([("role", 1), ("name", 1)]).to_list()


class EmailTaken(Exception):
    pass


async def create_user(db: AsyncDatabase, name: str, email: str, role: Role, password: str) -> dict:
    check_password_rules(password)
    email = normalise_email(email)
    if await db[APP_USERS].find_one({"email": email}, {"_id": 1}):
        raise EmailTaken(f"An account with {email} already exists")
    user = {
        "id": new_id("usr"),
        "name": name.strip(),
        "email": email,
        "role": role,
        "active": True,
        "createdAt": _now(),
        "lastLoginAt": None,
    }
    await db[APP_USERS].insert_one({**user, "passwordHash": hash_password(password)})
    return user


async def update_user(db: AsyncDatabase, user_id: str, changes: dict[str, Any]) -> dict | None:
    allowed = {k: v for k, v in changes.items() if k in ("name", "role", "active") and v is not None}
    if allowed:
        await db[APP_USERS].update_one({"id": user_id}, {"$set": allowed})
    return await get_user(db, user_id)


async def set_password(db: AsyncDatabase, user_id: str, password: str) -> bool:
    check_password_rules(password)
    result = await db[APP_USERS].update_one({"id": user_id}, {"$set": {"passwordHash": hash_password(password)}})
    return result.matched_count == 1


async def active_admin_count(db: AsyncDatabase) -> int:
    return await db[APP_USERS].count_documents({"role": "Admin", "active": True})


async def ensure_indexes(db: AsyncDatabase) -> None:
    await db[APP_USERS].create_index("email", unique=True)
    await db[APP_USERS].create_index("id", unique=True)
