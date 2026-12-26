from fastapi import APIRouter, HTTPException, Query, status

from app.api.deps import AdminOnly, Database
from app.models.crm import (
    CsrPartnerCreate,
    CsrPartnerUpdate,
    DonorCreate,
    InteractionCreate,
    PipelineItemCreate,
    PipelineItemUpdate,
)
from app.services import crm

# Admin only, except the recent interactions shown on everyone's dashboard.
router = APIRouter(tags=["crm"])


# CSR partners
@router.get("/csr-partners", dependencies=[AdminOnly])
async def list_csr_partners(
    db: Database,
    search: str | None = None,
    priority: str | None = None,
    status_filter: str | None = Query(None, alias="status"),
    focus_area: str | None = Query(None, alias="focusArea"),
) -> list[dict]:
    return await crm.list_csr_partners(db, search, priority, status_filter, focus_area)


@router.post("/csr-partners", status_code=status.HTTP_201_CREATED, dependencies=[AdminOnly])
async def create_csr_partner(payload: CsrPartnerCreate, db: Database) -> dict:
    return await crm.create_csr_partner(db, payload)


@router.put("/csr-partners/{partner_id}", dependencies=[AdminOnly])
async def update_csr_partner(partner_id: str, payload: CsrPartnerUpdate, db: Database) -> dict:
    partner = await crm.update_csr_partner(db, partner_id, payload)
    if partner is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Partner not found")
    return partner


@router.delete("/csr-partners/{partner_id}", dependencies=[AdminOnly])
async def delete_csr_partner(partner_id: str, db: Database) -> dict:
    await crm.delete_csr_partner(db, partner_id)
    return {"success": True}


# Donors
@router.get("/donors", dependencies=[AdminOnly])
async def list_donors(db: Database) -> list[dict]:
    return await crm.list_donors(db)


@router.post("/donors", status_code=status.HTTP_201_CREATED, dependencies=[AdminOnly])
async def create_donor(payload: DonorCreate, db: Database) -> dict:
    return await crm.create_donor(db, payload)


# Pipeline
@router.get("/pipeline", dependencies=[AdminOnly])
async def list_pipeline(db: Database) -> list[dict]:
    return await crm.list_pipeline(db)


@router.post("/pipeline", status_code=status.HTTP_201_CREATED, dependencies=[AdminOnly])
async def create_pipeline_item(payload: PipelineItemCreate, db: Database) -> dict:
    return await crm.create_pipeline_item(db, payload)


@router.put("/pipeline/{item_id}", dependencies=[AdminOnly])
async def update_pipeline_item(item_id: str, payload: PipelineItemUpdate, db: Database) -> dict:
    item = await crm.update_pipeline_item(db, item_id, payload)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pipeline item not found")
    return item


# Interactions and contributions
@router.get("/interactions")
async def list_interactions(db: Database) -> list[dict]:
    return await crm.list_interactions(db)


@router.post("/interactions", status_code=status.HTTP_201_CREATED, dependencies=[AdminOnly])
async def create_interaction(payload: InteractionCreate, db: Database) -> dict:
    return await crm.create_interaction(db, payload)


@router.get("/contributions", dependencies=[AdminOnly])
async def list_contributions(db: Database) -> list[dict]:
    return await crm.list_contributions(db)
