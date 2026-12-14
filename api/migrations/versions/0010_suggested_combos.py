"""Submissions can be suggested combos too, and a bug report can be in progress.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("kind", "submissions", type_="check")
    op.create_check_constraint("kind", "submissions", "kind IN ('bug', 'combo')")
    op.add_column("submissions", sa.Column("started_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    # Going back would mean deleting what visitors sent.
    if op.get_bind().scalar(sa.text("SELECT count(*) FROM submissions WHERE kind = 'combo'")):
        raise RuntimeError("There are suggested combos: delete them in the dashboard first")
    op.drop_column("submissions", "started_at")
    op.drop_constraint("kind", "submissions", type_="check")
    op.create_check_constraint("kind", "submissions", "kind IN ('bug')")
