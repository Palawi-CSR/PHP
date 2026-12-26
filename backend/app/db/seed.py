"""Seed empty collections with the records that used to live in server.ts."""

import json
import logging
from pathlib import Path

from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.database import AsyncDatabase

from app.db import collections
from app.services import auth, receipts

logger = logging.getLogger(__name__)

SEED_DIR = Path(__file__).parent / "seed_data"
LARGE_DATASETS = {
    # Funder impact reports (Give.do), built from the reports sent to grant partners.
    collections.IMPACT_REPORTS: "impact_reports.json",
}
CRM_RECORDS = "crm_records.json"


def _load_seed_data() -> dict[str, list[dict]]:
    datasets: dict[str, list[dict]] = json.loads((SEED_DIR / "base_records.json").read_text("utf-8"))
    for name, filename in LARGE_DATASETS.items():
        datasets[name] = json.loads((SEED_DIR / filename).read_text("utf-8"))
    datasets.update(load_crm_records())
    return datasets


def load_crm_records() -> dict[str, list[dict]]:
    """Real CSR partners, donors, contributions, pipeline and interactions, read out of the
    proposal documents (utilisation certificates, thank-you letters, proposals). Newest first."""
    return json.loads((SEED_DIR / CRM_RECORDS).read_text("utf-8"))


async def ensure_indexes(db: AsyncDatabase) -> None:
    for name in collections.ALL:
        await db[name].create_index([("id", ASCENDING)], unique=True)
        await db[name].create_index([("sort_key", DESCENDING)])
    await receipts.ensure_indexes(db)
    await auth.ensure_indexes(db)


async def seed_database(db: AsyncDatabase) -> None:
    await ensure_indexes(db)
    for name, records in _load_seed_data().items():
        collection = db[name]
        if await collection.count_documents({}, limit=1):
            continue
        # Seed order is display order: the first record gets the highest sort_key.
        # New records get a timestamp sort_key, so they appear above all seed data.
        docs = [{**record, "sort_key": -index} for index, record in enumerate(records)]
        if docs:
            await collection.insert_many(docs)
            logger.info("Seeded %s with %d documents", name, len(docs))
