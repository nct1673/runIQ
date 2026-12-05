"""planned run notes

Revision ID: b5d2e8f10a47
Revises: a3c81d27b5e4
Create Date: 2026-11-23 23:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b5d2e8f10a47'
down_revision: Union[str, None] = 'a3c81d27b5e4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('planned_runs', sa.Column('notes', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('planned_runs', 'notes')
