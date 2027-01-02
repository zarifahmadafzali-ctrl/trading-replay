"""Regression tests for the 2027-01 audit fixes (no live network)."""
from __future__ import annotations

import asyncio
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi.testclient import TestClient

import app.data as data
from app.aggregation import aggregate
from app.journal import compute_stats
from app.main import app
from app.providers import dukascopy as dk


@pytest.fixture(autouse=True)
def tmp_data_dir(tmp_path):
    old = data.DATA_DIR
    data.DATA_DIR = Path(tmp_path)
    data.DATA_DIR.mkdir(parents=True, exist_ok=True)
    yield
    data.DATA_DIR = old


def test_point_divisors():
    assert dk.point_divisor("EURUSD") == 100000.0
    assert dk.point_divisor("USDJPY") == 1000.0
    assert dk.point_divisor("GBPJPY") == 1000.0
    assert dk.point_divisor("XAUUSD") == 1000.0
    assert dk.point_divisor("BTCUSD") == 10.0
    assert dk.point_divisor("ETHUSD") == 10.0
    assert dk.point_divisor("USA30IDXUSD") == 1000.0


def test_partial_day_is_failed_not_success(monkeypatch):
    async def fake_ticks(symbol, day, hour, client):
        if hour == 0:
            return {"hour": hour, "ticks": [{"time": 0, "bid": 1, "ask": 1, "volume": 0}],
                    "status": 200, "classification": "SUCCESS", "error": "", "attempts": 1}
        return {"hour": hour, "ticks": [], "status": 429,
                "classification": "FAILED", "error": "429", "attempts": 5}

    monkeypatch.setattr(dk, "ticks", fake_ticks)
    monkeypatch.setattr(dk, "_INTER_REQUEST_DELAY", 0)
    res = asyncio.run(dk.download_day_hours("EURUSD", date(2026, 6, 15), client=None))
    assert res["classification"] == "FAILED"
    assert res["successfulHours"] == 1
    assert res["failedHours"] == 23


def test_garbage_body_is_not_ticks():
    with pytest.raises(ValueError):
        dk.decompress(b"A" * 40)


def test_parse_ticks_rejects_out_of_hour():
    import struct

    raw = struct.pack(">IIIff", 9_999_999, 110000, 109900, 1.0, 1.0)
    assert dk.parse_ticks(raw, 0.0, 100000.0) == []


def test_bars_invalid_dates_are_400_not_500():
    c = TestClient(app, raise_server_exceptions=False)
    assert c.get("/api/bars?symbol=EURUSD&seconds=60&start=bad&end=2024-01-02").status_code == 400
    assert c.get("/api/bars?symbol=EURUSD&seconds=60&start=2024-01-02&end=2024-01-01").status_code == 400
    assert c.get("/api/bars?symbol=EURUSD&seconds=60&start=2024-01-01").status_code == 400
    assert c.post("/api/data/aggregate?symbol=EURUSD&seconds=0").status_code == 400
    assert c.get("/api/data/status?symbol=EURUSD&start=0001-01-01&end=9999-12-31").status_code == 400


def test_future_sync_rejected():
    c = TestClient(app, raise_server_exceptions=False)
    future = (date.today() + timedelta(days=30)).isoformat()
    r = c.post(f"/api/dukascopy/sync?symbol=EURUSD&start={future}&end={future}")
    assert r.status_code == 400


def test_journal_direction_validated():
    c = TestClient(app, raise_server_exceptions=False)
    r = c.post("/api/journal", json={
        "symbol": "EURUSD", "direction": "sideways",
        "entry_price": 100, "exit_price": 90, "stop_price": 95,
    })
    assert r.status_code == 422
    # Malformed stored records must not crash stats or count as trades.
    stats = compute_stats([{"direction": "sideways", "entry_price": 100, "exit_price": 90},
                           {"bad": True}, "junk"])
    assert stats["total"] == 3 and stats["wins"] == 0 and stats["losses"] == 0


def test_weekend_only_range_has_no_cache():
    for d in ("2024-01-06", "2024-01-07"):
        data.save_day("EURUSD", d, [], {"date": d, "classification": "EXPECTED_EMPTY",
                                        "tick_count": 0, "bars1s": 0})
    c = TestClient(app, raise_server_exceptions=False)
    body = c.get("/api/data/status?symbol=EURUSD&start=2024-01-06&end=2024-01-07").json()
    assert body["usable_bars"] == 0
    assert body["has_1s_cache"] is False


def test_corrupt_file_preserved_not_overwritten():
    (data.DATA_DIR / "journal.json").write_text("{corrupt!!", encoding="utf-8")
    assert data.load("journal", []) == []
    assert (data.DATA_DIR / "journal.json.corrupt").exists()


def test_aggregate_sorts_input():
    rows = [
        {"time": 50, "open": 5, "high": 6, "low": 4, "close": 5.5},
        {"time": 10, "open": 1, "high": 2, "low": 0.5, "close": 1.5},
    ]
    out = aggregate(rows, 60)
    assert out[0]["open"] == 1 and out[0]["close"] == 5.5
