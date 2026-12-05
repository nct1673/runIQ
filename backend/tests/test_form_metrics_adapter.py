"""METRICS input for the form chatbot: numbers precomputed, not-ready states
raise a user-readable error. No DB, ffmpeg or MediaPipe needed."""
from dataclasses import asdict
from datetime import datetime
from pathlib import Path

import pandas as pd
import pytest

from app.models.video_analysis import VideoAnalysis
from app.schemas.video_analysis import VideoAnalysisResult
from app.services.form_coach.metrics_adapter import MetricsNotReady, build_metrics_input
from app.services.pose.pipeline import run_pipeline

FIXTURE = Path(__file__).parent / "fixtures" / "run1_landmarks.csv"


def _completed_video() -> VideoAnalysis:
    out = run_pipeline(pd.read_csv(FIXTURE), 640, 360)
    result = VideoAnalysisResult(
        facing="right", near_side=out.near, strides_analyzed=len(out.touchdowns) - 1,
        touchdown_frames=out.touchdowns, midstance_frames=out.midstances,
        metrics=out.metrics, warnings=out.warnings, data_quality=asdict(out.data_quality),
    )
    return VideoAnalysis(
        status="completed", result=result.model_dump_json(),
        uploaded_at=datetime(2026, 10, 18, 9, 0), analyzed_at=datetime(2026, 10, 18, 9, 1),
    )


def test_run1_is_low_quality_with_precomputed_numbers() -> None:
    data = build_metrics_input(_completed_video())
    assert data["session"]["complete_strides"] == 1
    assert data["session"]["date"] == "2026-10-18"
    assert data["data_quality"]["level"] == "low"
    shank = data["metrics"]["shank_angle_td_deg"]
    assert shank["values"] == pytest.approx([12.7, 11.4], abs=0.1)
    assert shank["mean"] == pytest.approx(12.05, abs=0.1)
    arm = data["metrics"]["upper_arm_swing_deg"]
    assert arm["range"] == pytest.approx(arm["max"] - arm["min"], abs=0.11)
    assert data["previous_sessions"] is None


def test_missing_metric_is_none() -> None:
    video = _completed_video()
    result = VideoAnalysisResult.model_validate_json(video.result)
    result.metrics.arm_swing = None
    result.metrics.elbow_angle = None
    video.result = result.model_dump_json()
    data = build_metrics_input(video)
    assert data["metrics"]["upper_arm_swing_deg"] is None
    assert data["metrics"]["elbow_angle_deg"] is None


@pytest.mark.parametrize("status", ["pending", "processing", "failed"])
def test_not_ready_states_raise(status: str) -> None:
    video = VideoAnalysis(status=status, result=None, error=None, uploaded_at=datetime(2026, 10, 18))
    with pytest.raises(MetricsNotReady):
        build_metrics_input(video)


def test_result_without_data_quality_is_unknown() -> None:
    video = _completed_video()
    result = VideoAnalysisResult.model_validate_json(video.result)
    result.data_quality = None
    video.result = result.model_dump_json()
    assert build_metrics_input(video)["data_quality"]["level"] == "unknown"
