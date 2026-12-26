"""MongoDB collection names, in one place.

The database is shared with the Gate Register tool (../gate-register), which owns the
gate_register, gate_photos and employees collections.
"""

CSR_PARTNERS = "csr_partners"
DONORS = "donors"
PIPELINE = "pipeline"
INTERACTIONS = "interactions"
CONTRIBUTIONS = "contributions"
INVENTORY = "inventory"
TASKS = "tasks"
WHATSAPP_MESSAGES = "whatsapp_messages"
WHATSAPP_TEMPLATES = "whatsapp_templates"
DONATION_RECEIPTS = "donation_receipts"
# Imported from CharityERP exports (see app/services/donations.py); not seeded.
DONATIONS = "donations"
DONATION_DONORS = "donation_donors"
IMPACT_REPORTS = "impact_reports"
# Sequence counters ({_id: <name>, seq: <int>}); not in ALL because it has no id/sort_key.
COUNTERS = "counters"
# Document library metadata (legal certificates, proposals, head office registers); the files
# themselves are in the GridFS bucket below. Filled by scripts/import_documents.py, not seeded.
DOCUMENTS = "documents"
DOCUMENT_FILES_BUCKET = "document_files"
# Typed-in (transcribed) entries of scanned registers: {documentId, note, tables}. Served with
# the same access rules as the document itself.
DOCUMENT_ENTRIES = "document_entries"
# Notifications shown in this tool's top bar, written by the Gate Register tool (a payment
# received at the gate): {id, type, title, message, amount, visitorName, registrationId, date,
# isRead, createdAt}. Not `notifications`, which belongs to another tool.
CSR_NOTIFICATIONS = "csr_notifications"
# PHP Office sign-in accounts: {id, name, email, role: Admin|Employee, passwordHash, active, ...}.
# Not `users`, which belongs to the Medical tool. Not seeded; the first admin is made with
# scripts/create_user.py.
APP_USERS = "php_office_users"

ALL = (
    CSR_PARTNERS,
    DONORS,
    PIPELINE,
    INTERACTIONS,
    CONTRIBUTIONS,
    INVENTORY,
    TASKS,
    WHATSAPP_MESSAGES,
    WHATSAPP_TEMPLATES,
    DONATION_RECEIPTS,
    IMPACT_REPORTS,
)
