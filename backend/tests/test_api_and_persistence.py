"""API, persistence, CLI, and export integration tests for EquiLedger."""

from pathlib import Path
from fastapi.testclient import TestClient

from backend.app.main import create_app
from backend.cli import main as cli_main


def _client(tmp_path: Path, seed_demo: bool = False) -> TestClient:
    app = create_app(db_path=tmp_path / "test_ledger.db", seed_demo=seed_demo)
    return TestClient(app)


def test_full_group_expense_settlement_and_export_flow(tmp_path: Path):
    client = _client(tmp_path, seed_demo=False)

    assert client.get("/api/health").json()["groups"] == 0

    created = client.post(
        "/api/groups",
        json={
            "name": "Coorg Trip",
            "currency": "INR",
            "information": "Coffee estate stay",
            "participants": [
                {"name": "Aditthan", "upi_id": "aditthan@okicici"},
                {"name": "Karthik", "upi_id": ""},
                {"name": "Priya", "upi_id": "priya@okaxis"},
            ],
        },
    )
    assert created.status_code == 201
    grp = created.json()
    gid = grp["id"]
    by_name = {p["name"]: p["id"] for p in grp["participants"]}

    # Add an even ₹3000 expense paid by Aditthan
    exp_resp = client.post(
        f"/api/groups/{gid}/expenses",
        json={
            "title": "Homestay",
            "expense_date": "2026-12-14",
            "amount_minor": 300000,
            "category": "Accommodation",
            "paid_by_id": by_name["Aditthan"],
            "split_mode": "EVENLY",
            "splits": [
                {"participant_id": pid, "weight": 1}
                for pid in by_name.values()
            ],
        },
    )
    assert exp_resp.status_code == 201

    bal = client.get(f"/api/groups/{gid}/balances").json()
    assert bal["simplified_count"] == 2
    assert any(r["from_name"] == "Karthik" and r["amount_minor"] == 100000 for r in bal["reimbursements"])

    # Cannot delete a participant referenced by an existing expense
    bad_update = client.put(
        f"/api/groups/{gid}",
        json={
            "name": "Coorg Trip",
            "currency": "INR",
            "information": "",
            "participants": [{"id": by_name["Aditthan"], "name": "Aditthan", "upi_id": ""}],
        },
    )
    assert bad_update.status_code == 400

    # Settle Karthik's ₹1000 debt cleanly
    settle_resp = client.post(
        f"/api/groups/{gid}/settle",
        json={
            "from_id": by_name["Karthik"],
            "to_id": by_name["Aditthan"],
            "amount_minor": 100000,
            "expense_date": "2026-12-14",
        },
    )
    assert settle_resp.status_code == 201

    bal_after = client.get(f"/api/groups/{gid}/balances").json()
    assert bal_after["simplified_count"] == 1
    assert bal_after["reimbursements"][0]["from_name"] == "Priya"

    stats = client.get(f"/api/groups/{gid}/stats").json()
    assert stats["total_spend_minor"] == 300000
    assert stats["total_reimbursements_minor"] == 100000

    csv_resp = client.get(f"/api/groups/{gid}/export/csv")
    assert csv_resp.status_code == 200
    assert "Homestay" in csv_resp.text

    activity = client.get(f"/api/groups/{gid}/activity").json()["activity"]
    assert len(activity) >= 3


def test_seeded_demo_group_and_cli(tmp_path: Path, capsys):
    db_file = tmp_path / "cli_demo.db"
    client = TestClient(create_app(db_path=db_file, seed_demo=True))
    groups = client.get("/api/groups").json()["groups"]
    assert len(groups) == 1
    gid = groups[0]["id"]
    assert groups[0]["name"] == "Goa planning"

    assert cli_main(["--db", str(db_file), "list-groups"]) == 0
    assert gid in capsys.readouterr().out

    assert cli_main(["--db", str(db_file), "balances", gid]) == 0
    assert "Goa planning" in capsys.readouterr().out

    assert cli_main(["--db", str(db_file), "stats", gid]) == 0
    assert "total_spend_minor" in capsys.readouterr().out

    assert cli_main(["--db", str(db_file), "export-csv", gid]) == 0
    assert "Calangute Beach Villa" in capsys.readouterr().out


def test_clean_default_startup_and_edit_expense(tmp_path: Path):
    client = TestClient(create_app(db_path=tmp_path / "fresh_start.db"))
    assert client.get("/api/groups").json()["groups"] == []

    grp = client.post(
        "/api/groups",
        json={
            "name": "Custom Trip",
            "currency": "INR",
            "information": "",
            "participants": [{"name": "Alice", "upi_id": ""}, {"name": "Bob", "upi_id": ""}],
        },
    ).json()
    gid = grp["id"]
    alice_id, bob_id = grp["participants"][0]["id"], grp["participants"][1]["id"]

    created_exp = client.post(
        f"/api/groups/{gid}/expenses",
        json={
            "title": "Ferry Ticket",
            "expense_date": "2026-12-14",
            "amount_minor": 100000,
            "category": "Transport",
            "paid_by_id": alice_id,
            "split_mode": "EVENLY",
            "splits": [{"participant_id": alice_id, "weight": 1}, {"participant_id": bob_id, "weight": 1}],
        },
    ).json()
    eid = created_exp["id"]

    updated = client.put(
        f"/api/groups/{gid}/expenses/{eid}",
        json={
            "title": "Ferry Ticket Updated",
            "expense_date": "2026-12-14",
            "amount_minor": 150000,
            "category": "Transport",
            "paid_by_id": alice_id,
            "split_mode": "BY_PERCENTAGE",
            "splits": [{"participant_id": alice_id, "weight": 60}, {"participant_id": bob_id, "weight": 40}],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "Ferry Ticket Updated"
    assert updated.json()["splits"][1]["amount_minor"] == 60000

    grp_after = client.get(f"/api/groups/{gid}").json()
    assert set(grp_after["referenced_participant_ids"]) == {alice_id, bob_id}
    assert len(client.get(f"/api/groups/{gid}/expenses?category=Transport&paid_by_id={alice_id}").json()["expenses"]) == 1
    assert client.get(f"/api/groups/{gid}/expenses?category=Food%20%26%20Drinks").json()["expenses"] == []
    assert client.get(f"/api/groups/{gid}/expenses?paid_by_id={bob_id}").json()["expenses"] == []


def test_json_snapshot_export_delete_and_restore_roundtrip(tmp_path: Path):
    client = TestClient(create_app(db_path=tmp_path / "backup_restore.db"))
    grp = client.post(
        "/api/groups",
        json={
            "name": "Munnar Backup Test",
            "currency": "INR",
            "information": "Tea estate stay",
            "participants": [{"name": "Asha", "upi_id": "asha@okicici"}, {"name": "Vikram", "upi_id": ""}],
        },
    ).json()
    gid = grp["id"]
    p1, p2 = grp["participants"][0]["id"], grp["participants"][1]["id"]

    exp = client.post(
        f"/api/groups/{gid}/expenses",
        json={
            "title": "Jeep Safari",
            "expense_date": "2026-12-15",
            "amount_minor": 240000,
            "category": "Activities",
            "paid_by_id": p1,
            "split_mode": "EVENLY",
            "splits": [{"participant_id": p1, "weight": 1}, {"participant_id": p2, "weight": 1}],
        },
    )
    assert exp.status_code == 201

    snapshot = client.get(f"/api/groups/{gid}/export/json").json()
    assert client.delete(f"/api/groups/{gid}").status_code == 200
    assert client.get("/api/groups").json()["groups"] == []

    restored = client.post("/api/groups/import", json=snapshot)
    assert restored.status_code == 201
    new_gid = restored.json()["id"]
    assert new_gid != gid
    assert restored.json()["name"] == "Munnar Backup Test"
    bal = client.get(f"/api/groups/{new_gid}/balances").json()
    assert bal["simplified_count"] == 1
    assert bal["reimbursements"][0]["amount_minor"] == 120000
    act = client.get(f"/api/groups/{new_gid}/activity").json()["activity"]
    assert act[0]["action"] == "GROUP_IMPORTED"


def test_recurring_expense_persistence_and_migration(tmp_path: Path):
    client = TestClient(create_app(db_path=tmp_path / "recurring.db"))
    grp = client.post(
        "/api/groups",
        json={
            "name": "Flat 402",
            "currency": "INR",
            "information": "",
            "participants": [{"name": "Sam", "upi_id": ""}, {"name": "Dev", "upi_id": ""}],
        },
    ).json()
    gid = grp["id"]
    p1, p2 = grp["participants"][0]["id"], grp["participants"][1]["id"]

    res = client.post(
        f"/api/groups/{gid}/expenses",
        json={
            "title": "Fiber WiFi",
            "expense_date": "2026-12-15",
            "amount_minor": 120000,
            "category": "General",
            "paid_by_id": p1,
            "split_mode": "EVENLY",
            "recurrence": "monthly",
            "splits": [{"participant_id": p1, "weight": 1}, {"participant_id": p2, "weight": 1}],
        },
    )
    assert res.status_code == 201
    assert res.json()["recurrence"] == "monthly"
