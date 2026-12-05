"""Turns a stored video analysis into the METRICS JSON the form chatbot's
prompt contains (docs/form_coach_plan.md, spec section 5). Every number the
chatbot may quote is computed HERE -- including the means and the arm-swing
range -- so the model never calculates anything itself.

Renames from the stored `result` (the stored shape and the frontend are left
unchanged): overstride_calf_td -> foot_ahead_of_hip_td, strides_analyzed ->
complete_strides, arm_swing -> upper_arm_swing_deg.
"""
from __future__ import annotations

import math

from app.models.video_analysis import VideoAnalysis
from app.schemas.video_analysis import VideoAnalysisResult


class MetricsNotReady(Exception):
    """The video has no usable analysis yet. The message is user-readable,
    so the endpoint can show it as the chatbot's reply instead of calling
    the LLM."""


def _per_stride(values: list[float], convention: str, decimals: int = 1, unit: str | None = None) -> dict | None:
    """One value per touchdown/midstance, plus their mean. None if nothing
    finite was measured."""
    vals = [round(v, decimals) for v in values if math.isfinite(v)]
    if not vals:
        return None
    out: dict = {"values": vals, "mean": round(sum(vals) / len(vals), decimals)}
    if unit:
        out["unit"] = unit
    out["convention"] = convention
    return out


def _single(value: float | None, convention: str, decimals: int = 1) -> dict | None:
    if value is None or not math.isfinite(value):
        return None
    return {"value": round(value, decimals), "convention": convention}


def build_metrics_input(video: VideoAnalysis) -> dict:
    """The METRICS block for `video`. Raises MetricsNotReady unless the
    analysis completed. Metrics that could not be measured are `None`
    (the prompt tells the model to say "wasn't measured")."""
    if video.status in ("pending", "processing"):
        raise MetricsNotReady(
            "This video hasn't been analysed yet -- press Analyse first, then ask me about your form."
            if video.status == "pending"
            else "The analysis is still running -- ask again in a few seconds."
        )
    if video.status == "failed" or not video.result:
        raise MetricsNotReady(
            video.error or "The analysis of this video failed, so there are no measurements to discuss."
        )

    result = VideoAnalysisResult.model_validate_json(video.result)
    m = result.metrics
    quality = result.data_quality
    arm = m.arm_swing
    when = video.analyzed_at or video.uploaded_at

    return {
        "session": {
            "date": when.date().isoformat(),
            "view": "side",
            "near_side": result.near_side,
            "complete_strides": result.strides_analyzed,
            "touchdowns_detected": len(result.touchdown_frames),
        },
        "data_quality": (
            {"level": quality.level, "notes": quality.notes}
            if quality
            # analysed before data_quality was stored: unknown, say so rather than guess
            else {"level": "unknown", "notes": ["data quality was not recorded for this analysis; re-analyse the video"]}
        ),
        "metrics": {
            "shank_angle_td_deg": _per_stride(
                m.shank_angle_td, "0 = vertical shin, + = ankle ahead of knee"
            ),
            "foot_ahead_of_hip_td": _per_stride(
                m.overstride_calf_td, "+ = ankle ahead of mid-hip", decimals=2, unit="calf lengths"
            ),
            "knee_flexion_td_deg": _per_stride(m.knee_flexion_td, "0 = straight"),
            "knee_flexion_ms_deg": _per_stride(m.knee_flexion_ms, "0 = straight"),
            "trunk_lean_deg": _single(m.trunk_lean, "+ = forward"),
            "elbow_angle_deg": _single(m.elbow_angle, "180 = straight arm"),
            "upper_arm_swing_deg": (
                {
                    "min": round(arm.min, 1),
                    "max": round(arm.max, 1),
                    "range": round(arm.range, 1),
                    "convention": "0 = hanging straight down, + = elbow forward, - = elbow behind",
                }
                if arm
                else None
            ),
        },
        "previous_sessions": None,
    }
