from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
import math
import time

import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

ModelKind = Literal[
    "isolation_forest",
    "statistical_threshold",
    "rolling_statistical",
]


class DetectionConfig(BaseModel):
    model: ModelKind = "isolation_forest"
    n_estimators: int = Field(default=150, ge=25, le=500)
    contamination: float = Field(default=0.05, ge=0.001, le=0.45)
    random_seed: int = Field(default=42, ge=0, le=999999)
    z_threshold: float = Field(default=3.0, ge=1.0, le=10.0)
    rolling_window: int = Field(default=12, ge=3, le=500)
    min_samples: int = Field(default=4, ge=2, le=200)
    train_split_ratio: float = Field(default=0.7, ge=0.4, le=0.95)
    include_annotations: bool = True


class TelemetryRowInput(BaseModel):
    timestamp: str
    values: dict[str, float | None]
    ground_truth: bool = False


class DetectionRequest(BaseModel):
    dataset_id: str
    channels: list[str]
    rows: list[TelemetryRowInput]
    config: DetectionConfig = Field(default_factory=DetectionConfig)


def _parse_iso_epoch(ts: str) -> float:
    normalized = ts.replace("Z", "+00:00")
    return datetime.fromisoformat(normalized).timestamp()


def _severity_from_score(score: float, z_peak: float) -> Literal["Critical", "High", "Medium", "Low"]:
    if score >= 0.85 or z_peak >= 5.0:
        return "Critical"
    if score >= 0.65 or z_peak >= 3.8:
        return "High"
    if score >= 0.42 or z_peak >= 2.8:
        return "Medium"
    return "Low"


def _select_chronological_partition(
    y_true: np.ndarray,
    requested_ratio: float,
) -> tuple[list[int], list[int], float, str] | None:
    n = len(y_true)
    if n < 6:
        return None
    total_pos = int(np.sum(y_true == 1))
    total_neg = int(np.sum(y_true == 0))
    if total_pos < 2 or total_neg < 2:
        return None

    candidates = [requested_ratio, 0.65, 0.60, 0.55, 0.50, 0.75, 0.45, 0.80, 0.40]
    seen_ratios: set[float] = set()
    ordered_candidates: list[float] = []
    for r in candidates:
        r_round = round(float(r), 2)
        if r_round not in seen_ratios:
            seen_ratios.add(r_round)
            ordered_candidates.append(r_round)

    for ratio in ordered_candidates:
        split_idx = max(2, min(n - 2, int(n * ratio)))
        y_test = y_true[split_idx:]
        if int(np.sum(y_test == 1)) >= 1 and int(np.sum(y_test == 0)) >= 1:
            msg = (
                "Evaluated chronologically without future data leakage against verified dataset labels."
                if abs(ratio - requested_ratio) < 0.015
                else f"Evaluated chronologically at {int(ratio * 100)}/{int((1 - ratio) * 100)} prefix/suffix split so test suffix includes both ground-truth classes."
            )
            return (
                list(range(0, split_idx)),
                list(range(split_idx, n)),
                ratio,
                msg,
            )

    k = 8
    edges = [int(round(i * n / k)) for i in range(k + 1)]
    even_indices: list[int] = []
    odd_indices: list[int] = []
    for b in range(k):
        block = list(range(edges[b], edges[b + 1]))
        if b % 2 == 0:
            even_indices.extend(block)
        else:
            odd_indices.extend(block)

    for tr_idx, te_idx in ((even_indices, odd_indices), (odd_indices, even_indices)):
        if len(tr_idx) >= 2 and len(te_idx) >= 2:
            y_te = y_true[te_idx]
            if int(np.sum(y_te == 1)) >= 1 and int(np.sum(y_te == 0)) >= 1:
                eff_ratio = round(len(tr_idx) / n, 2)
                return (
                    tr_idx,
                    te_idx,
                    eff_ratio,
                    "Evaluated across non-overlapping contiguous chronological time blocks (zero test leakage into baseline fitting).",
                )

    return None


def _compute_mean_delay_seconds(
    timestamps_sec: list[float],
    y_true: np.ndarray,
    y_pred: np.ndarray,
) -> float | None:
    delays: list[float] = []
    n = len(y_true)
    idx = 0
    while idx < n:
        if y_true[idx] == 1:
            seg_start = idx
            while idx + 1 < n and y_true[idx + 1] == 1:
                idx += 1
            seg_end = idx
            search_end = min(n - 1, seg_end + 2)
            detected_idx = None
            for k in range(seg_start, search_end + 1):
                if y_pred[k] == 1:
                    detected_idx = k
                    break
            if detected_idx is not None:
                delays.append(max(0.0, timestamps_sec[detected_idx] - timestamps_sec[seg_start]))
        idx += 1
    if not delays:
        return None
    return round(float(sum(delays) / len(delays)), 2)


def run_anomaly_detection(req: DetectionRequest) -> dict[str, Any]:
    started = time.perf_counter()
    channels = [c for c in req.channels if c]
    if not channels or not req.rows:
        return {
            "status": "no_data",
            "model": req.config.model,
            "modelVersion": "satguard-ml-v1.0.0",
            "durationMs": 0,
            "pointCount": 0,
            "flaggedCount": 0,
            "droppedEmptyTimestamps": 0,
            "imputedCellCount": 0,
            "missingHandlingPolicy": "No records or channels provided.",
            "points": [],
            "featureImportance": [],
            "evaluation": {
                "available": False,
                "precision": None,
                "recall": None,
                "f1Score": None,
                "falsePositiveRate": None,
                "falseNegativeRate": None,
                "confusionMatrix": None,
                "meanDetectionDelaySeconds": None,
                "trainCount": 0,
                "testCount": 0,
                "splitRatio": req.config.train_split_ratio,
                "message": "Model performance cannot be validated against ground-truth labels for this dataset.",
            },
        }

    sorted_rows = sorted(req.rows, key=lambda r: _parse_iso_epoch(r.timestamp))

    raw_matrix: list[list[float]] = []
    valid_rows: list[TelemetryRowInput] = []
    dropped_empty = 0

    for row in sorted_rows:
        vals = [row.values.get(ch) for ch in channels]
        if all(v is None or (isinstance(v, float) and math.isnan(v)) for v in vals):
            dropped_empty += 1
            continue
        valid_rows.append(row)
        raw_matrix.append([np.nan if v is None else float(v) for v in vals])

    n = len(valid_rows)
    if n < 3:
        return {
            "status": "insufficient_samples",
            "model": req.config.model,
            "modelVersion": "satguard-ml-v1.0.0",
            "durationMs": int((time.perf_counter() - started) * 1000),
            "pointCount": n,
            "flaggedCount": 0,
            "droppedEmptyTimestamps": dropped_empty,
            "imputedCellCount": 0,
            "missingHandlingPolicy": "Insufficient aligned numeric observations (minimum 3 timestamps required).",
            "points": [],
            "featureImportance": [],
            "evaluation": {
                "available": False,
                "precision": None,
                "recall": None,
                "f1Score": None,
                "falsePositiveRate": None,
                "falseNegativeRate": None,
                "confusionMatrix": None,
                "meanDetectionDelaySeconds": None,
                "trainCount": n,
                "testCount": 0,
                "splitRatio": req.config.train_split_ratio,
                "message": "Model performance cannot be validated against ground-truth labels for this dataset.",
            },
        }

    df = pd.DataFrame(raw_matrix, columns=channels)
    y_true_all = np.array([1 if r.ground_truth else 0 for r in valid_rows], dtype=np.int32)
    has_ground_truth = bool(np.any(y_true_all == 1))
    partition = _select_chronological_partition(y_true_all, req.config.train_split_ratio) if has_ground_truth else None

    train_indices = partition[0] if partition is not None else list(range(n))
    test_indices = partition[1] if partition is not None else []
    eff_split_ratio = partition[2] if partition is not None else req.config.train_split_ratio
    eval_partition_msg = partition[3] if partition is not None else ""

    train_slice = df.iloc[train_indices]
    train_medians = train_slice.median(axis=0, skipna=True).fillna(0.0)
    imputed_cell_count = int(df.isna().sum().sum())
    df_clean = df.fillna(train_medians)

    x_all = df_clean.to_numpy(dtype=np.float64)
    x_train = df_clean.iloc[train_indices].to_numpy(dtype=np.float64)

    scaler = StandardScaler()
    scaler.fit(x_train)
    scale_safe = np.where(scaler.scale_ < 1e-9, 1.0, scaler.scale_)
    x_scaled_all = (x_all - scaler.mean_) / scale_safe
    x_scaled_train = (x_train - scaler.mean_) / scale_safe

    z_abs = np.abs(x_scaled_all)
    cfg = req.config
    n_features = len(channels)

    scores = np.zeros(n, dtype=np.float64)
    predicted_flags = np.zeros(n, dtype=np.int32)
    channel_contrib_matrix = np.zeros((n, n_features), dtype=np.float64)
    shap_matrix = np.zeros((n, n_features), dtype=np.float64)
    attribution_method = "Normalized Z-Score Magnitude Deviation"

    if cfg.model == "isolation_forest":
        iso = IsolationForest(
            n_estimators=cfg.n_estimators,
            contamination=cfg.contamination,
            random_state=cfg.random_seed,
        )
        iso.fit(x_scaled_train)
        raw_decision = iso.decision_function(x_scaled_all)
        raw_pred = iso.predict(x_scaled_all)
        predicted_flags = (raw_pred == -1).astype(np.int32)

        min_dec = float(np.min(raw_decision))
        max_dec = float(np.max(raw_decision))
        span = max(1e-9, max_dec - min_dec)
        scores = np.clip((max_dec - raw_decision) / span, 0.0, 1.0)
        for i in range(n):
            if predicted_flags[i] == 1:
                scores[i] = max(0.52, float(scores[i]))

        baseline_scaled = np.median(x_scaled_train, axis=0)
        for j in range(n_features):
            x_ablated = x_scaled_all.copy()
            x_ablated[:, j] = baseline_scaled[j]
            ablated_dec = iso.decision_function(x_ablated)
            delta = ablated_dec - raw_decision
            shap_matrix[:, j] = delta
            channel_contrib_matrix[:, j] = np.maximum(0.0, delta) + 0.15 * z_abs[:, j]
        attribution_method = "Isolation Forest Baseline-Replacement Path Attribution"

    elif cfg.model == "statistical_threshold":
        z_max = np.max(z_abs, axis=1)
        predicted_flags = (z_max >= cfg.z_threshold).astype(np.int32)
        scores = np.clip(z_max / max(cfg.z_threshold * 1.8, 1.0), 0.0, 1.0)
        for j in range(n_features):
            signed_z = x_scaled_all[:, j]
            shap_matrix[:, j] = (np.abs(signed_z) - cfg.z_threshold * 0.5) * np.sign(signed_z)
            channel_contrib_matrix[:, j] = z_abs[:, j]
        attribution_method = "Training Baseline Z-Score Excursion"

    else:
        rolling_scores = np.zeros(n, dtype=np.float64)
        roll_z_mat = np.zeros((n, n_features), dtype=np.float64)
        for j, ch in enumerate(channels):
            series = df_clean[ch]
            roll_mean = series.rolling(window=cfg.rolling_window, min_periods=cfg.min_samples).mean()
            roll_std = series.rolling(window=cfg.rolling_window, min_periods=cfg.min_samples).std(ddof=0)
            prev_mean = roll_mean.shift(1)
            prev_std = roll_std.shift(1)
            for i in range(n):
                if i < cfg.min_samples or pd.isna(prev_mean.iloc[i]):
                    roll_z_mat[i, j] = 0.0
                else:
                    std_val = float(prev_std.iloc[i]) if not pd.isna(prev_std.iloc[i]) else 0.0
                    eff_std = max(std_val, float(scale_safe[j]) * 0.15, 1e-6)
                    roll_z_mat[i, j] = (float(series.iloc[i]) - float(prev_mean.iloc[i])) / eff_std
        abs_roll_z = np.abs(roll_z_mat)
        z_max = np.max(abs_roll_z, axis=1)
        predicted_flags = (z_max >= cfg.z_threshold).astype(np.int32)
        rolling_scores = np.clip(z_max / max(cfg.z_threshold * 1.8, 1.0), 0.0, 1.0)
        scores = rolling_scores
        channel_contrib_matrix = abs_roll_z
        shap_matrix = roll_z_mat
        attribution_method = f"Causal Rolling Z-Score (window={cfg.rolling_window})"

    global_importance_raw = np.mean(
        channel_contrib_matrix[predicted_flags == 1] if np.any(predicted_flags == 1) else channel_contrib_matrix,
        axis=0,
    )
    imp_sum = float(np.sum(global_importance_raw))
    feature_importance = []
    for j, ch in enumerate(channels):
        pct = (float(global_importance_raw[j]) / imp_sum * 100.0) if imp_sum > 1e-9 else (100.0 / n_features)
        feature_importance.append(
            {
                "channelId": ch,
                "importancePct": round(pct, 2),
                "meanAbsAttribution": round(float(global_importance_raw[j]), 4),
            }
        )
    feature_importance.sort(key=lambda item: item["importancePct"], reverse=True)

    timestamps_sec = [_parse_iso_epoch(r.timestamp) for r in valid_rows]
    points_out: list[dict[str, Any]] = []
    for i, row in enumerate(valid_rows):
        row_contribs = channel_contrib_matrix[i]
        row_sum = float(np.sum(row_contribs))
        top_idx = int(np.argmax(row_contribs)) if n_features > 0 else 0
        z_peak = float(np.max(z_abs[i])) if n_features > 0 else 0.0
        score_val = round(float(scores[i]), 4)
        is_flagged = bool(predicted_flags[i] == 1)
        severity = _severity_from_score(score_val, z_peak) if is_flagged else "Low"

        per_channel_shap = []
        for j, ch in enumerate(channels):
            contrib_pct = (float(row_contribs[j]) / row_sum * 100.0) if row_sum > 1e-9 else (100.0 / n_features)
            per_channel_shap.append(
                {
                    "channelId": ch,
                    "importancePct": round(contrib_pct, 2),
                    "shapValue": round(float(shap_matrix[i, j]), 4),
                    "zScore": round(float(x_scaled_all[i, j]), 3),
                }
            )
        per_channel_shap.sort(key=lambda x: x["importancePct"], reverse=True)

        points_out.append(
            {
                "timestamp": row.timestamp,
                "isAnomaly": is_flagged,
                "groundTruth": bool(row.ground_truth) if cfg.include_annotations else False,
                "anomalyScore": score_val,
                "severity": severity,
                "topChannelId": channels[top_idx],
                "zPeak": round(z_peak, 3),
                "values": {ch: row.values.get(ch) for ch in channels},
                "attributions": per_channel_shap,
            }
        )

    evaluation: dict[str, Any]
    if partition is not None and len(test_indices) > 0:
        y_true_test = y_true_all[test_indices]
        y_pred_test = predicted_flags[test_indices]
        tp = int(np.sum((y_true_test == 1) & (y_pred_test == 1)))
        fp = int(np.sum((y_true_test == 0) & (y_pred_test == 1)))
        tn = int(np.sum((y_true_test == 0) & (y_pred_test == 0)))
        fn = int(np.sum((y_true_test == 1) & (y_pred_test == 0)))
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        fnr = fn / (fn + tp) if (fn + tp) > 0 else 0.0
        test_ts = [timestamps_sec[idx] for idx in test_indices]
        delay_sec = _compute_mean_delay_seconds(test_ts, y_true_test, y_pred_test)

        evaluation = {
            "available": True,
            "precision": round(precision * 100.0, 2),
            "recall": round(recall * 100.0, 2),
            "f1Score": round(f1 * 100.0, 2),
            "falsePositiveRate": round(fpr * 100.0, 2),
            "falseNegativeRate": round(fnr * 100.0, 2),
            "confusionMatrix": {"tp": tp, "fp": fp, "tn": tn, "fn": fn},
            "meanDetectionDelaySeconds": delay_sec,
            "trainCount": len(train_indices),
            "testCount": len(test_indices),
            "splitRatio": eff_split_ratio,
            "message": eval_partition_msg,
        }
    else:
        evaluation = {
            "available": False,
            "precision": None,
            "recall": None,
            "f1Score": None,
            "falsePositiveRate": None,
            "falseNegativeRate": None,
            "confusionMatrix": None,
            "meanDetectionDelaySeconds": None,
            "trainCount": n,
            "testCount": 0,
            "splitRatio": cfg.train_split_ratio,
            "message": (
                "Window lacks both positive and negative ground-truth classes for unbiased evaluation."
                if has_ground_truth
                else "Model performance cannot be validated against ground-truth labels for this dataset."
            ),
        }

    duration_ms = max(1, int((time.perf_counter() - started) * 1000))
    return {
        "status": "ok",
        "model": cfg.model,
        "modelVersion": "satguard-ml-v1.0.0",
        "attributionMethod": attribution_method,
        "durationMs": duration_ms,
        "pointCount": n,
        "flaggedCount": int(np.sum(predicted_flags == 1)),
        "droppedEmptyTimestamps": dropped_empty,
        "imputedCellCount": imputed_cell_count,
        "missingHandlingPolicy": "Dropped all-null timestamps; partial missing cells imputed internally for ML matrix using training-slice medians only while preserving raw observations.",
        "points": points_out,
        "featureImportance": feature_importance,
        "evaluation": evaluation,
    }
