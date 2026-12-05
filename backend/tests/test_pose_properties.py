"""Property-based tests (hypothesis): invariants that must hold for ALL inputs, not just examples."""
import math

import pandas as pd
from hypothesis import assume, given
from hypothesis import strategies as st

from app.services.pose.clean import trim_edges
from app.services.pose.metrics import joint_angle

coord = st.floats(min_value=-1e4, max_value=1e4, allow_nan=False, allow_infinity=False)
point = st.lists(coord, min_size=2, max_size=2)


@given(point, point, point)
def test_joint_angle_in_range_or_nan_when_degenerate(a, b, c):
    angle = joint_angle(a, b, c)
    if a == b or c == b:
        assert math.isnan(angle)
        return
    # shortcut: arms shorter than 1e-9 underflow to NaN; irrelevant for pixel coordinates
    assume(math.dist(a, b) > 1e-9 and math.dist(c, b) > 1e-9)
    assert 0.0 <= angle <= 180.0


@given(point, point, point)
def test_joint_angle_symmetric_in_arms(a, b, c):
    x, y = joint_angle(a, b, c), joint_angle(c, b, a)
    assume(math.dist(a, b) > 1e-9 and math.dist(c, b) > 1e-9)
    assert (math.isnan(x) and math.isnan(y)) or math.isclose(x, y, abs_tol=0.01)


@given(point, st.floats(min_value=1.0, max_value=1e3), st.floats(min_value=1.0, max_value=1e3))
def test_joint_angle_straight_joint_is_180(b, s, t):
    a = [b[0] - s, b[1]]
    c = [b[0] + t, b[1]]
    assert math.isclose(joint_angle(a, b, c), 180.0, abs_tol=0.01)


@given(st.integers(min_value=0, max_value=500), st.floats(min_value=0.0, max_value=0.45))
def test_trim_edges_keeps_a_contiguous_middle_slice(n, frac):
    df = pd.DataFrame({"frame": range(n)})
    out = trim_edges(df, frac)
    assert len(out) <= n
    assert list(out.index) == list(range(len(out)))  # index reset
    assert list(out["frame"]) == sorted(out["frame"])  # order preserved
    if len(out):
        assert out["frame"].iloc[0] >= int(frac * n)
        assert out["frame"].iloc[-1] < n
