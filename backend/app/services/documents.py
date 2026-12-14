"""Document library: legal certificates and proposal documents.

Metadata lives in the `documents` collection; file bytes in the `document_files` GridFS bucket;
typed-in register entries in `document_entries`.

The same collections hold the scanned project and Sanjeevani registers, served by the Gate
Register tool (../gate-register), and the head office registers, which no tool serves now.
The import scripts here still load every section.
"""

from collections.abc import AsyncIterator

from gridfs import AsyncGridFSBucket
from pymongo.asynchronous.database import AsyncDatabase

from app.db import collections

# Sections this tool serves. The import scripts also load "registers" and "sanjeevani" (served by
# the Gate Register tool) and "head_office" (not served by either tool now).
SECTIONS = ("legal", "proposals")
# Imported with restricted=True (the scripts read this).
RESTRICTED_SECTIONS = {"head_office", "sanjeevani"}

# One response must stay under Vercel's 4.5 MB function response limit, so partial
# downloads are capped; the frontend fetches large files in several ranges.
MAX_RANGE_BYTES = 4 * 1024 * 1024

# Display order of categories within each section (unknown categories sort last).
CATEGORY_ORDER = {
    "legal": ["registration", "tax", "csr", "quality", "governance"],
    "proposals": [
        "covering",
        "proposal",
        "impact",
        "profile",
        "requirements",
        "utilisation",
        "thank_you",
        "mou",
        "declaration",
        "presentation",
        "stories",
    ],
}


def bucket(db: AsyncDatabase) -> AsyncGridFSBucket:
    return AsyncGridFSBucket(db, bucket_name=collections.DOCUMENT_FILES_BUCKET)


def _public(doc: dict, entry_counts: dict[str, int]) -> dict:
    has_file = bool(doc.get("fileId"))
    doc = {key: value for key, value in doc.items() if key not in ("_id", "fileId", "sha256", "storedSha256")}
    doc["hasFile"] = has_file
    doc["url"] = f"/api/v1/documents/{doc['id']}/file" if has_file else None
    doc["entryCount"] = entry_counts.get(doc["id"], 0)
    return doc


async def _entry_counts(db: AsyncDatabase, doc_ids: list[str]) -> dict[str, int]:
    """Number of typed-in rows per document."""
    pipeline = [
        {"$match": {"documentId": {"$in": doc_ids}}},
        {"$project": {"documentId": 1, "rows": {"$sum": {"$map": {"input": "$tables", "in": {"$size": "$$this.rows"}}}}}},
    ]
    rows = await (await db[collections.DOCUMENT_ENTRIES].aggregate(pipeline)).to_list()
    return {row["documentId"]: row["rows"] for row in rows}


async def get_entries(db: AsyncDatabase, doc_id: str) -> dict | None:
    return await db[collections.DOCUMENT_ENTRIES].find_one({"documentId": doc_id}, {"_id": 0})


async def list_documents(db: AsyncDatabase, section: str) -> list[dict]:
    docs = await db[collections.DOCUMENTS].find({"section": section}).to_list(None)
    counts = await _entry_counts(db, [doc["id"] for doc in docs])
    order = CATEGORY_ORDER.get(section, [])

    def sort_key(doc: dict) -> tuple:
        category = doc.get("category", "")
        rank = order.index(category) if category in order else len(order)
        return (rank, doc.get("order", 0), doc.get("title", "").lower())

    return [_public(doc, counts) for doc in sorted(docs, key=sort_key)]


async def get_document(db: AsyncDatabase, doc_id: str) -> dict | None:
    """A document of this tool's sections; None for unknown ids and for the Gate Register's registers."""
    return await db[collections.DOCUMENTS].find_one({"id": doc_id, "section": {"$in": list(SECTIONS)}})


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    """(start, end inclusive) for a single "bytes=a-b" range, capped at MAX_RANGE_BYTES.

    Returns None when there is no usable Range header. Raises ValueError for an
    unsatisfiable range.
    """
    if not header or not header.startswith("bytes=") or "," in header:
        return None
    start_text, _, end_text = header[6:].strip().partition("-")
    if start_text == "":
        # Suffix range: the last N bytes.
        length = int(end_text)
        start, end = max(size - length, 0), size - 1
    else:
        start = int(start_text)
        end = int(end_text) if end_text else size - 1
    if size == 0 or start >= size or start > end:
        raise ValueError("Range not satisfiable")
    end = min(end, size - 1, start + MAX_RANGE_BYTES - 1)
    return start, end


async def read_range(db: AsyncDatabase, doc: dict, start: int, end: int) -> bytes:
    grid_out = await bucket(db).open_download_stream(doc["fileId"])
    await grid_out.seek(start)
    return await grid_out.read(end - start + 1)


async def stream_file(db: AsyncDatabase, doc: dict) -> AsyncIterator[bytes]:
    grid_out = await bucket(db).open_download_stream(doc["fileId"])
    while chunk := await grid_out.readchunk():
        yield chunk
