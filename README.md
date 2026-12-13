# EquiLedger — Group Expense & Smart Settlement Engine

[![CI](https://github.com/Aditthan-07/EquiLedger-Expense-Engine/actions/workflows/ci.yml/badge.svg)](https://github.com/Aditthan-07/EquiLedger-Expense-Engine/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React_18-TypeScript-3178C6?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

An integer-minor-unit group expense splitting and minimum-cash-flow settlement platform built with **FastAPI + SQLite** and **React + TypeScript + Tailwind** — featuring an app-style animated splash intro, clean blank-canvas trip setup, live split previews, and India-ready UPI settlement links.

---

## Preview

<p align="center">
  <img src="./desktop-preview.png" alt="EquiLedger Desktop Preview" width="100%" style="border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.5);" />
</p>
<p align="center"><em>Matte dark-zinc EquiLedger workspace with emerald accents, clean blank-canvas onboarding, and deterministic multi-currency ledger tools</em></p>

---

## Core Highlights

- **App-Style Intro & Blank-Canvas Onboarding:** Opens with an animated `EquiLedger` splash screen transitioning into a clean **Create your first group** setup with zero pre-seeded demo trips (`EQUILEDGER_SEED_DEMO=1` optional).
- **Exact Integer Minor-Unit Arithmetic:** Stores and allocates every split in signed integer minor units (`₹1.00 = 100 paisa`, `¥1 = 1 yen`) using Hamilton largest-remainder rounding so shares always sum to the bill total.
- **Four Split Modes, Live Preview & Inline Editing:** Split **Evenly**, **By Shares**, **By Percentage**, or **By Exact Amount** with real-time per-person previews and full expense editing (`PUT`).
- **Greedy Min-Cash-Flow Debt Simplification:** Compresses pairwise debtor/creditor graphs into minimum transfers with NPCI `upi://pay` deep links, WhatsApp summaries, and CSV/JSON exports.
- **Insights, Audit Trail & Safe Guards:** Six-tab workspace (`Expenses | Balances | Information | Stats | Activity | Settings`) with `In use` participant protection and two-step group delete confirmation.
- **Zero-Config Persistence, CLI & CI:** SQLite persistence layer, terminal CLI (`python -m backend.cli`), Pytest + Vitest test suites, and automated GitHub Actions verification.

---

## Architecture

```text
EquiLedger/
├── backend/
│   ├── app/
│   │   ├── money.py        # Currency registry & integer minor-unit split engine
│   │   ├── settlement.py   # Net balances, min-cash-flow simplifier, UPI & WhatsApp
│   │   ├── analytics.py    # Spend by participant, category & timeline stats
│   │   ├── db.py           # SQLite schema, transactions & activity audit log
│   │   ├── schemas.py      # Pydantic v2 API contracts
│   │   └── main.py         # FastAPI endpoints & built SPA static serving
│   ├── tests/              # Pytest unit, integration & CLI suite
│   └── cli.py              # Terminal ledger & settlement inspector
├── frontend/
│   └── src/                # React + TypeScript + Tailwind dark/light workspace
├── .github/workflows/ci.yml
├── desktop-preview.png
├── requirements.txt
└── LICENSE
```

---

## Quick Start

1. **Clone the repository:**
   ```bash
   git clone https://github.com/Aditthan-07/EquiLedger-Expense-Engine.git
   cd EquiLedger-Expense-Engine
   ```
2. **Install backend dependencies & run tests:**
   ```bash
   pip install -r requirements.txt
   python -m pytest backend/tests -v --tb=short
   ```
3. **Install, test & build the frontend:**
   ```bash
   cd frontend
   npm install
   npm test
   npm run build
   cd ..
   ```
4. **Launch the unified app (`http://127.0.0.1:8000`):**
   ```bash
   python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
   ```
5. **CLI inspection commands:**
   ```bash
   python -m backend.cli list-groups
   python -m backend.cli balances <group_id>
   python -m backend.cli stats <group_id>
   ```

---

## License

Distributed under the [MIT License](LICENSE).

---

## Author

Crafted by **[Aditthan](https://github.com/Aditthan-07)**
