# Palawi — CSR & Donor Management Platform

CSR partner discovery, donor relationship management, audited registers
(scanned project and Sanjeevani registers) and WhatsApp outreach for Palawi.

The **gate register** is a separate tool in [../gate-register](../gate-register). It uses the
same `.env` (this folder's) and the same MongoDB database. The sidebar's *Gate Register* item
opens it in a new tab (set `VITE_GATE_REGISTER_URL` to its address in production).

| Part | Stack | Folder |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4 | [frontend/](frontend/) |
| Backend | Python 3.11+, FastAPI, MongoDB (PyMongo async) | [backend/](backend/) |

```text
frontend/
  src/
    pages/       one file per screen the sidebar switches between
    components/  Navbar, Sidebar and panels embedded in pages
    services/    api.ts: every call to the FastAPI backend
    context/     language (English / Marathi) provider
    types/       shared TypeScript types
    data/        organisation profile used by proposals and receipts
backend/
  main.py        FastAPI app: CORS, MongoDB lifespan, routers
  app/api/       route handlers, mounted at /api/v1
  app/core/      settings from environment / the root .env
  app/db/        MongoDB client, collection names, seed data
  app/models/    Pydantic request schemas
  app/services/  business logic and queries
```

## Prerequisites

- Node.js 20+
- Python 3.11+
- MongoDB 7+ running locally, or a MongoDB Atlas connection string

## Setup

```bash
# Shared settings (one .env at the repo root, used by backend and frontend)
copy .env.example .env          # macOS/Linux: cp .env.example .env  — then set MONGODB_URI

# Backend
cd backend
python -m venv .venv            # Windows: py -3.11 -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

## Run locally

Use two terminals.

```bash
# Terminal 1: API on http://localhost:8000 (docs at /docs)
cd backend
.venv\Scripts\activate
uvicorn main:app --reload

# Terminal 2: UI on http://localhost:5173
cd frontend
npm run dev
```

The Vite dev server forwards `/api/*` to `http://localhost:8000`, so the
browser never makes a cross-origin call in development.

On first start the backend fills any empty collection with the sample data
in `backend/app/db/seed_data/`. Set `SEED_ON_STARTUP=false` to turn this off.

## Configuration

Both apps read one `.env` in this folder (see [.env.example](.env.example)). The Gate Register
tool reads the same file.

Backend:

| Variable | Default | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `mongodb://localhost:27017` | MongoDB connection string |
| `MONGODB_DB_NAME` | `palawi_csr` | Database name |
| `SEED_ON_STARTUP` | `true` | Seed empty collections at startup |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated origins allowed to call the API |
| `SUPER_ADMIN_EMAIL` | `superadmin@palawi.org` | Super Admin sign-in email |
| `SUPER_ADMIN_PASSWORD` | empty (sign-in off) | Super Admin password, checked by the server |
| `AUTH_SECRET` | derived from the password | Signs Super Admin session tokens |
| `SESSION_HOURS` | `12` | How long a Super Admin session lasts |

Frontend (only `VITE_*` variables are exposed to the browser):

| Variable | Purpose |
| --- | --- |
| `VITE_DEV_API_PROXY` | Where `npm run dev` forwards `/api` (default `http://localhost:8000`) |
| `VITE_API_BASE_URL` | Production only: the API origin, when it is not the frontend's own domain |
| `VITE_GATE_REGISTER_URL` | Address of the Gate Register tool for the sidebar link (default `http://localhost:5174` in development) |

## Production build

```bash
cd frontend && npm run build        # static files in frontend/dist
cd backend && uvicorn main:app --host 0.0.0.0 --port 8000
```

If the frontend and API are on different domains, build with
`VITE_API_BASE_URL=https://your-api.example.org` and add the frontend's origin
to `CORS_ORIGINS`.

## Deploy to Vercel (one project)

The repo deploys as a single Vercel project: the Vite build is served as static
files and the FastAPI app runs as a Python serverless function on the same domain.

| File | Role |
| --- | --- |
| [vercel.json](vercel.json) | Builds `frontend/` (static) and `backend/main.py` (Python function); sends `/api/*` and `/health` to the function, files to the build, everything else to `index.html` |
| [backend/requirements.txt](backend/requirements.txt) | The API's Python dependencies, used locally and installed by Vercel for the function |
| [.vercelignore](.vercelignore) | Keeps `.env`, `.venv`, `node_modules` and `backend/storage` out of CLI uploads |

1. Import the repo in Vercel and keep the **Root Directory** as the repo root
   (`vercel.json` defines both builds, so the dashboard's build settings are ignored).
2. Under *Settings → Environment Variables*, paste the contents of your root
   `.env` (Vercel accepts a pasted `.env`): at least `MONGODB_URI` and
   `MONGODB_DB_NAME`. Leave `VITE_API_BASE_URL` empty.
3. In MongoDB Atlas, allow connections from Vercel under *Network Access*
   (Vercel has no fixed IPs on most plans, so this usually means `0.0.0.0/0`).
4. Deploy. Once the database is seeded, set `SEED_ON_STARTUP=false`.

The scanned register PDFs in `backend/storage/registers/` are not in git, so a
Vercel deployment lists them as unavailable; their typed-in entries still show.

## Document library

Legal certificates, past proposals / letters / requirement lists, and the head office
registers are stored in MongoDB: metadata in the `documents` collection, files in the
`document_files` GridFS bucket. Admins see the certificates and proposals under
*Proposal Creator → Document Library*; the head office registers are listed and served
only to a signed-in **Super Admin** (sidebar: *Head Office Registers*).

Add or update documents with the import script. It reads the Google Drive zip downloads
(or folders), skips files whose content is already imported, and classifies each file:

```bash
cd backend
python -m scripts.import_documents --legal "<legal certificates zip>"     --proposals "<CSR proposals zip>" "<general proposals zip>"     --head-office "<head office registers zip>"          # dry run: prints what it would do
python -m scripts.import_documents ... --apply           # uploads
```

Downloads are served in byte ranges of at most 4 MB (Vercel's function response limit is
4.5 MB); the frontend fetches large files in parts and joins them.

## Known gaps

- **Admin auth is a placeholder.** Only the Super Admin has a real password
  (head office registers). `/api/v1/auth/login` accepts any email and returns
  a demo admin; no endpoint checks who is calling. Add real authentication
  before exposing the API publicly.
- **WhatsApp sending is simulated.** Messages are stored in MongoDB, not sent
  through the Meta Cloud API. The `WHATSAPP_*` settings are not read yet.
- **Gemini is not wired up.** `GEMINI_API_KEY` has a settings slot but no caller.
- Several dashboard figures (funds raised, pipeline by stage, monthly
  fundraising) are fixed values in `app/services/dashboard.py`.
