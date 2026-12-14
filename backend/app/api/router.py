"""Collects every route module into one router, mounted at /api/v1 in main.py."""

from fastapi import APIRouter

from app.api.routes import auth, crm, dashboard, documents, impact, receipts, explorer, operations, whatsapp

api_router = APIRouter()
for module in (auth, crm, operations, whatsapp, dashboard, explorer, documents, receipts, impact):
    api_router.include_router(module.router)
