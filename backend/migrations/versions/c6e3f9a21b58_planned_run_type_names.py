"""rename planned run types: Long -> LSD, Intervals -> Interval

Revision ID: c6e3f9a21b58
Revises: b5d2e8f10a47
Create Date: 2026-11-23 23:30:00.000000

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'c6e3f9a21b58'
down_revision: Union[str, None] = 'b5d2e8f10a47'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("UPDATE planned_runs SET run_type = 'LSD' WHERE run_type = 'Long'")
    op.execute("UPDATE planned_runs SET run_type = 'Interval' WHERE run_type = 'Intervals'")


def downgrade() -> None:
    op.execute("UPDATE planned_runs SET run_type = 'Long' WHERE run_type = 'LSD'")
    op.execute("UPDATE planned_runs SET run_type = 'Intervals' WHERE run_type = 'Interval'")
