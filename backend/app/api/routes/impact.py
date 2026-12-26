"""Funder impact reports: the typed-in funder reports, plus reports built here from the
figures of the other Palawi tools (school, medical, gate register)."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import Database
from app.db import collections
from app.models.impact import ImpactReportCreate
from app.services.impact_sources import collect_figures
from app.services.receipts import financial_year
from app.services.repository import HIDDEN_FIELDS, insert_document, list_documents, new_id

router = APIRouter(prefix="/impact-reports", tags=["impact reports"])


@router.get("")
async def list_impact_reports(db: Database) -> list[dict]:
    reports = await list_documents(db[collections.IMPACT_REPORTS])
    return sorted(reports, key=lambda r: r.get("periodStart", ""), reverse=True)


@router.get("/figures")
async def report_figures(
    db: Database,
    start: Annotated[date, Query(description="First day of the report period")],
    end: Annotated[date, Query(description="Last day of the report period")],
) -> dict:
    """Counts from each tool for the period, to fill a report's Key Outputs."""
    if end < start:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "The period must end on or after its start date")
    return {"start": start.isoformat(), "end": end.isoformat(), "sources": await collect_figures(db, start, end)}


def _period_label(start: date, end: date) -> str:
    return f"{start.day} {start:%B %Y} – {end.day} {end:%B %Y}"


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_impact_report(payload: ImpactReportCreate, db: Database) -> dict:
    data = payload.model_dump()
    report = {
        **data,
        "id": new_id("impact"),
        "periodStart": payload.periodStart.isoformat(),
        "periodEnd": payload.periodEnd.isoformat(),
        "periodLabel": _period_label(payload.periodStart, payload.periodEnd),
        "financialYear": financial_year(payload.periodStart.isoformat()),
        "notes": [],
        "sourceFiles": [],
        "builtInApp": True,
    }
    try:
        return await insert_document(db[collections.IMPACT_REPORTS], report)
    except Exception as exc:
        # The free MongoDB tier refuses writes once it is full; say so instead of a bare 500.
        if "quota" in str(exc).lower():
            raise HTTPException(
                status.HTTP_507_INSUFFICIENT_STORAGE,
                "The database is full (MongoDB free tier limit), so the report could not be saved. "
                "Print it to PDF instead, or free up space in MongoDB Atlas.",
            ) from None
        raise


@router.get("/{report_id}")
async def get_impact_report(report_id: str, db: Database) -> dict:
    report = await db[collections.IMPACT_REPORTS].find_one({"id": report_id}, HIDDEN_FIELDS)
    if report is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Impact report not found")
    return report
