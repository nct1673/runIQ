"""Quality gate: reject videos the pipeline can't measure reliably."""
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

MIN_FRAMES = 30        # after trimming; also keeps filtfilt's padding happy
MIN_NEAR_VISIBILITY = 0.5


VISIBILITY_OK = 0.5          # MediaPipe per-landmark visibility; same bar as the hard gate
# Near-side landmark groups, so a note can say WHICH part of the body was unreliable.
GROUPS = {
    "leg": ["hip", "knee", "ankle", "heel", "foot_index"],
    "trunk": ["shoulder", "hip"],
    "arm": ["shoulder", "elbow", "wrist"],
}
# level thresholds: below the first value of a pair -> "low", below the second -> "medium"
COMPLETE_STRIDES = (2, 3)            # 1 stride = low, 2 = medium, 3+ = fine
GOOD_FRAME_FRACTION = (0.60, 0.85)   # share of frames where a group's landmarks are visible
DETECTED_FRACTION = (0.80, 0.95)     # share of frames MediaPipe found a pose in
INTERVAL_CV = (0.30, 0.15)           # touchdown spacing variation (higher = worse)


@dataclass
class DataQuality:
    level: str                       # "low" | "medium" | "high"
    notes: list[str] = field(default_factory=list)


class VideoQualityError(Exception):
    """Raised with a user-readable message; run_analysis stores it in `error`."""


def check_quality(df: pd.DataFrame, touchdowns: list[int] | None = None) -> None:
    """Raise VideoQualityError for: too few frames after trimming, feet
    disagreeing on direction, low near-side landmark visibility and (once
    `touchdowns` is given) fewer than 2 touchdowns (no complete stride).
    Call once before event detection and once after with the touchdowns."""
    from app.services.pose.events import body_near, facing_right  # avoid an import cycle

    if touchdowns is not None:
        if len(touchdowns) < 2:
            raise VideoQualityError(
                "Couldn't find two footstrikes -- the clip needs at least one complete stride."
            )
        return

    if len(df) < MIN_FRAMES:
        raise VideoQualityError("The video is too short to analyze.")
    if facing_right(df) == 0:
        raise VideoQualityError(
            "Couldn't tell which way you're running -- re-record from a clean side view."
        )
    near = body_near(df)
    vis = np.mean([df[f"{near}_{p}_vis"].median() for p in ("shoulder", "hip", "knee", "ankle")])
    if vis < MIN_NEAR_VISIBILITY:
        raise VideoQualityError("The runner's near side isn't clearly visible in this video.")


def _grade(value: float, cuts: tuple[float, float], higher_is_better: bool = True) -> int:
    """0 = fine, 1 = medium, 2 = low, against a (low cut, medium cut) pair."""
    lo, mid = cuts
    if higher_is_better:
        return 2 if value < lo else 1 if value < mid else 0
    return 2 if value >= lo else 1 if value >= mid else 0


def assess_quality(df: pd.DataFrame, near: str, touchdowns: list[int]) -> DataQuality:
    """Grade a video the pipeline already accepted (it passed `check_quality`)
    as "high", "medium" or "low", with plain-language notes for the chatbot.
    The level is the WORST of these four checks (thresholds are the constants above):

    1. complete strides -- fewer strides, noisier averages
    2. pose coverage    -- share of frames MediaPipe found a pose in
    3. visibility       -- per near-side group (leg / trunk / arm), share of
                           frames where every landmark has `_vis` >= 0.5.
                           Near side only: the far side is hidden in a side
                           view, so its low visibility says nothing.
    4. touchdown rhythm -- spacing of touchdowns should be steady; a high
                           coefficient of variation means missed or doubled
                           footstrikes

    Slow-motion video is deliberately NOT checked: the pipeline measures
    angles and positions only, never cadence or timing, so the container's
    fps cannot affect any metric.

    `df` is the trimmed pipeline frame (one row per frame with a pose, so
    gaps in `frame` are frames where nothing was detected).
    """
    worst = 0
    notes: list[str] = []

    def flag(grade: int, note: str) -> None:
        nonlocal worst
        worst = max(worst, grade)
        if grade:
            notes.append(note)

    strides = len(touchdowns) - 1
    flag(
        _grade(strides, COMPLETE_STRIDES),
        f"only {strides} complete stride{'' if strides == 1 else 's'}",
    )

    span = int(df["frame"].iloc[-1] - df["frame"].iloc[0]) + 1
    detected = len(df) / span
    flag(
        _grade(detected, DETECTED_FRACTION),
        f"the runner was detected in only {detected:.0%} of the frames",
    )

    for group, parts in GROUPS.items():
        cols = [f"{near}_{p}_vis" for p in parts]
        clear = float((df[cols] >= VISIBILITY_OK).all(axis=1).mean())
        flag(
            _grade(clear, GOOD_FRAME_FRACTION),
            f"{group} landmarks were clearly visible in only {clear:.0%} of the frames",
        )

    if len(touchdowns) >= 3:
        gaps = np.diff(touchdowns)
        cv = float(gaps.std() / gaps.mean())
        flag(
            _grade(cv, INTERVAL_CV, higher_is_better=False),
            "footstrikes were unevenly spaced, so some may have been missed or doubled",
        )

    return DataQuality(level=("high", "medium", "low")[worst], notes=notes)
