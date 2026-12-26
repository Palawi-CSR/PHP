"""Donations imported from CharityERP plus PHP Office receipts: figures, search, reports,
birthdays and duplicate donors."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, status
from pydantic import BaseModel, Field

from app.api.deps import AdminOnly, Database
from app.services import donations

router = APIRouter(prefix="/donations", tags=["donations"])

IsoDate = Annotated[str | None, Query(pattern=r"^\d{4}-\d{2}-\d{2}$")]
MAX_UPLOAD_BYTES = 4 * 1024 * 1024  # Vercel accepts request bodies up to 4.5 MB


@router.post("/import", dependencies=[AdminOnly])
async def import_export(request: Request, db: Database, filename: str = "upload") -> dict:
    """Import a CharityERP export (.xlsx, .csv, or an HTML-table .xls), sent as the raw request body."""
    content = await request.body()
    if not content:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "The file is over 4 MB. Export a shorter period and import it in parts.")
    try:
        return await donations.import_file(db, content, filename)
    except donations.UnreadableFile as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(exc)) from None


@router.get("/summary")
async def summary(db: Database, on: IsoDate = None) -> dict:
    """Today / this month / this financial year, and the last 12 months; `on` is the caller's local date."""
    return await donations.summary(db, date.fromisoformat(on) if on else date.today())


@router.get("/options")
async def options(db: Database) -> dict:
    return await donations.options(db)


@router.get("")
async def search(
    db: Database,
    number: str | None = None,
    donor: str | None = None,
    cause: str | None = None,
    mode: str | None = None,
    centre: str | None = None,
    status_: Annotated[str | None, Query(alias="status")] = None,
    txnRef: str | None = None,
    remark: str | None = None,
    minAmount: Annotated[float | None, Query(ge=0)] = None,
    maxAmount: Annotated[float | None, Query(ge=0)] = None,
    from_: Annotated[str | None, Query(alias="from", pattern=r"^\d{4}-\d{2}-\d{2}$")] = None,
    to: IsoDate = None,
    limit: Annotated[int, Query(ge=1, le=5000)] = 500,
) -> dict:
    filters = {
        "number": number, "donor": donor, "cause": cause, "mode": mode, "centre": centre, "status": status_,
        "txnRef": txnRef, "remark": remark, "minAmount": minAmount, "maxAmount": maxAmount, "from": from_, "to": to,
    }
    return await donations.search(db, {k: v for k, v in filters.items() if v not in (None, "")}, limit)


@router.get("/report")
async def report(
    db: Database,
    from_: Annotated[str, Query(alias="from", pattern=r"^\d{4}-\d{2}-\d{2}$")],
    to: Annotated[str, Query(pattern=r"^\d{4}-\d{2}-\d{2}$")],
) -> dict:
    """Total, average and count for a period, split by cause, payment mode and centre."""
    return await donations.report(db, from_, to)


@router.get("/birthdays")
async def birthdays(db: Database, on: IsoDate = None, from_: Annotated[str | None, Query(alias="from", pattern=r"^\d{4}-\d{2}-\d{2}$")] = None, to: IsoDate = None) -> dict:
    return await donations.birthdays(db, date.fromisoformat(on) if on else date.today(), from_, to)


@router.get("/duplicates", dependencies=[AdminOnly])
async def duplicate_donors(
    db: Database,
    by: Annotated[str, Query(pattern="^(name|mobile|email|pan|dob|aadhaar)$")] = "name",
    organisations: bool = False,
) -> list[dict]:
    return await donations.duplicates(db, by, organisations)


class MergeRequest(BaseModel):
    keep: str = Field(min_length=1)
    merge: list[str] = Field(min_length=1, max_length=50)


@router.post("/merge", dependencies=[AdminOnly])
async def merge_donors(payload: MergeRequest, db: Database) -> dict:
    try:
        return await donations.merge(db, payload.keep, payload.merge)
    except donations.MergeError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from None
