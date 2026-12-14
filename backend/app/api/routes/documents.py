"""Document library: legal certificates and proposal documents. List them and download their files.

Downloads support single byte ranges, capped at 4 MB per response so large files also work on Vercel.
The scanned project and Sanjeevani registers are served by the Gate Register tool; the head
office registers are not served by either tool.
"""

from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Header, HTTPException, Query, Response, status
from fastapi.responses import StreamingResponse

from app.api.deps import Database
from app.services import documents

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("")
async def list_documents(
    db: Database,
    section: Annotated[str, Query(pattern="^(legal|proposals)$")],
) -> list[dict]:
    return await documents.list_documents(db, section)


@router.get("/{doc_id}/entries")
async def document_entries(doc_id: str, db: Database) -> dict:
    """Typed-in entries of a scanned register: {note, tables: [{title?, titleMr?, columns, rows}]}."""
    doc = await documents.get_document(db, doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    entries = await documents.get_entries(db, doc_id)
    if entries is None:
        raise HTTPException(status_code=404, detail="No typed entries for this register")
    return {"note": entries.get("note"), "tables": entries["tables"]}


@router.get("/{doc_id}/file")
async def download_document(
    doc_id: str,
    db: Database,
    range_header: Annotated[str | None, Header(alias="Range")] = None,
) -> Response:
    doc = await documents.get_document(db, doc_id)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if not doc.get("fileId"):
        raise HTTPException(status_code=404, detail="Only typed entries exist for this register (no scan)")

    size = doc["size"]
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Disposition": f"inline; filename*=UTF-8''{quote(doc['fileName'])}",
        "Cache-Control": "private, max-age=3600",
    }
    try:
        byte_range = documents.parse_range(range_header, size)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
            headers={"Content-Range": f"bytes */{size}"},
        ) from None

    if byte_range is None:
        headers["Content-Length"] = str(size)
        return StreamingResponse(documents.stream_file(db, doc), media_type=doc["contentType"], headers=headers)

    start, end = byte_range
    data = await documents.read_range(db, doc, start, end)
    headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    return Response(content=data, status_code=206, media_type=doc["contentType"], headers=headers)
