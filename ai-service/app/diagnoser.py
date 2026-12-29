from __future__ import annotations

from typing import Any, Literal
import math
import time

import numpy as np
from pydantic import BaseModel, Field

DiagnosisConclusion = Literal[
    "POTENTIAL FAULT IDENTIFIED",
    "MULTIPLE POSSIBLE CAUSES",
    "INSUFFICIENT EVIDENCE",
    "NO FAULT INDICATION IN AVAILABLE DATA",
    "HUMAN REVIEW REQUIRED",
]

InvestigationClassification = Literal[
    "MODEL_SUGGESTED_CAUSE",
    "EVIDENCE_SUPPORTED_HYPOTHESIS",
    "INSUFFICIENT_EVIDENCE",
    "HUMAN_REVIEW_REQUIRED",
    "HUMAN_CONFIRMED_FAULT",
    "SIMULATED_INVESTIGATION",
]


class DiagnosisChannelInput(BaseModel):
    channel_id: str
    channel_name: str
    subsystem: str
    unit: str = ""
    values: list[float | None] = Field(default_factory=list)
    z_score_peak: float = 0.0
    importance_pct: float = 0.0
    missing_pct: float = 0.0


class DiagnosisRequest(BaseModel):
    dataset_id: str
    anomaly_id: str
    primary_channel_id: str
    primary_subsystem: str
    is_demo_mode: bool = False
    is_anonymized: bool = False
    ground_truth_agreed: bool = False
    anomaly_score: float = 0.0
    z_peak: float = 0.0
    has_validated_fault_labels: bool = False
    channels: list[DiagnosisChannelInput] = Field(default_factory=list)


def _safe_pearson(xs: list[float | None], ys: list[float | None]) -> float | None:
    paired = [
        (float(x), float(y))
        for x, y in zip(xs, ys)
        if x is not None and y is not None and math.isfinite(x) and math.isfinite(y)
    ]
    if len(paired) < 4:
        return None
    a = np.array([p[0] for p in paired], dtype=np.float64)
    b = np.array([p[1] for p in paired], dtype=np.float64)
    sa = float(np.std(a))
    sb = float(np.std(b))
    if sa < 1e-12 or sb < 1e-12:
        return None
    corr = float(np.corrcoef(a, b)[0, 1])
    if not math.isfinite(corr):
        return None
    return round(corr, 3)


def _build_subsystem_hypotheses(
    primary_ch: DiagnosisChannelInput | None,
    corrs: list[dict[str, Any]],
    req: DiagnosisRequest,
) -> list[dict[str, Any]]:
    ch_id = (req.primary_channel_id or "").lower()
    sub = req.primary_subsystem
    z_abs = abs(req.z_peak)
    evidence_base = []
    if primary_ch is not None:
        evidence_base.append(
            f"{primary_ch.channel_name} ({primary_ch.channel_id}) reached |z|={z_abs:.2f} with {primary_ch.importance_pct:.1f}% attribution share."
        )
    if req.ground_truth_agreed:
        evidence_base.append("Dataset benchmark annotations independently flag this timestamp window.")
    strong_corrs = [c for c in corrs if abs(c["correlation"]) >= 0.65]
    for c in strong_corrs[:2]:
        evidence_base.append(
            f"Co-variation with {c['channelId']} (r={c['correlation']:.2f}) inside aligned observation window; co-variation alone does not prove causality."
        )

    hypotheses: list[dict[str, Any]] = []

    if req.is_anonymized:
        return [
            {
                "id": "cause-anonymized",
                "subsystem": "Onboard Telemetry (Anonymized)",
                "description": "Statistical excursion on anonymized benchmark channel; physical fault isolation cannot be inferred without operator telemetry dictionary.",
                "supportingChannels": [req.primary_channel_id],
                "evidenceRefs": evidence_base or ["Anonymized series excursion"],
                "contradictoryEvidence": [
                    "Channel names, physical units, and subsystem schematics are masked by ESA for operational security."
                ],
                "alternativeExplanations": [
                    "Scheduled payload mode transition or unannotated nominal orbital maneuver."
                ],
                "confidencePct": None,
                "uncertaintyNote": "100% physical attribution uncertainty (anonymized schema).",
                "status": "Insufficient Evidence",
            }
        ]

    if ch_id.startswith("cadc087") or sub == "Attitude Determination and Control":
        corr_axes = [c["channelId"] for c in strong_corrs if c["channelId"].lower().startswith("cadc087")]
        hypotheses.append(
            {
                "id": "cause-adcs-mag",
                "subsystem": "Attitude Determination and Control",
                "description": "Magnetic torque actuation / geomagnetic dipole disturbance or ADCS magnetometer bias excursion.",
                "supportingChannels": [req.primary_channel_id] + corr_axes,
                "evidenceRefs": evidence_base,
                "contradictoryEvidence": (
                    []
                    if corr_axes
                    else ["Other orthogonal ADCS magnetometer axes did not strongly co-vary in this window (|r| < 0.65)."]
                ),
                "alternativeExplanations": [
                    "Planned nadir slew, momentum dumping, or high-latitude auroral oval transit.",
                    "Single-channel quantization / telemetry sampling artifact.",
                ],
                "confidencePct": None,
                "uncertaintyNote": "Fault taxonomy labels absent in OPSSAT-AD; requires attitude/torque logs to separate external disturbance from actuator fault.",
                "status": "Hypothesis — Unvalidated",
            }
        )
        hypotheses.append(
            {
                "id": "cause-adcs-sensor",
                "subsystem": "Sensors",
                "description": "Magnetometer calibration drift or transient harness noise rather than actuator degradation.",
                "supportingChannels": [req.primary_channel_id],
                "evidenceRefs": evidence_base[:1] or ["Localized magnetometer axis deviation"],
                "contradictoryEvidence": ["Concurrent photodiode sun-vector telemetry should be cross-checked before concluding sensor fault."],
                "alternativeExplanations": ["Temporary EMI coupling during magnetorquer pulse."],
                "confidencePct": None,
                "uncertaintyNote": "Alternative explanation not excluded by available 9-channel dataset.",
                "status": "Alternative Explanation",
            }
        )
    elif ch_id.startswith("cadc088") or ch_id.startswith("cadc089") or sub == "Sensors":
        hypotheses.append(
            {
                "id": "cause-sun-eclipse",
                "subsystem": "Sensors",
                "description": "Rapid optical illumination shift across coarse sun photodiodes (eclipse entry/exit or tumbling spin rate change).",
                "supportingChannels": [req.primary_channel_id] + [c["channelId"] for c in strong_corrs[:2]],
                "evidenceRefs": evidence_base,
                "contradictoryEvidence": ["Orbit eclipse ephemeris and solar panel current must confirm whether illumination geometry changed naturally."],
                "alternativeExplanations": [
                    "Nominal orbital terminator passage or Earth albedo reflection.",
                    "Photodiode field-of-view occlusion or radiation glint.",
                ],
                "confidencePct": None,
                "uncertaintyNote": "Photodiode shifts frequently represent orbital geometry changes rather than hardware defects.",
                "status": "Hypothesis — Unvalidated",
            }
        )
    elif sub == "Thermal" or "temp" in ch_id:
        hypotheses.append(
            {
                "id": "cause-thermal",
                "subsystem": "Thermal Control System",
                "description": "Thermal dissipation surge, radiator heat-rejection imbalance, or solar-beta heating excursion.",
                "supportingChannels": [req.primary_channel_id] + [c["channelId"] for c in strong_corrs[:2]],
                "evidenceRefs": evidence_base,
                "contradictoryEvidence": ["Check payload duty-cycle and solar beta angle before attributing to louver or heater failure."],
                "alternativeExplanations": ["Extended sunlight fraction or high-power transponder transmission."],
                "confidencePct": None,
                "uncertaintyNote": "Temperature excursions require power-dissipation context to isolate passive vs active TCS faults.",
                "status": "Hypothesis — Unvalidated",
            }
        )
    elif sub == "Electrical Power" or "pwr" in ch_id or "volt" in ch_id or "bat" in ch_id:
        hypotheses.append(
            {
                "id": "cause-eps",
                "subsystem": "Battery System" if "bat" in ch_id else "Electrical Power System",
                "description": "Unplanned bus load transient, regulator voltage sag, or eclipse battery discharge excursion.",
                "supportingChannels": [req.primary_channel_id] + [c["channelId"] for c in strong_corrs[:2]],
                "evidenceRefs": evidence_base,
                "contradictoryEvidence": ["No cell-level impedance or bus-breaker trip discrete flags are present in the dataset."],
                "alternativeExplanations": ["Peak payload/RF burst demand overlapping eclipse exit."],
                "confidencePct": None,
                "uncertaintyNote": "Cannot confirm hardware cell degradation without coulomb-counting and discrete relay states.",
                "status": "Hypothesis — Unvalidated",
            }
        )
    else:
        hypotheses.append(
            {
                "id": "cause-comms-generic",
                "subsystem": "Communication System" if "comm" in ch_id or sub == "Communication" else "Onboard Computer",
                "description": "Transient link degradation, antenna pointing offset, or subsystem telemetry excursion.",
                "supportingChannels": [req.primary_channel_id] + [c["channelId"] for c in strong_corrs[:2]],
                "evidenceRefs": evidence_base,
                "contradictoryEvidence": ["Requires ground-station elevation pass geometry and frame-sync error counters."],
                "alternativeExplanations": ["Low-elevation atmospheric attenuation or planned rate switch."],
                "confidencePct": None,
                "uncertaintyNote": "Limited cross-subsystem telemetry prevents single-cause isolation.",
                "status": "Hypothesis — Unvalidated",
            }
        )

    return hypotheses


def run_fault_diagnosis(req: DiagnosisRequest) -> dict[str, Any]:
    started = time.perf_counter()

    primary_ch = next(
        (c for c in req.channels if c.channel_id == req.primary_channel_id),
        req.channels[0] if req.channels else None,
    )

    corrs: list[dict[str, Any]] = []
    if primary_ch is not None:
        for other in req.channels:
            if other.channel_id == primary_ch.channel_id:
                continue
            r = _safe_pearson(primary_ch.values, other.values)
            if r is not None:
                corrs.append(
                    {
                        "channelId": other.channel_id,
                        "channelName": other.channel_name,
                        "subsystem": other.subsystem,
                        "correlation": r,
                    }
                )
    corrs.sort(key=lambda c: abs(c["correlation"]), reverse=True)

    sample_count = (
        len([v for v in primary_ch.values if v is not None]) if primary_ch else 0
    )
    missing_pct = primary_ch.missing_pct if primary_ch else 100.0
    insufficient = (
        req.is_anonymized
        or primary_ch is None
        or sample_count < 4
        or missing_pct > 75.0
    )

    candidate_causes = _build_subsystem_hypotheses(primary_ch, corrs, req)

    if insufficient:
        conclusion: DiagnosisConclusion = "INSUFFICIENT EVIDENCE"
        inv_classification: InvestigationClassification = (
            "SIMULATED_INVESTIGATION" if req.is_demo_mode else "INSUFFICIENT_EVIDENCE"
        )
    elif req.z_peak < 1.8 and req.anomaly_score < 0.35 and not req.ground_truth_agreed:
        conclusion = "NO FAULT INDICATION IN AVAILABLE DATA"
        inv_classification = (
            "SIMULATED_INVESTIGATION" if req.is_demo_mode else "HUMAN_REVIEW_REQUIRED"
        )
    elif len(candidate_causes) > 1:
        conclusion = "MULTIPLE POSSIBLE CAUSES"
        inv_classification = (
            "SIMULATED_INVESTIGATION"
            if req.is_demo_mode
            else "EVIDENCE_SUPPORTED_HYPOTHESIS"
        )
    else:
        conclusion = "HUMAN REVIEW REQUIRED"
        inv_classification = (
            "SIMULATED_INVESTIGATION"
            if req.is_demo_mode
            else "MODEL_SUGGESTED_CAUSE"
        )

    validation_note = (
        "Evaluated against labeled taxonomy."
        if req.has_validated_fault_labels
        else "Fault classification is not validated for this dataset."
    )

    limitations = [
        validation_note,
        "Statistical anomaly excursions and channel co-variations identify behavioral hypotheses, never confirmed spacecraft hardware failures.",
    ]
    if req.is_demo_mode:
        limitations.append(
            "SIMULATED_INVESTIGATION: Observations originate from SatGuard synthetic demonstration curves rather than physical flight telemetry."
        )
    if req.is_anonymized:
        limitations.append(
            "Channel names and physical engineering units are anonymized; subsystem-to-3D mapping cannot be verified."
        )

    duration_ms = max(1, int((time.perf_counter() - started) * 1000))
    return {
        "status": "ok",
        "modelVersion": "satguard-diag-v1.0.0",
        "diagnosticMethod": "Rule-Based Evidence Checks + Window Correlation + Attribution Analysis",
        "conclusion": conclusion,
        "investigationClassification": inv_classification,
        "hasValidatedFaultLabels": req.has_validated_fault_labels,
        "validationNotice": validation_note,
        "confidencePct": None,
        "confidenceMethodology": (
            "Confidence percentage omitted: dataset lacks ground-truth physical fault classification labels to calibrate supervised probabilities."
        ),
        "candidateCauses": candidate_causes,
        "correlatedChannels": corrs[:6],
        "evidenceStats": {
            "validSamples": sample_count,
            "missingPct": round(missing_pct, 2),
            "zPeak": round(abs(req.z_peak), 3),
            "anomalyScore": round(req.anomaly_score, 4),
        },
        "limitations": limitations,
        "durationMs": duration_ms,
    }
