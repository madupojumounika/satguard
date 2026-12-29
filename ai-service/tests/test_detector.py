import sys
from pathlib import Path
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app

client = TestClient(app)


def _make_rows(with_labels: bool = False):
    base = datetime(2026, 12, 1, 0, 0, 0, tzinfo=timezone.utc)
    rows = []
    for i in range(40):
        ts = (base + timedelta(minutes=5 * i)).isoformat()
        is_anom = i in (12, 32, 33, 34)
        v1 = 42.5 if is_anom else 21.0 + (i % 4) * 0.25
        v2 = 0.9 if is_anom else 28.2 - (i % 3) * 0.1
        rows.append(
            {
                "timestamp": ts,
                "values": {"ch_a": v1, "ch_b": v2},
                "ground_truth": bool(is_anom) if with_labels else False,
            }
        )
    return rows


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "isolation_forest" in body["models"]


def test_unlabeled_dataset_reports_unavailable_evaluation():
    res = client.post(
        "/detect",
        json={
            "dataset_id": "unlabeled-test",
            "channels": ["ch_a", "ch_b"],
            "rows": _make_rows(with_labels=False),
            "config": {"model": "statistical_threshold", "z_threshold": 2.5},
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["flaggedCount"] >= 3
    assert body["evaluation"]["available"] is False
    assert body["evaluation"]["f1Score"] is None
    assert "cannot be validated" in body["evaluation"]["message"]


def test_labeled_chronological_evaluation_for_isolation_forest_and_rolling():
    for model_name in ("isolation_forest", "rolling_statistical"):
        res = client.post(
            "/detect",
            json={
                "dataset_id": "labeled-test",
                "channels": ["ch_a", "ch_b"],
                "rows": _make_rows(with_labels=True),
                "config": {
                    "model": model_name,
                    "contamination": 0.12,
                    "z_threshold": 2.2,
                    "rolling_window": 6,
                    "min_samples": 3,
                    "train_split_ratio": 0.7,
                },
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["status"] == "ok"
        assert body["evaluation"]["available"] is True
        assert body["evaluation"]["confusionMatrix"] is not None
        assert body["evaluation"]["trainCount"] == 28
        assert body["evaluation"]["testCount"] == 12
        assert len(body["featureImportance"]) == 2
