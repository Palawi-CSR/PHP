"""Notifications from the other Palawi tools: today, payments received at the gate.

The Gate Register tool writes them to `csr_notifications` (same database) when an entry is a
"Payment"; this app shows them and marks them read. It never creates them itself.
"""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import Database
from app.db.collections import CSR_NOTIFICATIONS
from app.services.repository import HIDDEN_FIELDS

router = APIRouter(prefix="/notifications", tags=["notifications"])


def _iso_date(gate_date: str) -> str:
    """Gate dates are stored as '27-Sep-26'; the receipt form needs '2026-09-27'."""
    try:
        return datetime.strptime(str(gate_date).strip(), "%d-%b-%y").date().isoformat()
    except ValueError:
        return ""


def _out(doc: dict) -> dict:
    return {**doc, "isoDate": _iso_date(doc.get("date", ""))}


@router.get("")
async def list_notifications(
    db: Database,
    unread: Annotated[bool, Query(description="Only those not yet read")] = False,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> dict:
    """Newest first, with the number still unread (for the bell's badge)."""
    query = {"isRead": False} if unread else {}
    docs = await db[CSR_NOTIFICATIONS].find(query, HIDDEN_FIELDS).sort("sort_key", -1).limit(limit).to_list()
    unread_count = await db[CSR_NOTIFICATIONS].count_documents({"isRead": False})
    return {"unread": unread_count, "items": [_out(d) for d in docs]}


def _read_now() -> dict:
    return {"isRead": True, "readAt": datetime.now(timezone.utc).isoformat(timespec="seconds")}


@router.post("/read-all")
async def mark_all_read(db: Database) -> dict:
    result = await db[CSR_NOTIFICATIONS].update_many({"isRead": False}, {"$set": _read_now()})
    return {"updated": result.modified_count}


@router.post("/{notification_id}/read")
async def mark_read(notification_id: str, db: Database) -> dict:
    doc = await db[CSR_NOTIFICATIONS].find_one_and_update(
        {"id": notification_id}, {"$set": _read_now()}, projection=HIDDEN_FIELDS, return_document=True
    )
    if doc is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    return _out(doc)
