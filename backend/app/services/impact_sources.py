"""Figures for impact reports, read straight from the other Palawi tools' collections.

The tools share one MongoDB cluster, so the figures are read directly and the tools themselves
are not changed. Every figure is counted when it is asked for: nothing is cached. School and
Gate Register live in this app's database (Palawi-CSR); Medical (`medtrack`), SRP (`srp`) and
Inventory (`Palawi-Inventory`) keep their own databases on the same cluster. Only counts leave this module: never names or other
personal details. If a tool renames a field, its figures come back as notes, not as silent zeros.

Collections read (owned by the other tools, read-only here):
- School: school_admissions, school_leaving_certificates
- Medical (database `medtrack`, where the Medical tool saves; Palawi-CSR has an old copy): medication_logs, vitals_register, albendazole_record, apnaghar_tablet_register,
  inward_register, outward_register
- Gate Register: gate_register
- SRP (database `srp`): srp_store_items, srp_store_sections, rawmaterials
- Inventory (database `Palawi-Inventory`): items; its transfers are read where they arrive
  (srp.rawmaterials and the medical stock requests, all with source "palawi-inventory")
"""

from collections.abc import Awaitable, Callable
from datetime import date, datetime, time
from typing import Any

from pymongo.asynchronous.database import AsyncDatabase

Figure = dict[str, Any]
Note = dict[str, str]


def _figure(key: str, value: float | int | None, label: str, label_mr: str, unit: str = "") -> Figure:
    """`unit` is "" (a count), "%" (shown after the value) or "₹" (shown before it)."""
    return {"key": key, "value": value, "unit": unit, "label": label, "labelMr": label_mr}


def _note(en: str, mr: str) -> Note:
    return {"en": en, "mr": mr}


def _percent(part: int, whole: int) -> float | None:
    return round(100 * part / whole, 1) if whole else None


def _day_range(start: date, end: date) -> dict[str, datetime]:
    """Mongo filter for datetime fields from the start of `start` to the end of `end`."""
    return {"$gte": datetime.combine(start, time.min), "$lte": datetime.combine(end, time.max)}


def _iso_range(start: date, end: date) -> dict[str, str]:
    """Mongo filter for dates stored as 'YYYY-MM-DD' strings."""
    return {"$gte": start.isoformat(), "$lte": end.isoformat()}


# --- School ------------------------------------------------------------------------------------


async def school_figures(db: AsyncDatabase, start: date, end: date) -> tuple[list[Figure], list[Note]]:
    figures: list[Figure] = []
    notes: list[Note] = []
    s, e = start.isoformat(), end.isoformat()

    admissions = await db["school_admissions"].find(
        {}, {"_id": 0, "admissionDate": 1, "leavingDate": 1, "status": 1, "school": 1}
    ).to_list()
    if not admissions:
        return [], [_note("No school admissions found.", "शाळेचे प्रवेश सापडले नाहीत.")]

    enrolled = {"primary": 0, "secondary": 0}
    unplaced = 0
    for a in admissions:
        admitted = a.get("admissionDate")
        if not admitted or admitted > e:
            continue
        left = a.get("leavingDate")
        if a.get("status") == "left" and not left:
            unplaced += 1  # left on an unknown date: cannot tell if they studied in this period
            continue
        if not left or left >= s:
            enrolled[a.get("school") if a.get("school") in enrolled else "primary"] += 1

    total = enrolled["primary"] + enrolled["secondary"]
    figures.append(_figure("students_enrolled", total, "children studying at Palawi Dnyanmandir", "मुले पालवी ज्ञानमंदिरात शिकत होती"))
    figures.append(_figure("students_primary", enrolled["primary"], "children in primary school", "मुले प्राथमिक शाळेत"))
    figures.append(_figure("students_secondary", enrolled["secondary"], "children in secondary school", "मुले माध्यमिक शाळेत"))

    new_admissions = await db["school_admissions"].count_documents({"admissionDate": _iso_range(start, end)})
    figures.append(_figure("new_admissions", new_admissions, "new admissions", "नवीन प्रवेश"))

    certificates = await db["school_leaving_certificates"].count_documents({"issueDate": _iso_range(start, end)})
    figures.append(_figure("leaving_certificates", certificates, "leaving certificates issued", "शाळा सोडल्याचे दाखले दिले"))

    if unplaced:
        notes.append(
            _note(
                f"{unplaced} students are marked as left without a leaving date and are not counted.",
                f"{unplaced} विद्यार्थी शाळा सोडलेले आहेत पण सोडल्याची तारीख नाही; ते मोजलेले नाहीत.",
            )
        )
    return figures, notes


# --- Medical -----------------------------------------------------------------------------------


MEDICAL_DB = "medtrack"


async def medical_figures(db: AsyncDatabase, start: date, end: date) -> tuple[list[Figure], list[Note]]:
    db = db.client[MEDICAL_DB]  # the Medical tool's own database (live), not the old copy here
    figures: list[Figure] = []
    notes: list[Note] = []

    # Daily medication rounds (each log is one scheduled dose).
    doses = {"COMPLETED": 0, "MISSED": 0, "SKIPPED": 0}
    residents: set[str] = set()
    async for log in db["medication_logs"].find(
        {"taskDate": _iso_range(start, end)}, {"_id": 0, "status": 1, "candidateId": 1}
    ):
        if log.get("status") in doses:
            doses[log["status"]] += 1
        if log.get("candidateId") is not None:
            residents.add(str(log["candidateId"]))
    scheduled = sum(doses.values())
    if scheduled:
        figures.append(_figure("residents_on_medication", len(residents), "residents on regular medication", "निवासी नियमित औषधोपचारावर"))
        figures.append(_figure("doses_given", doses["COMPLETED"], "medicine doses given", "औषधांचे डोस दिले"))
        figures.append(
            _figure("dose_adherence", _percent(doses["COMPLETED"], scheduled), "of scheduled doses were given", "नियोजित डोसपैकी दिले", "%")
        )

    # Health check-ups (BP, SpO2, pulse, weight).
    vitals = await db["vitals_register"].find({"date": _day_range(start, end)}, {"_id": 0, "name": 1}).to_list()
    if vitals:
        people = {str(v.get("name", "")).strip().lower() for v in vitals if v.get("name")}
        figures.append(_figure("health_checkups", len(vitals), "health check-ups (BP, SpO2, pulse, weight)", "आरोग्य तपासण्या (रक्तदाब, SpO2, नाडी, वजन)"))
        figures.append(_figure("people_checked", len(people), "people had regular health check-ups", "व्यक्तींची नियमित आरोग्य तपासणी"))

    # Deworming (albendazole): a dose counts when its round date falls in the period.
    rounds = 0
    children: set[str] = set()
    async for r in db["albendazole_record"].find(
        {"$or": [{"round1Date": _day_range(start, end)}, {"round2Date": _day_range(start, end)}]},
        {"_id": 0, "name": 1, "round1Date": 1, "round2Date": 1, "round2Status": 1},
    ):
        lo, hi = datetime.combine(start, time.min), datetime.combine(end, time.max)
        if r.get("round1Date") and lo <= r["round1Date"] <= hi:
            rounds += 1
        if r.get("round2Date") and lo <= r["round2Date"] <= hi and r.get("round2Status") == "GIVEN":
            rounds += 1
        children.add(str(r.get("name", "")).strip().lower())
    if rounds:
        figures.append(_figure("children_dewormed", len(children), "children received deworming (albendazole)", "मुलांना जंतनाशक (अल्बेंडाझोल) दिले"))
        figures.append(_figure("deworming_doses", rounds, "deworming doses given", "जंतनाशक डोस दिले"))

    # Apna Ghar monthly tablet register: months that overlap the period.
    taken = due = 0
    apnaghar: set[str] = set()
    async for m in db["apnaghar_tablet_register"].find(
        {"periodStart": {"$lte": datetime.combine(end, time.max)}, "periodEnd": {"$gte": datetime.combine(start, time.min)}},
        {"_id": 0, "resident": 1, "taken": 1, "due": 1},
    ):
        taken += int(m.get("taken") or 0)
        due += int(m.get("due") or 0)
        apnaghar.add(str(m.get("resident", "")).strip().lower())
    if due:
        figures.append(_figure("apnaghar_residents", len(apnaghar), "Apna Ghar residents on daily tablets", "अपना घर निवासी रोजच्या गोळ्यांवर"))
        figures.append(_figure("apnaghar_adherence", _percent(taken, due), "of Apna Ghar tablets were taken", "अपना घरच्या गोळ्यांपैकी घेतल्या", "%"))

    # Medicines and supplies received and given out.
    received = {"MEDICINE": 0, "SUPPLY": 0}
    async for i in db["inward_register"].find({"date": _day_range(start, end)}, {"_id": 0, "category": 1}):
        if i.get("category") in received:
            received[i["category"]] += 1
    given = await db["outward_register"].count_documents({"date": _day_range(start, end)})
    if received["MEDICINE"] or received["SUPPLY"]:
        figures.append(_figure("medicine_receipts", received["MEDICINE"], "medicine stock entries received", "औषध साठा नोंदी मिळाल्या"))
        figures.append(_figure("supply_receipts", received["SUPPLY"], "medical supply entries received", "वैद्यकीय साहित्य नोंदी मिळाल्या"))
    if given:
        figures.append(_figure("medicine_issued", given, "medicine and supply issues to residents", "निवाशांना औषधे व साहित्य दिल्याच्या नोंदी"))

    if not figures:
        notes.append(_note("No medical records in this period.", "या कालावधीत वैद्यकीय नोंदी नाहीत."))
    return figures, notes


# --- Gate Register ------------------------------------------------------------------------------


def _gate_date(text: Any) -> date | None:
    """Gate register dates are stored as text such as '27-Sep-26'."""
    try:
        return datetime.strptime(str(text).strip(), "%d-%b-%y").date()
    except ValueError:
        return None


# Visit reasons (the register's `remarks`) worth reporting on their own.
GATE_REASONS = {
    "Donation": ("visits to give a donation", "देणगी देण्यासाठी भेटी"),
    "Birthday Celebration": ("birthday celebrations with the children", "मुलांसोबत वाढदिवस साजरे"),
    "School/College Visit": ("visits by schools and colleges", "शाळा व महाविद्यालयांच्या भेटी"),
}


async def gate_figures(db: AsyncDatabase, start: date, end: date) -> tuple[list[Figure], list[Note]]:
    visits = 0
    visitors: set[str] = set()
    reasons = dict.fromkeys(GATE_REASONS, 0)
    unreadable = 0
    async for row in db["gate_register"].find({}, {"_id": 0, "date": 1, "visitorName": 1, "mobileNo": 1, "remarks": 1}):
        day = _gate_date(row.get("date"))
        if day is None:
            unreadable += 1
            continue
        if not start <= day <= end:
            continue
        visits += 1
        visitors.add(f"{str(row.get('visitorName', '')).strip().lower()}|{str(row.get('mobileNo', '')).strip()}")
        if row.get("remarks") in reasons:
            reasons[row["remarks"]] += 1

    figures: list[Figure] = []
    notes: list[Note] = []
    if visits:
        figures.append(_figure("gate_visits", visits, "visits by well-wishers and community members", "हितचिंतक व समाजातील लोकांच्या भेटी"))
        figures.append(_figure("gate_visitors", len(visitors), "different visitors", "वेगवेगळे अभ्यागत"))
        for reason, (label, label_mr) in GATE_REASONS.items():
            if reasons[reason]:
                key = "gate_" + reason.lower().replace("/", "_").replace(" ", "_")
                figures.append(_figure(key, reasons[reason], label, label_mr))
    else:
        notes.append(_note("No gate register visits in this period.", "या कालावधीत गेट रजिस्टरमध्ये भेटी नाहीत."))
    if unreadable:
        notes.append(_note(f"{unreadable} gate entries have an unreadable date and are not counted.", f"{unreadable} गेट नोंदींची तारीख वाचता आली नाही; त्या मोजलेल्या नाहीत."))
    return figures, notes


# --- SRP (store) -------------------------------------------------------------------------------

SRP_DB = "srp"
INVENTORY_DB = "Palawi-Inventory"
FROM_INVENTORY = "palawi-inventory"  # `source` of a transfer sent by the Inventory tool


async def srp_figures(db: AsyncDatabase, start: date, end: date) -> tuple[list[Figure], list[Note]]:
    srp = db.client[SRP_DB]
    figures: list[Figure] = []
    notes: list[Note] = []

    # Stock: the store keeps one counted figure per product (a stock-take, not dated movements).
    products = units = sold = 0
    value = revenue = 0.0
    unpriced = to_check = 0
    sections: set[str] = set()
    async for item in srp["srp_store_items"].find(
        {}, {"_id": 0, "qty": 1, "price": 1, "soldQty": 1, "revenue": 1, "section": 1, "needsCheck": 1}
    ):
        qty = int(item.get("qty") or 0)
        if qty > 0:
            products += 1
            units += qty
            sections.add(str(item.get("section")))
            if item.get("price"):
                value += qty * float(item["price"])
            else:
                unpriced += 1
        sold += int(item.get("soldQty") or 0)
        revenue += float(item.get("revenue") or 0)
        to_check += bool(item.get("needsCheck"))

    counted = await srp["srp_store_sections"].find_one({}, {"_id": 0, "countedOn": 1}, sort=[("countedOn", -1)])
    on = str((counted or {}).get("countedOn", ""))
    if products and on > end.isoformat():
        # A stock-take after the period says nothing about the period itself.
        notes.append(_note(f"Stock was counted on {on}, after this period, so it is not included.", f"साठा {on} रोजी मोजला, या कालावधीनंतर; म्हणून तो धरलेला नाही."))
    elif products:
        figures.append(_figure("srp_products", products, "products made and in stock at the SRP store", "एसआरपी दालनात तयार वस्तू साठ्यात"))
        figures.append(_figure("srp_units", units, "units in stock", "नग साठ्यात"))
        figures.append(_figure("srp_sections", len(sections), "store sections (creation centre, pots, sales hall, Navneet)", "दालन विभाग (क्रिएशन सेंटर, कुंडी, विक्री दालन, नवनीत)"))
        if value:
            figures.append(_figure("srp_stock_value", round(value), "worth of stock at sale price", "विक्री किमतीनुसार साठ्याचे मूल्य", "₹"))
        notes.append(
            _note(
                f"Stock figures are from the stock count of {on}."
                + (f" {unpriced} products have no single price and are left out of the value." if unpriced else ""),
                f"साठ्याचे आकडे {on} रोजीच्या मोजणीचे आहेत."
                + (f" {unpriced} वस्तूंना एकच किंमत नाही; त्या मूल्यात धरलेल्या नाहीत." if unpriced else ""),
            )
        )
    stock_included = bool(figures)
    if sold and stock_included:
        figures.append(_figure("srp_units_sold", sold, "units sold", "नग विकले"))
        figures.append(_figure("srp_revenue", round(revenue), "sales revenue", "विक्रीचे उत्पन्न", "₹"))
        notes.append(_note("Sales are totals to date: the store does not record sale dates.", "विक्री आजपर्यंतची एकूण आहे: दालनात विक्रीची तारीख नोंदवली जात नाही."))
    elif stock_included:
        notes.append(_note("No sales recorded yet.", "अजून विक्रीची नोंद नाही."))
    if to_check and stock_included:
        notes.append(_note(f"{to_check} stock entries are marked to be checked.", f"{to_check} साठा नोंदी तपासायच्या आहेत."))

    # Raw materials received from the central stores in the period.
    received = await srp["rawmaterials"].count_documents(
        {"status": "APPROVED", "sentAt": _day_range(start, end)}
    )
    if received:
        figures.append(_figure("srp_materials_received", received, "raw material deliveries received from the stores", "भांडारातून कच्च्या मालाच्या खेपा मिळाल्या"))

    if not figures:
        notes.append(_note("No SRP figures for this period.", "या कालावधीसाठी एसआरपीचे आकडे नाहीत."))
    return figures, notes


# --- Inventory (central stores) -------------------------------------------------------------------


async def inventory_figures(db: AsyncDatabase, start: date, end: date) -> tuple[list[Figure], list[Note]]:
    figures: list[Figure] = []
    notes: list[Note] = []

    items = await db.client[INVENTORY_DB]["items"].count_documents({"active": True})
    if items:
        figures.append(_figure("inventory_items", items, "kinds of food, grocery and household items managed in the stores", "भांडारात सांभाळल्या जाणाऱ्या अन्नधान्य, किराणा व घरगुती वस्तूंचे प्रकार"))

    # Transfers out of the stores, seen where each department records them.
    period = {"source": FROM_INVENTORY, "sentAt": _day_range(start, end)}
    to_srp = await db.client[SRP_DB]["rawmaterials"].count_documents(period)
    accepted = await db.client[SRP_DB]["rawmaterials"].count_documents({**period, "status": "APPROVED"})
    # Medical requests are in the Medical tool's database and (older ones) in this one: one per
    # gate reference, so a delivery seen in both is counted once; the latest status wins.
    medical: dict[str, str] = {}
    for database in (db, db.client[MEDICAL_DB]):
        async for r in database["medical_stock_requests"].find(period, {"_id": 0, "gateRef": 1, "status": 1}):
            medical[str(r.get("gateRef") or id(r))] = str(r.get("status", ""))
    to_medical = len(medical)
    accepted += sum(1 for status in medical.values() if status in ("ACCEPTED", "APPROVED"))
    if to_srp + to_medical:
        figures.append(_figure("inventory_transfers", to_srp + to_medical, "stock deliveries from the stores to departments", "भांडारातून विभागांना साठा पुरवठा"))
        if to_medical:
            figures.append(_figure("inventory_to_medical", to_medical, "deliveries to the medical unit", "वैद्यकीय विभागाला पुरवठा"))
        if to_srp:
            figures.append(_figure("inventory_to_srp", to_srp, "deliveries to the SRP workshop", "एसआरपी कार्यशाळेला पुरवठा"))
        figures.append(_figure("inventory_accepted", accepted, "deliveries accepted by the department", "विभागाने स्वीकारलेले पुरवठे"))

    notes.append(
        _note(
            "The Inventory tool's stock, donations and meal records are not in the shared database; "
            "only its deliveries to SRP and Medical are counted.",
            "इन्व्हेंटरीच्या साठा, देणगी व भोजनाच्या नोंदी सामायिक डेटाबेसमध्ये नाहीत; फक्त एसआरपी व वैद्यकीय विभागाला दिलेले पुरवठे मोजले आहेत.",
        )
    )
    return figures, notes


# --- All sources ---------------------------------------------------------------------------------

Source = Callable[[AsyncDatabase, date, date], Awaitable[tuple[list[Figure], list[Note]]]]

SOURCES: dict[str, tuple[str, str, Source]] = {
    "school": ("School", "शाळा", school_figures),
    "medical": ("Medical", "वैद्यकीय", medical_figures),
    "gate": ("Gate Register", "गेट रजिस्टर", gate_figures),
    "srp": ("SRP", "एसआरपी", srp_figures),
    "inventory": ("Inventory", "इन्व्हेंटरी", inventory_figures),
}


async def collect_figures(db: AsyncDatabase, start: date, end: date) -> list[dict[str, Any]]:
    """Figures from every tool for the period; a tool that fails is reported, not fatal."""
    results = []
    for source_id, (name, name_mr, compute) in SOURCES.items():
        try:
            figures, notes = await compute(db, start, end)
        except Exception as exc:  # noqa: BLE001 - one tool's data problem must not sink the report
            figures, notes = [], [_note(f"Could not read the figures: {type(exc).__name__}", "आकडे वाचता आले नाहीत.")]
        results.append({"id": source_id, "name": name, "nameMr": name_mr, "figures": figures, "notes": notes})
    return results
