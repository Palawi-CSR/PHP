"""PHP Office API (CSR & donor management).

Run from the backend/ folder:
    uvicorn main:app --reload

On Vercel this file is the serverless function itself (see vercel.json at the repo root).
"""

import logging
import re
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

# Vercel runs the function from the repo root; make the `app` package next to this file importable.
_BACKEND_DIR = str(Path(__file__).resolve().parent)
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.core.config import get_settings
from app.db.mongodb import close_mongo_connection, connect_to_mongo, get_database
from app.db.seed import seed_database

logging.basicConfig(level=logging.INFO)
settings = get_settings()


logger = logging.getLogger("php_office")

# Why startup failed, if it did: shown by /health so a broken deployment explains itself.
_startup_error: str | None = None


def _describe(exc: BaseException) -> str:
    """Exception type and message, with any MongoDB credentials taken out."""
    message = re.sub(r"(mongodb(?:\+srv)?://)[^@/\s]*@", r"\1***@", str(exc))
    return f"{type(exc).__name__}: {message}"[:500]


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    global _startup_error
    # A database problem at startup must not take the whole function down (on Vercel that is
    # an opaque FUNCTION_INVOCATION_FAILED): log it, keep serving, and report it on /health.
    try:
        db = await connect_to_mongo(settings)
        if settings.seed_on_startup:
            await seed_database(db)
    except Exception as exc:  # noqa: BLE001 - reported, not swallowed
        _startup_error = _describe(exc)
        logger.exception("Startup failed: %s", _startup_error)
    try:
        yield
    finally:
        await close_mongo_connection()


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/health", tags=["health"])
async def health() -> JSONResponse:
    try:
        await get_database().command("ping")
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(
            {"status": "error", "database": _describe(exc), "startup_error": _startup_error}, status_code=503
        )
    return JSONResponse({"status": "ok", "startup_error": _startup_error})
