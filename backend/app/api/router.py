"""Collects every route module into one router, mounted at /api/v1 in main.py.

Access: signing in (`/auth/login`) is the only open endpoint. Employees can use the day-to-day
screens (dashboard, donation search/report/birthdays, receipts, WhatsApp, notifications);
everything else is admin-only. Routes inside a module may narrow this further (for example
importing or merging donations is admin-only).
"""

from fastapi import APIRouter

from app.api.deps import AdminOnly, SignedIn
from app.api.routes import (
    auth,
    crm,
    dashboard,
    documents,
    donations,
    explorer,
    impact,
    notifications,
    operations,
    receipts,
    users,
    whatsapp,
)

api_router = APIRouter()

# Open: sign-in (its other endpoints check the user themselves).
api_router.include_router(auth.router)

# Any signed-in user (Employee or Admin).
for module in (dashboard, operations, receipts, whatsapp, notifications, donations, crm):
    api_router.include_router(module.router, dependencies=[SignedIn])

# Admin only.
for module in (documents, impact, explorer, users):
    api_router.include_router(module.router, dependencies=[AdminOnly])
