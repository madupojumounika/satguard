import sys
from pathlib import Path
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.main import app

client = TestClient(app)


def test_anonymized_esa_channel_returns_insufficient_evidence():
    res = client.post(
        "/diagnose",
        json={
            "dataset_id": "esa-ad-12528696",
            "anomaly_id": "evt-001",
            "primary_channel_id": "channel_41",
            "primary_subsystem": "Other",
            "is_anonymized": True,
            "anomaly_score": 0.91,
            "z_peak": 4.2,
            "channels": [
                {
                    "channel_id": "channel_41",
                    "channel_name": "channel_41",
                    "subsystem": "Other",
                    "values": [0.1, 0.2, 0.9, 1.1, 0.15],
                    "z_score_peak": 4.2,
                    "importance_pct": 80.0,
                    "missing_pct": 0.0,
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["conclusion"] == "INSUFFICIENT EVIDENCE"
    assert body["investigationClassification"] == "INSUFFICIENT_EVIDENCE"
    assert body["confidencePct"] is None
    assert "not validated" in body["validationNotice"]


def test_opssat_adcs_evidence_generates_hypotheses_without_fake_confidence():
    res = client.post(
        "/diagnose",
        json={
            "dataset_id": "opssat-ad-15108715",
            "anomaly_id": "evt-002",
            "primary_channel_id": "CADC0872",
            "primary_subsystem": "Attitude and Control",
            "ground_truth_agreed": True,
            "anomaly_score": 0.87,
            "z_peak": 4.5,
            "channels": [
                {
                    "channel_id": "CADC0872",
                    "channel_name": "ADCS Magnetometer X-Axis",
                    "subsystem": "Attitude and Control",
                    "values": [-2.0, -2.1, 6.4, 6.8, -1.9],
                    "z_score_peak": 4.5,
                    "importance_pct": 62.0,
                    "missing_pct": 0.0,
                },
                {
                    "channel_id": "CADC0873",
                    "channel_name": "ADCS Magnetometer Y-Axis",
                    "subsystem": "Attitude and Control",
                    "values": [-1.0, -1.1, 4.9, 5.1, -0.9],
                    "z_score_peak": 3.4,
                    "importance_pct": 38.0,
                    "missing_pct": 0.0,
                },
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["conclusion"] == "MULTIPLE POSSIBLE CAUSES"
    assert body["investigationClassification"] == "EVIDENCE_SUPPORTED_HYPOTHESIS"
    assert body["confidencePct"] is None
    assert len(body["candidateCauses"]) >= 2
    assert len(body["correlatedChannels"]) == 1
