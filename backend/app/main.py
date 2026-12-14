"""FastAPI application exposing EquiLedger's group expense and settlement REST API."""

import csv
import io
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles

from backend.app.analytics import compute_group_stats
from backend.app.db import DEFAULT_DB_PATH, EquiLedgerStore
from backend.app.money import CURRENCIES, SplitMode, format_minor_units
from backend.app.schemas import (
    EXPENSE_CATEGORIES,
    ExpenseCreate,
    ExpenseUpdate,
    GroupCreate,
    GroupImportRequest,
    GroupUpdate,
    SettleTransferRequest,
)
from backend.app.settlement import (
    build_upi_deep_link,
    build_whatsapp_summary,
    compute_net_balances,
    compute_pairwise_transfer_count,
    simplify_debts,
)


def create_app(
    db_path: Path | str | None = None,
    seed_demo: Optional[bool] = None,
) -> FastAPI:
    """Create and configure a FastAPI EquiLedger instance."""
    resolved_db = Path(db_path) if db_path else Path(os.getenv("EQUILEDGER_DB_PATH", str(DEFAULT_DB_PATH)))
    store = EquiLedgerStore(resolved_db)

    should_seed = seed_demo if seed_demo is not None else os.getenv("EQUILEDGER_SEED_DEMO", "0") == "1"
    if should_seed:
        store.seed_demo_group()

    app = FastAPI(
        title="EquiLedger Expense Engine API",
        version="1.0.0",
        description="Integer-minor-unit group expense splitting and minimum-cash-flow settlement API.",
    )
    app.state.store = store

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _require_group(group_id: str) -> dict:
        grp = store.get_group(group_id)
        if not grp:
            raise HTTPException(status_code=404, detail=f"Group '{group_id}' not found")
        return grp

    @app.get("/api/health")
    def health():
        return {"status": "ok", "service": "equiledger", "groups": len(store.list_groups())}

    @app.get("/api/meta")
    def metadata():
        return {
            "currencies": [
                {"code": c.code, "name": c.name, "symbol": c.symbol, "minor_units": c.minor_units}
                for c in CURRENCIES.values()
            ],
            "categories": list(EXPENSE_CATEGORIES),
            "split_modes": [m.value for m in SplitMode],
        }

    @app.get("/api/groups")
    def list_groups():
        return {"groups": store.list_groups()}

    @app.post("/api/groups", status_code=201)
    def create_group(payload: GroupCreate):
        try:
            grp = store.create_group(
                name=payload.name,
                currency=payload.currency,
                information=payload.information,
                participants=[p.model_dump() for p in payload.participants],
            )
            return grp
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/groups/import", status_code=201)
    def import_group(payload: GroupImportRequest):
        try:
            return store.import_group_snapshot(
                group_meta=payload.group.model_dump(),
                expenses=[e.model_dump() for e in payload.expenses],
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/groups/{group_id}")
    def get_group(group_id: str):
        return _require_group(group_id)

    @app.put("/api/groups/{group_id}")
    def update_group(group_id: str, payload: GroupUpdate):
        try:
            updated = store.update_group(
                group_id=group_id,
                name=payload.name,
                currency=payload.currency,
                information=payload.information,
                participants=[p.model_dump() for p in payload.participants],
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

        if not updated:
            raise HTTPException(status_code=404, detail=f"Group '{group_id}' not found")
        return updated

    @app.delete("/api/groups/{group_id}")
    def delete_group(group_id: str):
        if not store.delete_group(group_id):
            raise HTTPException(status_code=404, detail=f"Group '{group_id}' not found")
        return {"deleted": True, "id": group_id}

    @app.get("/api/groups/{group_id}/expenses")
    def list_expenses(
        group_id: str,
        q: str = Query(default="", max_length=100),
        category: str = Query(default="", max_length=40),
        paid_by_id: str = Query(default="", max_length=40),
    ):
        _require_group(group_id)
        return {
            "expenses": store.list_expenses(
                group_id,
                query=q,
                category=category,
                paid_by_id=paid_by_id,
            )
        }

    @app.post("/api/groups/{group_id}/expenses", status_code=201)
    def add_expense(group_id: str, payload: ExpenseCreate):
        try:
            return store.add_expense(
                group_id=group_id,
                title=payload.title,
                expense_date=payload.expense_date,
                amount_minor=payload.amount_minor,
                category=payload.category,
                paid_by_id=payload.paid_by_id,
                split_mode=payload.split_mode,
                splits=[s.model_dump() for s in payload.splits],
                is_reimbursement=payload.is_reimbursement,
                notes=payload.notes,
                recurrence=payload.recurrence,
            )
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.put("/api/groups/{group_id}/expenses/{expense_id}")
    def update_expense(group_id: str, expense_id: str, payload: ExpenseUpdate):
        try:
            return store.update_expense(
                group_id=group_id,
                expense_id=expense_id,
                title=payload.title,
                expense_date=payload.expense_date,
                amount_minor=payload.amount_minor,
                category=payload.category,
                paid_by_id=payload.paid_by_id,
                split_mode=payload.split_mode,
                splits=[s.model_dump() for s in payload.splits],
                is_reimbursement=payload.is_reimbursement,
                notes=payload.notes,
                recurrence=payload.recurrence,
            )
        except LookupError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.delete("/api/groups/{group_id}/expenses/{expense_id}")
    def delete_expense(group_id: str, expense_id: str):
        _require_group(group_id)
        if not store.delete_expense(group_id, expense_id):
            raise HTTPException(status_code=404, detail=f"Expense '{expense_id}' not found")
        return {"deleted": True, "id": expense_id}

    @app.get("/api/groups/{group_id}/balances")
    def get_balances(group_id: str):
        grp = _require_group(group_id)
        expenses = store.list_expenses(group_id)
        participants = grp["participants"]
        by_id = {p["id"]: p for p in participants}
        net = compute_net_balances(list(by_id.keys()), expenses)
        transfers = simplify_debts(net)
        pairwise_count = compute_pairwise_transfer_count(expenses)
        total_spend_minor = sum(int(e["amount_minor"]) for e in expenses if not e["is_reimbursement"])

        balance_rows = [
            {
                "participant_id": p["id"],
                "name": p["name"],
                "upi_id": p["upi_id"],
                "net_minor": net[p["id"]],
                "formatted": format_minor_units(net[p["id"]], grp["currency"]),
            }
            for p in participants
        ]
        transfer_rows = [
            {
                "from_id": t.from_id,
                "from_name": by_id[t.from_id]["name"],
                "to_id": t.to_id,
                "to_name": by_id[t.to_id]["name"],
                "to_upi_id": by_id[t.to_id]["upi_id"],
                "amount_minor": t.amount_minor,
                "formatted": format_minor_units(t.amount_minor, grp["currency"]),
                "upi_link": build_upi_deep_link(
                    by_id[t.to_id]["upi_id"],
                    by_id[t.to_id]["name"],
                    t.amount_minor,
                    grp["currency"],
                    note=f"{grp['name']} settlement",
                ),
            }
            for t in transfers
        ]
        whatsapp_text = build_whatsapp_summary(
            group_name=grp["name"],
            currency_code=grp["currency"],
            participants_by_id={pid: p["name"] for pid, p in by_id.items()},
            transfers=transfers,
            total_spend_minor=total_spend_minor,
        )

        return {
            "currency": grp["currency"],
            "balances": balance_rows,
            "reimbursements": transfer_rows,
            "raw_pairwise_count": pairwise_count,
            "simplified_count": len(transfer_rows),
            "transfers_saved": max(0, pairwise_count - len(transfer_rows)),
            "whatsapp_summary": whatsapp_text,
        }

    @app.post("/api/groups/{group_id}/settle", status_code=201)
    def settle_transfer(group_id: str, payload: SettleTransferRequest):
        grp = _require_group(group_id)
        by_id = {p["id"]: p["name"] for p in grp["participants"]}
        if payload.from_id not in by_id or payload.to_id not in by_id:
            raise HTTPException(status_code=400, detail="Both participants must belong to this group")
        if payload.from_id == payload.to_id:
            raise HTTPException(status_code=400, detail="Payer and recipient must be different participants")

        today = payload.expense_date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
        title = f"Settlement: {by_id[payload.from_id]} → {by_id[payload.to_id]}"
        return store.add_expense(
            group_id=group_id,
            title=title,
            expense_date=today,
            amount_minor=payload.amount_minor,
            category="Reimbursement",
            paid_by_id=payload.from_id,
            split_mode=SplitMode.BY_AMOUNT,
            splits=[{"participant_id": payload.to_id, "weight": float(payload.amount_minor)}],
            is_reimbursement=True,
            notes=payload.notes,
        )

    @app.get("/api/groups/{group_id}/stats")
    def get_stats(group_id: str):
        grp = _require_group(group_id)
        expenses = store.list_expenses(group_id)
        return {
            "currency": grp["currency"],
            **compute_group_stats(grp["participants"], expenses),
        }

    @app.get("/api/groups/{group_id}/activity")
    def get_activity(group_id: str):
        _require_group(group_id)
        return {"activity": store.list_activity(group_id)}

    @app.get("/api/groups/{group_id}/export/csv")
    def export_csv(group_id: str):
        grp = _require_group(group_id)
        expenses = store.list_expenses(group_id)
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["Date", "Title", "Category", "Paid By", "Amount", "Currency", "Split Mode", "Reimbursement", "Notes"])
        for exp in expenses:
            writer.writerow(
                [
                    exp["expense_date"],
                    exp["title"],
                    exp["category"],
                    exp["paid_by_name"],
                    format_minor_units(exp["amount_minor"], grp["currency"]),
                    grp["currency"],
                    exp["split_mode"],
                    "Yes" if exp["is_reimbursement"] else "No",
                    exp["notes"],
                ]
            )
        return PlainTextResponse(
            content=buf.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="equiledger-{group_id}.csv"'},
        )

    @app.get("/api/groups/{group_id}/export/json")
    def export_json(group_id: str):
        grp = _require_group(group_id)
        expenses = store.list_expenses(group_id)
        return JSONResponse({"group": grp, "expenses": expenses})

    dist_dir = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
    if dist_dir.exists():
        app.mount("/", StaticFiles(directory=str(dist_dir), html=True), name="static")

    return app


app = create_app()
