<div align="center">

# EquiLedger — Group Expense & Smart Settlement Engine

**Zero-drift integer-minor-unit ledger splitting, greedy min-cash-flow debt compression, and India-ready UPI settlements.**

[![EquiLedger CI](https://github.com/Aditthan-07/EquiLedger-Expense-Engine/actions/workflows/ci.yml/badge.svg)](https://github.com/Aditthan-07/EquiLedger-Expense-Engine/actions/workflows/ci.yml)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Ledger-07405E?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)](LICENSE)

[Interactive Preview](#-live-product-walkthrough) · [Architecture](#-architecture--engineering-invariants) · [API & CLI](#-api--cli-reference) · [Quick Start](#-quick-start)

</div>

---

## 🎬 Live Product Walkthrough

<p align="center">
  <img src="./docs/demo-preview.gif" alt="EquiLedger Interactive Walkthrough" width="100%" style="border-radius: 10px; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);" />
</p>

<p align="center">
  <em>Full end-to-end flow: animated opening splash → blank-canvas custom group setup → real-time split previews &amp; inline editing → min-cash-flow UPI settlements → spend analytics &amp; audit trail → participant safety locks</em>
</p>

<div align="center">

> 🎥 **High-Definition MP4 Recording:** [`docs/demo-preview.mp4`](docs/demo-preview.mp4) (`1280×760`, H.264)

</div>

<details>
<summary><strong>📹 Walkthrough Chapters &amp; Native GitHub Video Embed Template</strong></summary>

| Timestamp | Scene | Verified Behavior |
| :---: | :--- | :--- |
| `00:00` | **App-Style Intro** | Animated `EquiLedger` splash transitions cleanly into the workspace |
| `00:02` | **Blank-Canvas Onboarding** | Zero pre-built demo trips; build custom groups, currencies, and UPI IDs from scratch |
| `00:07` | **Live Split Preview & Edit** | Real-time per-person share calculation before saving, plus inline `PUT` expense updates |
| `00:12` | **Balances & Debt Simplification** | Greedy min-cash-flow reduction with `UPI Pay` deep links and instant `Mark settled` |
| `00:16` | **Stats, Activity & Safety Guards** | Participant `Paid (%)` breakdown, audit trail, `In use` deletion lock, and 2-step delete |

*(Optional native GitHub video player: drag `docs/demo-preview.mp4` into any GitHub issue/PR editor and paste the generated `https://github.com/user-attachments/assets/...` URL right above this block to render an inline MP4 player.)*

</details>

---

## ✨ Core Product Capabilities

- **Mobile-Inspired Intro & Blank-Canvas Setup:** Opens with a CSS-animated `EquiLedger` splash screen into a clean **Create your first group** experience (`EQUILEDGER_SEED_DEMO=0` by default).
- **Exact Integer Minor-Unit Engine:** All amounts compute in signed integer minor units (`₹1.00 = 100 paisa`, `¥1 = 1 yen`) with finite-value guards and **Hamilton largest-remainder rounding** across `INR`, `USD`, `EUR`, `GBP`, and `JPY`.
- **Four Deterministic Split Modes + Duplication & Recurrence:** Supports **Evenly**, **By Shares**, **By Percentage**, and **By Exact Amount** with live previews, inline editing, optional `weekly`/`monthly` recurrence labels, and one-click expense duplication.
- **Min-Cash-Flow Simplification & India-Ready UPI QR:** Compresses pairwise debts into minimum transfers, generates NPCI `upi://pay` deep links **plus offline scannable SVG QR modals**, formats copy-ready WhatsApp summaries, and logs reimbursements.
- **Filtering, Auditability & JSON Backup Restore:** Six-tab workspace (`Expenses | Balances | Information | Stats | Activity | Settings`) with keyword, category, and payer filters, `CSV`/`JSON` export, transactional `/api/groups/import` restore, `In use` participant locks, and two-step deletion.

---

## 🏗️ Architecture & Engineering Invariants

```text
┌─────────────────────────────────────┐        ┌──────────────────────────────────────────┐
│  React 18 + TypeScript + Tailwind   │  REST  │         FastAPI + Pydantic v2            │
│  • SplashScreen & Blank Onboarding  │ ─────► │  • Strict minor-unit & weight schemas    │
│  • Live Split Preview & Inline Edit │ ◄───── │  • Transactional writes & audit log      │
│  • Balances, Stats, Activity, Setup │  JSON  │  • Serves built Vite SPA static bundle   │
└─────────────────────────────────────┘        └────────────────────┬─────────────────────┘
                                                                    │
                              ┌─────────────────────────────────────┴─────────────────────────────────────┐
                              ▼                                                                           ▼
               ┌───────────────────────────────┐                                         ┌────────────────────────────────┐
               │   Core Solvers (Python 3.11)  │                                         │    SQLite Store (PRAGMA FK)    │
               │ • money.py (Hamilton splits)  │                                         │ • groups & participants        │
               │ • settlement.py (Min-flow)    │                                         │ • expenses & expense_splits    │
               │ • analytics.py (KPI rollups)  │                                         │ • activity_logs (audit trail)  │
               └───────────────────────────────┘                                         └────────────────────────────────┘
```

### Ledger Correctness Guarantees
- **Exact Sum Preservation:** Every allocation guarantees $\sum \text{split}_i = \text{amount\_minor}$ down to the smallest currency unit — zero floating-point drift.
- **Zero-Sum Net Balances:** Across every group, $\sum_{p} \text{net\_minor}_p = 0$ holds before and after simplification or reimbursement recording.
- **Reimbursement Isolation:** Settlement transfers clear member balances cleanly while remaining excluded from `Total group spendings` and category analytics.
- **Referential Integrity:** Participants linked to existing expenses or splits carry an `In use` lock (`ON DELETE RESTRICT`) while group deletion cascades atomically.

---

## 🔌 API & CLI Reference

### REST API Endpoints (`17` Routes)

| Domain | Method & Endpoint | Purpose |
| :--- | :--- | :--- |
| **System** | `GET /api/health`, `GET /api/meta` | Health probe plus supported currencies, categories & split modes |
| **Groups** | `GET/POST /api/groups`, `POST /api/groups/import`, `GET/PUT/DELETE /api/groups/{group_id}` | Create, restore from JSON backup, update settings/participants, inspect locks, or delete groups |
| **Expenses** | `GET/POST /api/groups/{group_id}/expenses` | Filter by `?q=`, `?category=`, and `?paid_by_id=`; record expenses with validated split payloads |
| **Expense Edit** | `PUT/DELETE /api/groups/{group_id}/expenses/{expense_id}` | Update expense amounts/splits transactionally or remove entries |
| **Settlement** | `GET /api/groups/{group_id}/balances`, `POST /api/groups/{group_id}/settle` | Net balances, simplified transfers, UPI links, WhatsApp summary & settle |
| **Insights** | `GET /api/groups/{group_id}/stats`, `GET /api/groups/{group_id}/activity` | Participant/category spend metrics and chronological audit feed |
| **Exports** | `GET /api/groups/{group_id}/export/csv`, `.../export/json` | Download spreadsheet CSV or structured JSON group snapshots |

### Terminal CLI (`backend.cli`)

| Command | Description |
| :--- | :--- |
| `python -m backend.cli list-groups` | List stored groups, currency codes, member counts, and expense counts |
| `python -m backend.cli balances <group_id>` | Print net member balances and simplified debt-settlement plan |
| `python -m backend.cli stats <group_id>` | Output formatted JSON spending totals, participant ratios, and categories |
| `python -m backend.cli export-csv <group_id>` | Print group expenses as CSV rows cleanly from terminal |

---

## 📂 Project Structure

```text
EquiLedger/
├── backend/
│   ├── app/
│   │   ├── money.py          # Currency registry & integer minor-unit split engine
│   │   ├── settlement.py     # Net balances, min-cash-flow simplifier, UPI & WhatsApp
│   │   ├── analytics.py      # Participant, category & daily spend aggregations
│   │   ├── db.py             # SQLite repository, FK guards & audit logging
│   │   ├── schemas.py        # Pydantic v2 API validation models
│   │   └── main.py           # FastAPI routes & production SPA static mounting
│   ├── tests/                # Pytest unit, integration & CLI suite (10 specs)
│   └── cli.py                # Terminal ledger & settlement inspector
├── frontend/
│   └── src/
│       ├── components/       # Splash, Onboarding, Expenses, Balances, Stats, Settings
│       ├── utils/            # Minor-unit formatters & Vitest unit specs
│       ├── api.ts & types.ts # Typed REST client & contract definitions
│       └── App.tsx           # Root state orchestrator & theme switcher
├── docs/
│   ├── demo-preview.gif      # Auto-playing animated product walkthrough
│   └── demo-preview.mp4      # High-definition MP4 recording (1280x760)
├── .github/workflows/ci.yml  # Automated backend + frontend verification workflow
├── requirements.txt
└── LICENSE
```

---

## 🚀 Quick Start

1. **Clone & install backend dependencies:**
   ```bash
   git clone https://github.com/Aditthan-07/EquiLedger-Expense-Engine.git
   cd EquiLedger-Expense-Engine
   pip install -r requirements.txt
   ```

2. **Install & build the frontend bundle:**
   ```bash
   cd frontend
   npm install
   npm run build
   cd ..
   ```

3. **Launch the unified server (`http://127.0.0.1:8000`):**
   ```bash
   python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```

4. **Or run via Docker Compose (`http://127.0.0.1:8000`):**
   ```bash
   docker compose up --build
   ```

### Environment Configuration

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `EQUILEDGER_DB_PATH` | `backend/equiledger.db` | SQLite database file path override |
| `EQUILEDGER_SEED_DEMO` | `0` | Set to `1` to seed an initial `"Goa planning"` sample group when empty |

---

## 🧪 Verification & CI Matrix

| Layer | Command | Scope Covered |
| :--- | :--- | :--- |
| **Backend Syntax & Tests** | `python -m pytest backend/tests -v --tb=short` | `12` Pytest specs: minor-unit math, 4 split solvers, min-cash-flow debts, UPI links, JSON restore, recurrence, SQLite/API CRUD, CLI |
| **Frontend Tests** | `cd frontend && npm test` | `4` Vitest + Testing Library specs: currency formatter, splash intro, blank onboarding, live preview, 2-step delete |
| **Type Check & Bundle** | `cd frontend && npm run build` | Strict TypeScript (`tsc -b`) + Vite production bundle |
| **GitHub Actions CI** | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Runs both `backend-test` (`Python 3.11`) and `frontend-build-and-test` (`Node 22`) on every push and PR |

---

## 📄 License

Distributed under the [MIT License](LICENSE).

---

## 👤 Author

Crafted by **[Aditthan](https://github.com/Aditthan-07)**
