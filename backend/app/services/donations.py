"""Donations: imported from CharityERP exports, plus receipts issued in PHP Office.

CharityERP (palawi.charityerp.com) is where donations are recorded today. Its Excel/CSV exports
are imported here so PHP Office can show the same figures: today / this month / this financial
year, donation search, cause / mode / centre reports, donor birthdays and duplicate donors.

Columns are matched by name, so any CharityERP export with a header row can be imported:
rows with a date and an amount become donations; donor columns (name, mobile, PAN, date of
birth, address...) update the donor list. Re-importing the same file updates rows instead of
adding them twice.
"""

import csv
import hashlib
import io
import re
import time
from datetime import date, datetime, timedelta
from html.parser import HTMLParser

from pymongo import ASCENDING, UpdateOne
from pymongo.asynchronous.database import AsyncDatabase

from app.db import collections
from app.services.receipts import financial_year

# ---------------------------------------------------------------- columns

# Normalised header (lower case, letters and digits only) -> field.
COLUMNS: dict[str, tuple[str, ...]] = {
    "drid": ("drid", "donationid", "donationrequestid", "requestid", "donreqid"),
    "receiptNo": ("receiptno", "receiptnumber", "recno", "recnumber", "receipt", "receiptid"),
    "date": ("date", "donationdate", "receiptdate", "paymentdate", "transactiondate", "requestdate", "createdat", "createdon"),
    "donorId": ("donorid", "donorcode"),
    "donorName": ("donorname", "name", "donor", "fullname", "nameofdonor"),
    "donorType": ("donortype", "type"),
    "gender": ("gender",),
    "dob": ("dateofbirth", "dob", "birthdate", "dateofbirthfoundedon", "organisationdatefoundedon"),
    "mobile": ("mobile", "mobileno", "mobilenumber", "phone", "phoneno", "contactno", "contactnumber"),
    "email": ("email", "emailid", "emailaddress"),
    "pan": ("pan", "panno", "pannumber", "pancard"),
    "aadhaar": ("aadhaar", "aadhar", "aadhaarno", "aadharno", "aadhaarnumber"),
    "address": ("address", "address1", "fulladdress"),
    "area": ("area", "locality"),
    "city": ("city", "district"),
    "state": ("state",),
    "country": ("country",),
    "pincode": ("zip", "pincode", "pin", "zipcode", "postalcode"),
    "amount": ("amount", "donationamount", "amountrs", "amountinr", "totalamount", "total", "totaldonation", "totaldonationamount"),
    "donationCount": ("noofdonations", "numberofdonations", "donationcount", "totaldonations", "noofreceipts"),
    "mode": ("mode", "paymentmode", "instrument", "instrumenttype", "modeofpayment"),
    "cause": ("cause", "causes", "purpose", "causename"),
    "bank": ("bank", "bankname", "drawnonbank"),
    "txnRef": ("transactionnumber", "transactionno", "txnno", "txnnumber", "chequeno", "chequenumber", "utr", "utrno", "referenceno", "refno", "number", "chequeddno", "chequeddrefutr"),
    "centre": ("dcc", "dccname", "centre", "center", "collectioncentre", "collectioncenter", "user", "userdcc"),
    "status": ("status",),
    "remark": ("remark", "remarks", "note", "notes"),
}
_FIELD_OF = {alias: field for field, aliases in COLUMNS.items() for alias in aliases}
DONOR_FIELDS = ("donorId", "donorName", "donorType", "gender", "dob", "mobile", "email", "pan", "aadhaar", "address", "area", "city", "state", "country", "pincode")


def _norm_header(text: object) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())


# ---------------------------------------------------------------- values

_MONTHS = {m: i for i, m in enumerate(("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"), 1)}


def parse_date(value: object) -> str | None:
    """Excel dates and the usual Indian formats ("17/12/2026", "17-12-26", "17 Dec 2026",
    "2026-12-17", "17 December 2026 05:10 am") -> "2026-12-17"."""
    if value in (None, ""):
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (int, float)) and 20000 < value < 80000:  # Excel serial number
        return (date(1899, 12, 30) + timedelta(days=int(value))).isoformat()
    text = str(value).strip().lower()
    if m := re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", text):
        y, mo, d = int(m[1]), int(m[2]), int(m[3])
    elif m := re.match(r"^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})", text):
        d, mo, y = int(m[1]), int(m[2]), int(m[3])
    elif m := re.match(r"^(\d{1,2})[\s\-/]+([a-z]{3})[a-z]*[\s\-/,]+(\d{2,4})", text):
        d, mo, y = int(m[1]), _MONTHS.get(m[2], 0), int(m[3])
    else:
        return None
    if y < 100:
        y += 2000 if y < 50 else 1900
    try:
        return date(y, mo, d).isoformat()
    except ValueError:
        return None


def parse_amount(value: object) -> float | None:
    if value in (None, ""):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = re.sub(r"[^\d.\-]", "", str(value).replace(",", ""))
    try:
        return float(text) if text not in ("", "-", ".") else None
    except ValueError:
        return None


def _text(value: object) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return re.sub(r"\s+", " ", str(value)).strip().lstrip("'")


def mobile_digits(value: str | None) -> str:
    digits = re.sub(r"\D", "", value or "")
    return digits[-10:] if len(digits) >= 10 else ""


def name_key(value: str | None) -> str:
    text = re.sub(r"\b(mr|mrs|ms|miss|dr|shri|smt|sau|kum)\b\.?", " ", (value or "").lower())
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", text).split())


MODES = ("Cash", "NEFT/RTGS", "Cheque", "DD", "UPI", "Online", "Payment Gateway")


def normalise_mode(value: str | None) -> str:
    """Payment modes as CharityERP names them (its Instruments settings)."""
    text = (value or "").lower()
    for keys, mode in (
        (("upi", "qr", "gpay", "phonepe", "paytm"), "UPI"),
        (("neft", "rtgs", "imps", "bank transfer", "transfer"), "NEFT/RTGS"),
        (("cheque", "check", "chq"), "Cheque"),
        (("dd", "demand draft"), "DD"),
        (("gateway", "razorpay", "payu", "ccavenue"), "Payment Gateway"),
        (("online", "card", "net banking", "netbanking"), "Online"),
        (("cash",), "Cash"),
    ):
        if any(re.search(rf"(?<![a-z]){re.escape(k)}(?![a-z])", text) for k in keys):
            return mode
    return (value or "").strip() or "Not specified"


# ---------------------------------------------------------------- reading files

class _HtmlTable(HTMLParser):
    """Many systems save "Excel" exports as an HTML table with an .xls name."""

    def __init__(self) -> None:
        super().__init__()
        self.rows: list[list[str]] = []
        self._row: list[str] | None = None
        self._cell: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._row is not None and self._cell is not None:
            self._row.append(" ".join("".join(self._cell).split()))
            self._cell = None
        elif tag == "tr" and self._row is not None:
            self.rows.append(self._row)
            self._row = None

    def handle_data(self, data):
        if self._cell is not None:
            self._cell.append(data)


class UnreadableFile(ValueError):
    pass


def read_rows(content: bytes, filename: str) -> list[list[object]]:
    head = content[:2048].lstrip().lower()
    if content[:4] == b"PK\x03\x04":  # .xlsx is a zip file
        from openpyxl import load_workbook

        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        sheet = workbook.worksheets[0]
        return [list(row) for row in sheet.iter_rows(values_only=True)]
    if head.startswith((b"<", b"\xef\xbb\xbf<")) or b"<table" in head:
        parser = _HtmlTable()
        parser.feed(content.decode("utf-8", errors="replace"))
        return parser.rows
    if content[:8] == b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1":
        raise UnreadableFile("This is an old-format .xls file. Open it in Excel and use Save As → Excel Workbook (.xlsx) or CSV, then import that.")
    text = content.decode("utf-8-sig", errors="replace")
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel
    return [row for row in csv.reader(io.StringIO(text), dialect)]


def _find_header(rows: list[list[object]]) -> tuple[int, dict[int, str]]:
    """The first row (of the first 30) where at least three columns are recognised."""
    best: tuple[int, dict[int, str]] = (-1, {})
    for index, row in enumerate(rows[:30]):
        mapping: dict[int, str] = {}
        for col, cell in enumerate(row):
            field = _FIELD_OF.get(_norm_header(cell))
            if field and field not in mapping.values():
                mapping[col] = field
        if len(mapping) > len(best[1]):
            best = (index, mapping)
        if len(mapping) >= 5:
            break
    if len(best[1]) < 3:
        raise UnreadableFile("No header row found. The file needs column headings such as Donor Name, Date, Amount, Mode.")
    return best


# ---------------------------------------------------------------- import

def _donor_key(record: dict) -> str:
    if record.get("donorId"):
        return f"erp:{record['donorId']}"
    return f"name:{name_key(record.get('donorName'))}|{mobile_digits(record.get('mobile'))}"


def _donation_id(record: dict, key: str) -> str:
    if record.get("drid"):
        return f"don_{record['drid']}"
    raw = "|".join(str(record.get(f) or "") for f in ("receiptNo", "date", "amount", "txnRef", "cause", "mode")) + "|" + key
    return "don_" + hashlib.sha1(raw.encode()).hexdigest()[:16]


async def import_file(db: AsyncDatabase, content: bytes, filename: str) -> dict:
    rows = read_rows(content, filename)
    header_index, mapping = _find_header(rows)
    headers = rows[header_index]
    unknown = [_text(h) for col, h in enumerate(headers) if col not in mapping and _text(h) and _norm_header(h) not in ("srno", "sno", "sr", "no")]

    donors: dict[str, dict] = {}
    donations: dict[str, dict] = {}
    skipped = 0
    has_dates = "date" in mapping.values()
    now = datetime.now().isoformat(timespec="seconds")
    for row in rows[header_index + 1:]:
        raw = {field: row[col] if col < len(row) else None for col, field in mapping.items()}
        if not any(_text(v) for v in raw.values()):
            continue
        record = {field: _text(value) for field, value in raw.items()}
        if not record.get("donorName") and not record.get("donorId"):
            skipped += 1
            continue
        if _norm_header(record.get("donorName")) in ("total", "grandtotal"):
            continue
        record["dob"] = parse_date(raw.get("dob")) or ""
        key = _donor_key(record)
        donor = donors.setdefault(key, {"key": key})
        # Only filled-in columns are saved, so a file without (say) a PAN column keeps the PANs already stored.
        for field in DONOR_FIELDS:
            if record.get(field):
                donor[field] = record[field].upper() if field == "pan" else record[field]

        day = parse_date(raw.get("date"))
        amount = parse_amount(raw.get("amount"))
        if has_dates and day and amount is not None:
            donation = {
                "donorKey": key,
                "donorName": record.get("donorName", ""),
                "date": day,
                "amount": amount,
                "mode": normalise_mode(record.get("mode")),
                "cause": record.get("cause") or "General",
                "centre": record.get("centre") or "",
                **{f: record.get(f, "") for f in ("drid", "receiptNo", "bank", "txnRef", "status", "remark", "mobile", "pan")},
            }
            donation["id"] = _donation_id(donation, key)
            donations[donation["id"]] = donation
        elif has_dates:
            skipped += 1
        elif amount is not None:
            donor["periodTotal"] = amount  # donor-wise report: total for the exported period
            if record.get("donationCount"):
                donor["periodCount"] = parse_amount(record["donationCount"])

    if not donors:
        raise UnreadableFile("No donor rows found under the header row.")

    donor_ops = [
        UpdateOne({"key": key}, {"$set": {**donor, "updatedAt": now}, "$setOnInsert": {"importedAt": now}}, upsert=True)
        for key, donor in donors.items()
    ]
    donation_ops = [
        UpdateOne({"id": did}, {"$set": {**donation, "updatedAt": now, "source": "charityerp"}}, upsert=True)
        for did, donation in donations.items()
    ]
    await db[collections.DONATION_DONORS].create_index([("key", ASCENDING)], unique=True)
    await db[collections.DONATIONS].create_index([("id", ASCENDING)], unique=True)
    donor_result = await db[collections.DONATION_DONORS].bulk_write(donor_ops, ordered=False)
    donation_result = await db[collections.DONATIONS].bulk_write(donation_ops, ordered=False) if donation_ops else None
    invalidate()

    return {
        "file": filename,
        "columns": sorted(set(mapping.values())),
        "ignoredColumns": unknown,
        "donorsAdded": donor_result.upserted_count,
        "donorsUpdated": donor_result.matched_count,
        "donationsAdded": donation_result.upserted_count if donation_result else 0,
        "donationsUpdated": donation_result.matched_count if donation_result else 0,
        "rowsSkipped": skipped,
        "hasDonationDates": has_dates,
    }


# ---------------------------------------------------------------- cached data

# Atlas's free tier is slow to send whole collections, so they are kept in memory briefly and
# reloaded at once after an import, a merge or a new receipt here. Kept short because on Vercel
# each server copy has its own memory: another copy shows a change within this many seconds.
CACHE_SECONDS = 30
_cache: dict = {"at": 0.0, "donations": None, "donors": None}


def invalidate() -> None:
    _cache["at"] = 0.0


def _from_receipt(receipt: dict) -> dict:
    return {
        "id": receipt["id"],
        "source": "receipt",
        "donorKey": f"name:{name_key(receipt.get('donorName'))}|{mobile_digits(receipt.get('mobile'))}",
        "donorName": receipt.get("donorName", ""),
        "date": receipt.get("donationDate") or receipt.get("receiptDate"),
        "amount": float(receipt.get("amount") or 0),
        "mode": normalise_mode(receipt.get("paymentMode")),
        "cause": "General",
        "centre": "PHP Office",
        "receiptNo": receipt.get("fileName") or str(receipt.get("receiptNo", "")),
        "txnRef": receipt.get("txnRef", ""),
        "remark": receipt.get("remark", ""),
        "mobile": receipt.get("mobile", ""),
        "pan": receipt.get("pan", ""),
        "status": "Receipt issued",
    }


async def _load(db: AsyncDatabase) -> tuple[list[dict], list[dict]]:
    if _cache["donations"] is None or time.monotonic() - _cache["at"] > CACHE_SECONDS:
        hidden = {"_id": 0, "updatedAt": 0, "importedAt": 0}
        erp = await db[collections.DONATIONS].find({}, hidden).to_list(None)
        receipts = await db[collections.DONATION_RECEIPTS].find(
            {"status": "issued", "donationType": {"$ne": "inkind"}}, {"_id": 0}
        ).to_list(None)
        donors = await db[collections.DONATION_DONORS].find({"mergedInto": {"$exists": False}}, hidden).to_list(None)
        # A receipt that is also in the CharityERP export (same date, amount and reference) is counted once.
        seen = {(d["date"], d["amount"], d.get("txnRef") or "") for d in erp}
        extra = [r for r in map(_from_receipt, receipts) if r["date"] and (r["date"], r["amount"], r["txnRef"]) not in seen]
        rows = sorted(erp + extra, key=lambda d: (d["date"], d["id"]), reverse=True)
        _cache.update(at=time.monotonic(), donations=rows, donors=donors)
    return _cache["donations"], _cache["donors"]


# ---------------------------------------------------------------- figures

def _month_starts(on: date, count: int) -> list[date]:
    months, d = [], on.replace(day=1)
    for _ in range(count):
        months.append(d)
        d = (d - timedelta(days=1)).replace(day=1)
    return months[::-1]


async def summary(db: AsyncDatabase, on: date) -> dict:
    donations, donors = await _load(db)
    today, month, fy = on.isoformat(), on.isoformat()[:7], financial_year(on.isoformat())

    def total(rows: list[dict]) -> dict:
        return {"amount": sum(d["amount"] for d in rows), "count": len(rows)}

    first_gift: dict[str, str] = {}
    for d in donations:
        if d["date"] < first_gift.get(d["donorKey"], "9999"):
            first_gift[d["donorKey"]] = d["date"]
    months = _month_starts(on, 12)
    monthly = []
    for m in months:
        key = m.isoformat()[:7]
        rows = [d for d in donations if d["date"].startswith(key)]
        monthly.append({
            "month": key,
            "amount": sum(d["amount"] for d in rows),
            "count": len(rows),
            "newDonors": sum(1 for first in first_gift.values() if first.startswith(key)),
        })
    donor_keys = {d["key"] for d in donors} | {d["donorKey"] for d in donations}
    return {
        "date": today,
        "fy": fy,
        "today": total([d for d in donations if d["date"] == today]),
        "month": total([d for d in donations if d["date"].startswith(month)]),
        "year": total([d for d in donations if financial_year(d["date"]) == fy]),
        "monthly": monthly,
        "donorCount": len(donor_keys),
        "centres": sorted({d["centre"] for d in donations if d.get("centre")}),
        "lastDonation": donations[0]["date"] if donations else None,
        "importedDonations": sum(1 for d in donations if d.get("source") == "charityerp"),
    }


async def options(db: AsyncDatabase) -> dict:
    donations, _ = await _load(db)
    return {
        "causes": sorted({d["cause"] for d in donations if d.get("cause")}),
        "modes": sorted({d["mode"] for d in donations if d.get("mode")}),
        "centres": sorted({d["centre"] for d in donations if d.get("centre")}),
        "statuses": sorted({d["status"] for d in donations if d.get("status")}),
    }


async def search(db: AsyncDatabase, filters: dict, limit: int = 500) -> dict:
    donations, _ = await _load(db)

    def has(value: str | None, needle: str) -> bool:
        return needle.lower() in (value or "").lower()

    rows = donations
    if q := filters.get("number"):
        rows = [d for d in rows if has(d.get("drid"), q) or has(d.get("receiptNo"), q)]
    if q := filters.get("donor"):
        digits = re.sub(r"\D", "", q)
        rows = [d for d in rows if has(d.get("donorName"), q) or has(d.get("pan"), q) or (len(digits) >= 4 and digits in re.sub(r"\D", "", d.get("mobile") or ""))]
    for field in ("cause", "mode", "centre", "status"):
        if value := filters.get(field):
            rows = [d for d in rows if d.get(field) == value]
    if q := filters.get("txnRef"):
        rows = [d for d in rows if has(d.get("txnRef"), q)]
    if q := filters.get("remark"):
        rows = [d for d in rows if has(d.get("remark"), q)]
    if (low := filters.get("minAmount")) is not None:
        rows = [d for d in rows if d["amount"] >= low]
    if (high := filters.get("maxAmount")) is not None:
        rows = [d for d in rows if d["amount"] <= high]
    if start := filters.get("from"):
        rows = [d for d in rows if d["date"] >= start]
    if end := filters.get("to"):
        rows = [d for d in rows if d["date"] <= end]
    return {"total": len(rows), "amount": sum(d["amount"] for d in rows), "rows": rows[:limit], "limit": limit}


async def report(db: AsyncDatabase, start: str, end: str) -> dict:
    donations, _ = await _load(db)
    rows = [d for d in donations if start <= d["date"] <= end]
    grand = sum(d["amount"] for d in rows)

    def split(field: str) -> list[dict]:
        groups: dict[str, dict] = {}
        for d in rows:
            name = d.get(field) or "Not specified"
            g = groups.setdefault(name, {"name": name, "amount": 0.0, "count": 0})
            g["amount"] += d["amount"]
            g["count"] += 1
        for g in groups.values():
            g["percent"] = round(100 * g["amount"] / grand, 2) if grand else 0
        return sorted(groups.values(), key=lambda g: -g["amount"])

    return {
        "from": start,
        "to": end,
        "total": grand,
        "count": len(rows),
        "average": round(grand / len(rows)) if rows else 0,
        "byCause": split("cause"),
        "byMode": split("mode"),
        "byCentre": split("centre"),
    }


# ---------------------------------------------------------------- donors

def _public_donor(donor: dict, stats: dict[str, dict]) -> dict:
    s = stats.get(donor["key"], {})
    return {
        "key": donor["key"],
        "name": donor.get("donorName", ""),
        "donorId": donor.get("donorId", ""),
        "type": donor.get("donorType", ""),
        "dob": donor.get("dob", ""),
        "mobile": donor.get("mobile", ""),
        "email": donor.get("email", ""),
        "pan": donor.get("pan", ""),
        "city": donor.get("city") or donor.get("area") or "",
        "donations": s.get("count", 0),
        "amount": s.get("amount", 0.0),
        "lastDonation": s.get("last"),
    }


def _donor_stats(donations: list[dict]) -> dict[str, dict]:
    stats: dict[str, dict] = {}
    for d in donations:
        s = stats.setdefault(d["donorKey"], {"count": 0, "amount": 0.0, "last": None})
        s["count"] += 1
        s["amount"] += d["amount"]
        s["last"] = max(s["last"] or "", d["date"])
    return stats


async def birthdays(db: AsyncDatabase, on: date, start: str | None, end: str | None) -> dict:
    """Today's, the next 7 and 30 days' birthdays, and those in a date range (by day and month)."""
    donations, donors = await _load(db)
    stats = _donor_stats(donations)
    people = []
    for donor in donors:
        dob = donor.get("dob")
        if not dob or (donor.get("donorType") or "").lower().startswith("org"):
            continue
        born = date.fromisoformat(dob)
        people.append((born, _public_donor(donor, stats)))

    def next_birthday(born: date, after: date) -> date:
        for year in (after.year, after.year + 1):
            try:
                day = born.replace(year=year)
            except ValueError:  # 29 February
                day = date(year, 3, 1)
            if day >= after:
                return day
        return after

    def within(first: date, last: date) -> list[dict]:
        out = []
        for born, person in people:
            day = next_birthday(born, first)
            if day <= last:
                out.append({**person, "birthday": day.isoformat(), "turns": day.year - born.year})
        return sorted(out, key=lambda p: (p["birthday"], p["name"]))

    range_list: list[dict] = []
    if start and end and start <= end:
        first, last = date.fromisoformat(start), date.fromisoformat(end)
        for born, person in people:
            # Every birthday between the two dates (a range may span a year end).
            for year in range(first.year, last.year + 1):
                try:
                    day = born.replace(year=year)
                except ValueError:
                    day = date(year, 3, 1)
                if first <= day <= last:
                    range_list.append({**person, "birthday": day.isoformat(), "turns": year - born.year})
        range_list.sort(key=lambda p: (p["birthday"], p["name"]))
    return {
        "date": on.isoformat(),
        "withDob": len(people),
        "today": within(on, on),
        "next7": within(on + timedelta(days=1), on + timedelta(days=7)),
        "next30": within(on + timedelta(days=1), on + timedelta(days=30)),
        "range": range_list,
    }


DUPLICATE_FIELDS = ("name", "mobile", "email", "pan", "dob", "aadhaar")


async def duplicates(db: AsyncDatabase, by: str, organisations: bool) -> list[dict]:
    """Groups of donors that share a name, mobile, email, PAN, date of birth or Aadhaar."""
    donations, donors = await _load(db)
    stats = _donor_stats(donations)

    def keyed(donor: dict) -> str:
        if by == "name":
            return name_key(donor.get("donorName"))
        if by == "mobile":
            return mobile_digits(donor.get("mobile"))
        if by == "aadhaar":
            return re.sub(r"\D", "", donor.get("aadhaar") or "")
        if by == "dob":
            return donor.get("dob") or ""
        return (donor.get(by) or "").strip().lower()

    groups: dict[str, list[dict]] = {}
    for donor in donors:
        is_org = (donor.get("donorType") or "").lower().startswith("org")
        if is_org != organisations:
            continue
        if key := keyed(donor):
            groups.setdefault(key, []).append(_public_donor(donor, stats))
    found = [{"match": key, "donors": sorted(group, key=lambda d: -d["donations"])} for key, group in groups.items() if len(group) > 1]
    return sorted(found, key=lambda g: (-len(g["donors"]), g["match"]))[:300]


class MergeError(ValueError):
    pass


async def merge(db: AsyncDatabase, keep: str, others: list[str]) -> dict:
    """Move the donations of `others` to `keep`; the merged donors are kept but hidden."""
    others = [o for o in dict.fromkeys(others) if o != keep]
    if not others:
        raise MergeError("Choose at least one other donor to merge.")
    kept = await db[collections.DONATION_DONORS].find_one({"key": keep, "mergedInto": {"$exists": False}})
    if not kept:
        raise MergeError("The donor to keep was not found.")
    found = await db[collections.DONATION_DONORS].count_documents({"key": {"$in": others}, "mergedInto": {"$exists": False}})
    if found != len(others):
        raise MergeError("Some donors to merge were not found (already merged?).")
    moved = await db[collections.DONATIONS].update_many(
        {"donorKey": {"$in": others}}, {"$set": {"donorKey": keep, "donorName": kept.get("donorName", "")}}
    )
    now = datetime.now().isoformat(timespec="seconds")
    await db[collections.DONATION_DONORS].update_many({"key": {"$in": others}}, {"$set": {"mergedInto": keep, "mergedAt": now}})
    invalidate()
    return {"kept": keep, "merged": len(others), "donationsMoved": moved.modified_count}
