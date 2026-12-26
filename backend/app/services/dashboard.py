import asyncio
from datetime import date

from pymongo.asynchronous.database import AsyncDatabase

from app.db import collections
from app.services.repository import list_documents

# Pipeline stages that are finished: not counted as "active" pipeline.
_CLOSED_STAGES = {"Funded", "Closed", "Lost", "Rejected", "Declined"}
_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _amount(value) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _last_months(count: int = 12) -> list[str]:
    """'YYYY-MM' for this month and the `count - 1` before it, oldest first."""
    today = date.today()
    year, month = today.year, today.month
    keys = []
    for _ in range(count):
        keys.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            year, month = year - 1, 12
    return keys[::-1]


def _pipeline_figures(pipeline: list[dict]) -> dict:
    by_stage: dict[str, dict] = {}
    for item in pipeline:
        stage = item.get("stage") or "Unknown"
        row = by_stage.setdefault(stage, {"stage": stage, "count": 0, "value": 0.0})
        row["count"] += 1
        row["value"] += _amount(item.get("targetAmount"))
    active = [p for p in pipeline if p.get("stage") not in _CLOSED_STAGES]
    return {
        "activePipelineValue": sum(_amount(p.get("targetAmount")) for p in active),
        "totalCommitted": sum(_amount(p.get("committedAmount")) for p in pipeline),
        "proposalsInReview": sum(1 for p in active if "proposal" in str(p.get("stage", "")).lower()),
        "pipelineByStage": sorted(by_stage.values(), key=lambda r: -r["value"]),
    }


def _funding_figures(contributions: list[dict]) -> dict:
    received = [c for c in contributions if str(c.get("status", "Received")).lower() == "received"]
    per_month = dict.fromkeys(_last_months(), 0.0)
    for c in received:
        key = str(c.get("date", ""))[:7]
        if key in per_month:
            per_month[key] += _amount(c.get("amount"))
    return {
        "totalFundsRaised": sum(_amount(c.get("amount")) for c in received),
        "contributionsCount": len(received),
        "monthlyFundraising": [
            {"month": f"{_MONTHS[int(k[5:]) - 1]} {k[2:4]}", "received": v} for k, v in per_month.items()
        ],
    }


def _whatsapp_rate(messages: list[dict]) -> float | None:
    """Share of sent WhatsApp messages that were delivered or read; None when none were sent."""
    sent = [m for m in messages if m.get("direction", "outgoing") != "incoming"]
    if not sent:
        return None
    delivered = sum(1 for m in sent if str(m.get("status", "")).lower() in ("delivered", "read"))
    return round(100 * delivered / len(sent), 1)


async def get_metrics(db: AsyncDatabase) -> dict:
    """Every figure is counted from the stored records on each request (nothing cached or fixed)."""
    # Run the queries together: each is a round trip to Atlas.
    partners, donors, pending, interactions, pipeline, contributions, messages = await asyncio.gather(
        db[collections.CSR_PARTNERS].count_documents({}),
        db[collections.DONORS].count_documents({}),
        db[collections.TASKS].count_documents({"completed": {"$ne": True}}),
        list_documents(db[collections.INTERACTIONS]),
        db[collections.PIPELINE].find({}, {"_id": 0, "stage": 1, "targetAmount": 1, "committedAmount": 1}).to_list(),
        db[collections.CONTRIBUTIONS].find({}, {"_id": 0, "amount": 1, "date": 1, "status": 1}).to_list(),
        db[collections.WHATSAPP_MESSAGES].find({}, {"_id": 0, "status": 1, "direction": 1}).to_list(),
    )
    return {
        **_pipeline_figures(pipeline),
        **_funding_figures(contributions),
        "whatsappDeliveryRate": _whatsapp_rate(messages),
        "totalCsrPartners": partners,
        "totalDonors": donors,
        "pendingTasksCount": pending,
        "recentInteractions": interactions,
    }
