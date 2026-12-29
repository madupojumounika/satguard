from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .detector import DetectionRequest, run_anomaly_detection
from .diagnoser import DiagnosisRequest, run_fault_diagnosis

app = FastAPI(
    title="SatGuard AI Anomaly Detection Service",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "satguard-ai-service",
        "version": "1.0.0",
        "models": [
            "isolation_forest",
            "statistical_threshold",
            "rolling_statistical",
        ],
    }


@app.post("/detect")
def detect_anomalies(payload: DetectionRequest):
    return run_anomaly_detection(payload)


@app.post("/diagnose")
def diagnose_fault(payload: DiagnosisRequest):
    return run_fault_diagnosis(payload)
