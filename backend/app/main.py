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
    def list_expenses(group_id: str, q: str = Query(default="", max_length=100)):
        _require_group(group_id)
        return {"expenses": store.list_expenses(group_id, query=q)}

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

