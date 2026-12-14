"""Import the organisation's documents into MongoDB (GridFS) for the document library.

Reads zip files or folders as downloaded from Google Drive, skips exact duplicates (same
content, by SHA-256) and files already imported, classifies each file, and uploads it.

Sections:
    --legal        Trust legal certificates (shown in Proposals > Document Library)
    --proposals    CSR / general proposals, letters, requirement lists (same place)
    --head-office  Head office registers: Super Admin only
    --sanjeevani   Sanjeevani medical registers (OPD, ART, medicines...): Super Admin only
    --registers    Other scanned registers: reception inward, school, Akshay Bhandar,
                   maintenance, District (जि. म. बा.) monthly register
                   (shown in the Gate Register tool, ../gate-register, to its Admins)

Space: --compress re-encodes scanned (image-only) PDFs at 100 dpi greyscale JPEG (about
70 KB a page, handwriting stays readable) and drops pages repeated within the same file.
PDFs with a text layer are stored as they are. --recompress SECTION does the same for
files already imported. A document's `sha256` is that of the original file, so importing
the same zip again is skipped even though the stored copy is compressed.

Usage (from backend/; --compress / --recompress need: pip install -r scripts/requirements.txt):
    python -m scripts.import_documents --legal "<zip>" --proposals "<zip>" "<zip>" --head-office "<zip>"
    python -m scripts.import_documents --compress --sanjeevani "<zip>" --registers "<zip>" "<pdf>"
    python -m scripts.import_documents --recompress head_office
    ... add --apply to upload; without it the script only reports what it would do.
"""

import argparse
import asyncio
import hashlib
import io
import json
import mimetypes
import re
import sys
import unicodedata
import zipfile
from datetime import UTC, datetime
from pathlib import Path

from gridfs.errors import NoFile
from pymongo import ASCENDING, AsyncMongoClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.config import get_settings  # noqa: E402
from app.db import collections  # noqa: E402
from app.services.documents import RESTRICTED_SECTIONS, bucket  # noqa: E402

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc", ".pptx", ".xlsx", ".jpg", ".jpeg", ".png"}
CONTENT_TYPES = {
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".doc": "application/msword",
}

# --- Legal certificates: facts read from each certificate ------------------------------------
LEGAL = {
    "certificate of php": {
        "title": "Public Trust Registration Certificate (E-772, Solapur)",
        "titleMr": "सार्वजनिक विश्वस्तव्यवस्था नोंदणी प्रमाणपत्र (ई-७७२, सोलापूर)",
        "category": "registration",
        "order": 1,
        "number": "E-772 (Solapur)",
        "issuedOn": "21/03/2003",
        "authority": "Assistant Charity Commissioner, Solapur Region (Bombay Public Trusts Act, 1950)",
    },
    "12a": {
        "title": "12A Registration (Form 10AD) – AY 2027-28 to 2036-37",
        "titleMr": "१२ए नोंदणी (फॉर्म १०एडी) – कर निर्धारण वर्ष २०२७-२८ ते २०३६-३७",
        "category": "tax",
        "order": 1,
        "number": "AABTP0199C25PN01",
        "issuedOn": "13/03/2026",
        "validUntil": "AY 2036-37",
        "authority": "CIT (Exemption), Pune – Sec. 12AB(1)(b)",
    },
    "80g": {
        "title": "80G Approval (Form 10AD) – AY 2027-28 to 2031-32",
        "titleMr": "८०जी मान्यता (फॉर्म १०एडी) – कर निर्धारण वर्ष २०२७-२८ ते २०३१-३२",
        "category": "tax",
        "order": 2,
        "number": "AABTP0199C25PN02",
        "issuedOn": "22/03/2026",
        "validUntil": "AY 2031-32",
        "authority": "CIT (Exemption), Pune – Clause (ii) of 2nd proviso to Sec. 80G(5)",
    },
    "pan card": {
        "title": "PAN Card (e-PAN)",
        "titleMr": "पॅन कार्ड (ई-पॅन)",
        "category": "tax",
        "order": 3,
        "number": "AABTP0199C",
        "issuedOn": "21/03/2003",
        "authority": "Income Tax Department",
    },
    "tan certificate": {
        "title": "TAN Details",
        "titleMr": "टॅन तपशील",
        "category": "tax",
        "order": 4,
        "number": "PNEP16420F",
        "authority": "Income Tax Department – TDS Ward, Solapur",
    },
    "csr 1": {
        "title": "CSR-1 Registration (Ministry of Corporate Affairs)",
        "titleMr": "सीएसआर-१ नोंदणी (कॉर्पोरेट कार्य मंत्रालय)",
        "category": "csr",
        "order": 1,
        "number": "CSR00016577",
        "issuedOn": "20/10/2021",
        "authority": "Registrar of Companies, Ministry of Corporate Affairs",
    },
    "iso": {
        "title": "ISO 9001:2015 Quality Management System Certificate",
        "titleMr": "आयएसओ ९००१:२०१५ गुणवत्ता व्यवस्थापन प्रमाणपत्र",
        "category": "quality",
        "order": 1,
        "number": "E20251034048",
        "issuedOn": "11/10/2025",
        "validUntil": "10/10/2028",
        "authority": "Royal Assessments Pvt. Ltd. (surveillance audits due 10/10/2026 and 10/10/2027)",
    },
    "trustee list": {
        "title": "Trustee List (Board of Trustees)",
        "titleMr": "विश्वस्त यादी",
        "category": "governance",
        "order": 1,
        "note": "Contains trustees' PAN and Aadhaar numbers.",
    },
}

# --- Head office registers: Marathi register names -> English --------------------------------
HEAD_OFFICE = [
    ("चेक जावक", "cheque", "Cheque Outward Register", "चेक जावक रजिस्टर"),
    ("आवक", "inward", "Inward Register", "आवक रजिस्टर"),
    ("मिटिंग", "meeting", "Meeting Register", "मिटिंग रजिस्टर"),
    ("असेट", "asset", "Asset Register", "असेट रजिस्टर"),
    ("डेडस्टॉक", "deadstock", "Dead-stock Register", "डेडस्टॉक रजिस्टर"),
    ("मेन्टेनन्स", "maintenance", "Maintenance Register", "मेन्टेनन्स रजिस्टर"),
    ("पुरस्कार", "awards", "Awards Register", "पुरस्कार रजिस्टर"),
]

# --- Other scanned registers (Admin) -----------------------------------------------------------
# (category, words in the path, English title, Marathi title); first match wins.
REGISTERS = [
    ("reception", ("स्वागत कक्ष",), "Reception Inward Register", "स्वागत कक्ष आवक रजिस्टर"),
    ("district", ("जि. म. बा", "जि.म.बा"), "District Women & Child Development Monthly Register", "जि. म. बा. मासिक रजिस्टर"),
    ("maintenance", ("मेन्टनन्स", "बांधकाम"), "", ""),
    ("akshay_bhandar", ("अक्षय भांडार",), "", ""),
    ("school", ("school", "शाळा", "विद्यालय", "विद्यार्थी", "दाखला"), "", ""),
]
# English names for the individual registers (matched on the file name).
REGISTER_TITLES = [
    ("दूध आवक", "Milk Inward Book"),
    ("मिटिंग वही", "Kitchen, Meals & Chapati Section Meeting Book"),
    ("सूचना वही", "Instructions Book"),
    ("चपाती भाकरी", "Chapati & Bhakri Book"),
    ("वेगळा पदार्थ", "Special Dishes Book"),
    ("दळण टोटल", "Flour Milling Totals Book"),
    ("दळण वही", "Flour Milling Book"),
    ("सिलेंडर", "Gas Cylinder Book"),
    ("RD फडे", "RD Phade Outward Book"),
    ("जावक रजिस्टर 010626", "Store Outward Register"),
    ("मेनू", "Menu Book"),
    ("अन्नदान", "Food Donation (Annadan) Register"),
    ("खर्च वही", "Maintenance Expense Book"),
    ("बांधकाम", "Construction Book"),
    ("मेन्टनन्स विभाग आवक जावक", "Maintenance Inward / Outward Register"),
    ("विद्यार्थी कागदपत्र जावक", "Student Documents Outward Book"),
    ("प्राथमिक विद्यालय जावक", "Primary School Outward Register"),
    ("कॅटलॉग", "School Catalogue 2026-27 (Std 1-10)"),
    ("शाळा आवक जावक", "School Inward / Outward Register"),
    ("माध्यमिक विद्यालय जनरल रजिस्टर", "Secondary School General Register (Book 2)"),
    ("दाखला बुक मध्यमिक", "Secondary School Leaving Certificate Book"),
    ("दाखला बुक प्राथमिक", "Primary School Leaving Certificate Book"),
    ("माध्यमिक विद्यालय आवक", "Secondary School Inward Register"),
    ("शालेय साहित्य मागणी", "School Material Demand Register"),
    ("माध्यमिक शाळा जावक", "Secondary School Outward Register"),
    ("शिक्षक आढावा बैठक", "Teachers' Review Meetings"),
    ("प्राथमिक विद्यालय आवक", "Primary School Inward Register"),
    ("प्राथमिक विद्यालय जनरल रजिस्टर", "Primary School General Register (No. 2)"),
]
# Sanjeevani: titles and categories come from the register manifest kept with the scans.
SANJEEVANI_CATEGORIES = {
    "OPD & Treatment": "opd",
    "Medicines & Stock": "medicines",
    "Health Monitoring": "monitoring",
    "Hygiene & Child Care": "hygiene",
    "Assets": "assets",
}
REGISTER_MANIFEST = Path(__file__).resolve().parents[1] / "storage" / "register_manifest.json"

# --- Proposal documents: first matching rule wins ---------------------------------------------
PROPOSAL_RULES = [
    ("impact", ("impact report", "half early report", "final report")),
    ("utilisation", ("utili", "funds release")),
    ("thank_you", ("thank you",)),
    ("mou", ("mou",)),
    ("declaration", ("declaration",)),
    ("presentation", ("presentation", "ppt", "contributuion by seagate")),
    ("stories", ("beneficiary", "media news", "vetoquinol india strengthens")),
    ("requirements", ("requirement", "quotation", "quo 0993", "estimate", "budget", "project cost", "brochure", "वैद्यकीय")),
    ("profile", ("projects details", "organisational profile", "information", "impact report", "funding info", "due diligence")),
    ("covering", ("covering", "appeal", "seeking to", "request letter", "letter")),
    ("proposal", ("proposal", "praposal", "grant", "csr", "vetoquinol", "construction")),
]


def _normalise(text: str) -> str:
    return unicodedata.normalize("NFC", text)


MONTHS_MR = {"जानेवारी": 1, "फेब्रुवारी": 2, "मार्च": 3, "एप्रिल": 4, "मे": 5, "जुन": 6, "जून": 6, "जुलै": 7, "ऑगस्ट": 8,
             "सप्टेंबर": 9, "ऑक्टोबर": 10, "ओक्टोबर": 10, "नोव्हेंबर": 11, "डिसेंबर": 12}
MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _date_range(name: str) -> str | None:
    """Register period from a file name.

    "04042026 ते 09072026" / "010425 ते 170126" / "110826 ते 20082026" -> "dd/mm/yyyy – dd/mm/yyyy";
    "मे 25 ते एप्रिल 26" -> "May 2025 – Apr 2026"; "280326 पासून" -> "from 28/03/2026".
    """
    def fmt(token: str) -> str:
        return f"{token[:2]}/{token[2:4]}/{token[4:] if len(token) == 8 else '20' + token[4:]}"

    dates = [t for t in re.findall(r"(?<!\d)(\d{8}|\d{6})(?!\d)", name)]
    if len(dates) >= 2:
        return f"{fmt(dates[0])} – {fmt(dates[1])}"
    if len(dates) == 1 and "पासून" in name:
        return f"from {fmt(dates[0])}"
    months = re.findall(r"(" + "|".join(MONTHS_MR) + r")\s+(\d{4}|\d{2})\b", name)
    if len(months) >= 2:
        label = lambda m: f"{MONTHS_EN[MONTHS_MR[m[0]] - 1]} {m[1] if len(m[1]) == 4 else '20' + m[1]}"  # noqa: E731
        return f"{label(months[0])} – {label(months[1])}"
    # "1993 ते 3092019": a bare start year and an ambiguous 7-digit end date; show the years.
    years = re.match(r".*?\b(\d{4})\s*ते\s*\d{3,4}(\d{4})\b", name)
    if years:
        return f"{years.group(1)} – {years.group(2)}"
    return None


def _clean_title(stem: str) -> str:
    stem = re.sub(r"\s*\(\d+\)$", "", stem)  # "Name (1)" copies
    stem = re.sub(r"_removed$", "", stem)
    stem = stem.replace("_", " ").replace(".docx", "")
    return re.sub(r"\s{2,}", " ", stem).strip(" .")


def _sort_order(period: str | None) -> int:
    """Newest first within a category: the year and month the register period ends."""
    found = re.findall(r"(\d{2})/(\d{4})", period or "")
    if found:
        return int(found[-1][1] + found[-1][0])
    named = re.findall(r"([A-Z][a-z]{2}) (\d{4})", period or "")
    return int(named[-1][1]) * 100 + MONTHS_EN.index(named[-1][0]) + 1 if named else 0


def classify(section: str, path: str) -> dict:
    name = _normalise(Path(path).name)
    stem = _normalise(Path(path).stem)
    lower = name.lower()
    meta: dict = {"title": _clean_title(stem), "category": "other", "order": 0}

    if section == "sanjeevani":
        manifest = {_normalise(d["source"]).strip(): d for d in json.loads(REGISTER_MANIFEST.read_text("utf-8"))}
        entry = manifest.get(name.strip())
        period = _date_range(name)
        if entry:
            meta.update(
                title=entry["titleEn"], titleMr=entry["titleMr"], category=SANJEEVANI_CATEGORIES.get(entry["category"], "other"),
                period=entry.get("period") or period, manifestId=entry["id"],
            )
        else:
            meta.update(titleMr=_clean_title(stem), period=period)
        meta["order"] = _sort_order(meta.get("period"))
        return meta
    if section == "registers":
        full = _normalise(path)
        for category, words, english, marathi in REGISTERS:
            if any(word in full or word in full.lower() for word in words):
                period = _date_range(name)
                title = next((en for mr, en in REGISTER_TITLES if mr in name), english or _clean_title(stem))
                meta.update(title=title, titleMr=marathi or _clean_title(stem), category=category, period=period,
                            order=_sort_order(period))
                if category == "reception" and not period:
                    month = re.search(r"रजिस्टर\s+(.+?)\s*$", stem)
                    meta["period"] = month.group(1) if month else None
                    meta["order"] = _month_order(meta["period"])
                break
        return meta

    if section == "legal":
        for key, facts in LEGAL.items():
            if key in lower:
                meta.update(facts)
                break
    elif section == "head_office":
        for marathi, category, english, marathi_title in HEAD_OFFICE:
            if marathi in name:
                period = _date_range(name)
                bank = next((b for b in ("HDFC", "IDBI") if b in name), None)
                title = f"{english}{f' ({bank})' if bank else ''}"
                meta.update(
                    title=title,
                    titleMr=f"{marathi_title}{f' ({bank})' if bank else ''}",
                    category=category,
                    period=period,
                    order=int(re.findall(r"\d{4}(?=\D*$)", name)[-1]) if period else 0,
                )
                break
    else:
        # Match on the file name: zip folder names such as "General Praposals,Requirements list"
        # would otherwise put everything in one category.
        for category, words in PROPOSAL_RULES:
            if any(word in lower for word in words):
                meta["category"] = category
                break
        else:
            folder = _normalise(Path(path).parent.name).lower()
            meta["category"] = "utilisation" if "utilisation" in folder else "thank_you" if "thank" in folder else "proposal"
    return meta


MARATHI_MONTHS = {"जानेवारी": 1, "फेब्रुवारी": 2, "मार्च": 3, "एप्रिल": 4, "मे": 5, "जुन": 6, "जून": 6, "जुलै": 7,
                  "ऑगस्ट": 8, "सप्टेंबर": 9, "ऑक्टोबर": 10, "नोव्हेंबर": 11, "डिसेंबर": 12}


def _month_order(period: str | None) -> int:
    """"मे 2026" -> 202605 (sort key for month-wise registers)."""
    match = re.match(r"(\S+)\s+(\d{4})$", period or "")
    return int(match.group(2)) * 100 + MARATHI_MONTHS[match.group(1)] if match and match.group(1) in MARATHI_MONTHS else 0


# --- Compression -------------------------------------------------------------------------------
def _page_signature(page) -> list[int]:
    """128x128 greyscale thumbnail, used to spot the same page scanned twice."""
    import pymupdf

    matrix = pymupdf.Matrix(128 / page.rect.width, 128 / page.rect.height)
    pix = page.get_pixmap(matrix=matrix, colorspace=pymupdf.csGRAY, alpha=False)
    return [pix.samples[y * pix.stride + x] for y in range(min(128, pix.height)) for x in range(min(128, pix.width))]


def _same_page(a: list[int], b: list[int]) -> bool:
    """Only a true re-scan/copy counts: register pages that merely share a ruled layout and a
    date differ by 5+ on this measure, copies of the same image by under 1."""
    size = min(len(a), len(b))
    has_content = max(a) - min(a) > 40  # blank pages all look alike; never drop them as duplicates
    return has_content and sum(abs(a[i] - b[i]) for i in range(size)) / size < 1.5


def compress_pdf(data: bytes, dpi: int, quality: int) -> tuple[bytes, list[int]] | None:
    """Re-encode a scanned PDF as greyscale JPEG pages, dropping pages repeated in the same file.

    Returns (new bytes, dropped page numbers), or None to keep the original (a PDF with a text
    layer, or one that would not get meaningfully smaller).
    """
    try:
        import pymupdf
    except ImportError:
        raise SystemExit("--compress needs PyMuPDF: pip install -r scripts/requirements.txt") from None

    source = pymupdf.open(stream=data, filetype="pdf")
    if sum(len(page.get_text().strip()) for page in source) > 200:
        return None  # typed/text PDF: already small and searchable
    out = pymupdf.open()
    seen: list[list[int]] = []
    dropped: list[int] = []
    for number, page in enumerate(source, start=1):
        signature = _page_signature(page)
        if any(_same_page(signature, earlier) for earlier in seen):
            dropped.append(number)
            continue
        seen.append(signature)
        pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY, alpha=False)
        new_page = out.new_page(width=page.rect.width, height=page.rect.height)
        new_page.insert_image(new_page.rect, stream=pix.tobytes("jpeg", jpg_quality=quality))
    compressed = out.tobytes(garbage=4, deflate=True)
    if len(compressed) >= len(data) * 0.9:
        return None
    return compressed, dropped


def iter_files(source: Path):
    """(relative path, bytes) for every file in a zip or folder."""
    if source.is_file() and source.suffix.lower() == ".zip":
        with zipfile.ZipFile(source) as archive:
            for info in archive.infolist():
                if not info.is_dir():
                    yield info.filename, archive.read(info)
    elif source.is_file():
        yield source.name, source.read_bytes()
    elif source.is_dir():
        for file in sorted(source.rglob("*")):
            if file.is_file():
                yield str(file.relative_to(source)), file.read_bytes()
    else:
        raise SystemExit(f"Not a zip file or folder: {source}")


async def recompress(db, section: str, apply: bool, dpi: int, quality: int) -> None:
    """Compress the scanned PDFs already stored in a section (frees space on a small cluster)."""
    docs = db[collections.DOCUMENTS]
    files = bucket(db)
    saved = 0
    async for doc in docs.find({"section": section, "format": "PDF", "compressed": {"$ne": True}, "fileId": {"$exists": True}}):
        data = await (await files.open_download_stream(doc["fileId"])).read()
        result = compress_pdf(data, dpi, quality)
        if result is None:
            print(f"   keep {doc['fileName']} (text PDF or already small)")
            continue
        stored, dropped = result
        saved += len(data) - len(stored)
        note = f", dropped repeated pages {dropped}" if dropped else ""
        print(f"   {len(data) / 1e6:6.2f} -> {len(stored) / 1e6:5.2f} MB  {doc['fileName']}{note}")
        if apply:
            new_id = f"file_{doc['sha256'][:16]}_c"
            try:
                await files.delete(new_id)
            except NoFile:
                pass
            await files.upload_from_stream_with_id(new_id, doc["fileName"], io.BytesIO(stored))
            await docs.update_one({"_id": doc["_id"]}, {"$set": {
                "fileId": new_id, "size": len(stored), "originalSize": len(data), "compressed": True,
                "droppedPages": dropped, "storedSha256": hashlib.sha256(stored).hexdigest(),
            }})
            await files.delete(doc["fileId"])
    print(f"\n{'Freed' if apply else 'Would free'} {saved / 1e6:.1f} MB in {section}.")


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--legal", nargs="*", default=[], type=Path)
    parser.add_argument("--proposals", nargs="*", default=[], type=Path)
    parser.add_argument("--head-office", nargs="*", default=[], type=Path, dest="head_office")
    parser.add_argument("--sanjeevani", nargs="*", default=[], type=Path)
    parser.add_argument("--registers", nargs="*", default=[], type=Path)
    parser.add_argument("--compress", action="store_true", help="store scanned PDFs as 100 dpi greyscale (see above)")
    parser.add_argument("--recompress", metavar="SECTION", help="compress the scanned PDFs already stored in SECTION")
    parser.add_argument("--dpi", type=int, default=100)
    parser.add_argument("--quality", type=int, default=50, help="JPEG quality for --compress (default 50)")
    parser.add_argument("--apply", action="store_true", help="upload; without it nothing is written")
    args = parser.parse_args()
    # Marathi file names in a Windows console.
    sys.stdout.reconfigure(encoding="utf-8")

    settings = get_settings()
    client: AsyncMongoClient = AsyncMongoClient(settings.mongodb_uri)
    db = client[settings.mongodb_db_name]
    docs = db[collections.DOCUMENTS]
    files = bucket(db)

    if args.apply:
        await docs.create_index([("id", ASCENDING)], unique=True)
        await docs.create_index([("sha256", ASCENDING)], unique=True)
        await docs.create_index([("section", ASCENDING)])

    if args.recompress:
        await recompress(db, args.recompress, args.apply, args.dpi, args.quality)

    known = {d["sha256"]: d for d in await docs.find({}, {"sha256": 1, "title": 1, "section": 1}).to_list(None)}
    seen: dict[str, str] = {}
    added = skipped = 0
    added_bytes = original_bytes = 0

    sections = (("legal", args.legal), ("proposals", args.proposals), ("head_office", args.head_office),
                ("sanjeevani", args.sanjeevani), ("registers", args.registers))
    for section, sources in sections:
        for source in sources:
            print(f"\n== {section}: {source.name}")
            for path, data in iter_files(source):
                ext = Path(path).suffix.lower()
                if ext not in ALLOWED_EXTENSIONS:
                    print(f"   skip (file type)   {path}")
                    continue
                sha = hashlib.sha256(data).hexdigest()
                if sha in seen:
                    print(f"   skip (duplicate)   {Path(path).name}  = {seen[sha]}")
                    skipped += 1
                    continue
                seen[sha] = Path(path).name
                if sha in known:
                    print(f"   skip (imported)    {Path(path).name}")
                    skipped += 1
                    continue

                stored, extra = data, {}
                if args.compress and ext == ".pdf":
                    result = compress_pdf(data, args.dpi, args.quality)
                    if result is not None:
                        stored, dropped = result
                        extra = {"compressed": True, "originalSize": len(data), "droppedPages": dropped,
                                 "storedSha256": hashlib.sha256(stored).hexdigest()}

                meta = classify(section, path)
                doc = {
                    "id": f"doc_{sha[:16]}",
                    "section": section,
                    "fileName": _normalise(Path(path).name),
                    "folder": _normalise(str(Path(path).parent.name)),
                    "format": ext.lstrip(".").upper(),
                    "contentType": CONTENT_TYPES.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream",
                    "size": len(stored),
                    "sha256": sha,
                    "restricted": section in RESTRICTED_SECTIONS,
                    "importedAt": datetime.now(UTC).isoformat(timespec="seconds"),
                    **extra,
                    **{k: v for k, v in meta.items() if v is not None},
                }
                period = f"  ({doc['period']})" if doc.get("period") else ""
                shrink = f" (from {len(data) / 1e6:.1f})" if extra else ""
                repeats = f"  dropped repeated pages {extra['droppedPages']}" if extra.get("droppedPages") else ""
                print(f"   add  {doc['size'] / 1e6:6.2f} MB{shrink}  [{doc['category']}]  {doc['title']}{period}{repeats}")
                added += 1
                added_bytes += len(stored)
                original_bytes += len(data)
                if args.apply:
                    file_id = f"file_{sha[:16]}"
                    # A file left behind by an interrupted earlier run would block the upload.
                    try:
                        await files.delete(file_id)
                    except NoFile:
                        pass
                    await files.upload_from_stream_with_id(file_id, doc["fileName"], io.BytesIO(stored))
                    await docs.insert_one({**doc, "fileId": file_id})

    if added or skipped:
        print(f"\n{'Imported' if args.apply else 'Would import'} {added} files ({added_bytes / 1e6:.1f} MB stored, "
              f"{original_bytes / 1e6:.1f} MB original); skipped {skipped}.")
    if not args.apply:
        print("Dry run only: add --apply to upload.")
    await client.close()


if __name__ == "__main__":
    asyncio.run(main())
