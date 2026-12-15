# ReadyFirst – Intelligent Hospital Readiness & Emergency Routing (Mumbai)

Decision support for ambulance dispatchers: pick the hospital with the lowest **expected time to treatment**, not just the nearest.

> **All hospital capacity, acceptance probability, traffic factor and monsoon zones are SIMULATED.** The UI labels them as such.
> A human dispatcher must approve every dispatch. The tool is advisory, never blocks or delays dispatch, and never replaces clinical judgment.

## Structure
```
readyfirst/
├── backend/            FastAPI + SQLite
│   ├── main.py         REST API, validation, audit events
│   ├── scoring.py      eligibility, OSRM routing, monsoon zones, acceptance model, ETT ranking
│   ├── db.py, seed.py  schema + simulated Mumbai hospital data
│   └── .env.example
└── frontend/           React + Vite + Tailwind + Leaflet/OpenStreetMap
    └── src/ App.jsx (6 pages), MapView.jsx, api.js
```

## Setup
**Backend** (Python 3.10+)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000                   # API docs: http://localhost:8000/docs
```
**Frontend** (Node 18+)
```bash
cd frontend
npm install
npm run dev                                             # http://localhost:5173 (proxies /api to :8000)
```
The SQLite DB and sample hospitals are created automatically on first start. Reset from Analytics → "Reset demo data".

## Demo: trauma in Kurla during heavy rain
Dashboard → **Run Kurla monsoon trauma demo**. Needs: trauma + ICU, rain: heavy.
- Bhabha Hospital (nearest overall) is **ineligible**: no trauma/ICU.
- Rajawadi is the nearest *eligible* hospital but has no free ICU bed, no trauma specialist confirmed and 90% load, so its rejection risk is high.
- The ranking shows the true best choice with a plain-language explanation. Then: send a pre-alert → Simulate/record decline → the next eligible hospital is recommended → approve dispatch.
- Try Hospital network: toggle ICU beds or specialists and watch the ranking change.

## Scoring
- **Eligibility**: hospital must have every required capability (else listed as ineligible with reason).
- **ETA**: OSRM route time × simulated time-of-day traffic × rain slowdown × monsoon-zone penalty for zones the route crosses. Best of up to 3 OSRM alternatives is recommended. If OSRM is unreachable, a labelled straight-line estimate is used.
- **P(accept)**: 0.95 reduced for missing specialist (×0.35), no ICU (×0.4), no trauma bay (×0.5), load; stale data (>90 min) regresses toward 50%. Data confidence = `max(0.3, 1 − age/90)`.
- **ETT = ETA + P(rejection) × REDIRECT_DELAY_MIN**; hospitals ranked by ETT ascending.
- **Rerouting**: declined hospitals drop out and the ranking recomputes; the UI shows the reroute banner. Readiness edits trigger re-ranking on the next refresh (20 s).

## API (see /docs)
`GET /api/hospitals` · `PATCH /api/hospitals/{id}/readiness` · `POST/GET /api/cases` · `GET /api/cases/{id}/ranking` · `POST /api/cases/{id}/alerts` · `POST /api/alerts/{id}/respond|simulate` · `POST /api/cases/{id}/approve` (requires named dispatcher + explicit confirmation) · `GET /api/analytics` · `POST /api/demo/kurla`, `/api/demo/reset`

## Privacy & safety
Temporary case IDs (`RF-XXXXXX`); no patient name fields; notes are length-limited with a no-identifiers warning. Pre-alerts are simulated and nothing is transmitted. Dispatch is never gated on hospital replies.

## Limits / next steps
Not for real clinical use without validated hospital integrations (HL7/FHIR bed feeds), authentication/roles, audit retention, and PostgreSQL (swap `db.py`). Monsoon zones are illustrative, not official BMC data.
