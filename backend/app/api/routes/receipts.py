"""Donation receipt register: list, preview the next number, save and correct/cancel receipts."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import Database
from app.models.receipts import ReceiptCreate, ReceiptUpdate
from app.services import donations, receipts

router = APIRouter(prefix="/receipts", tags=["receipts"])

FY = Annotated[str | None, Query(pattern=r"^\d{2}-\d{2}$", description='Financial year, e.g. "26-27"')]


@router.get("")
async def list_receipts(db: Database, fy: FY = None, search: str | None = None) -> list[dict]:
    return await receipts.list_receipts(db, fy, search)


@router.get("/summary")
async def receipt_summary(db: Database, fy: FY = None) -> dict:
    """Count, total and next receipt number for a financial year (default: the current one)."""
    return await receipts.summary(db, fy or receipts.financial_year(date.today().isoformat()))


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_receipt(payload: ReceiptCreate, db: Database) -> dict:
    try:
        created = await receipts.create_receipt(db, payload)
    except receipts.DuplicateReceiptNumber as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from None
    donations.invalidate()  # new receipts count in the donation figures
    return created


@router.put("/{receipt_id}")
async def update_receipt(receipt_id: str, payload: ReceiptUpdate, db: Database) -> dict:
    receipt = await receipts.update_receipt(db, receipt_id, payload)
    if receipt is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Receipt not found")
    donations.invalidate()
    return receipt
