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
- **Exact Integer Minor-Unit Engine:** All amounts compute in signed integer minor units (`₹1.00 = 100 paisa`, `¥1 = 1 yen`) using **Hamilton largest-remainder rounding** across `INR`, `USD`, `EUR`, `GBP`, and `JPY`.
- **Four Deterministic Split Modes:** Supports **Evenly**, **By Shares**, **By Percentage**, and **By Exact Amount**, paired with client-side live split previews and full inline editing.
- **Min-Cash-Flow Simplification & India-Ready Settle:** Compresses cyclic/pairwise debts into minimum transfers, generates NPCI `upi://pay` deep links, formats copy-ready WhatsApp summaries, and logs explicit reimbursements.
- **Full Auditability & Exportability:** Six-tab workspace (`Expenses | Balances | Information | Stats | Activity | Settings`), keyword search, immutable activity logging, `CSV` / `JSON` exports, `In use` participant deletion guards, and two-step group deletion.
