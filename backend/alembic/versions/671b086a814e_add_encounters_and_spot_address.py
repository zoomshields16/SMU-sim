"""add encounters and spot address

Revision ID: 671b086a814e
Revises: 2c5d29c6e0fe
Create Date: 2026-12-23 17:18:11.951259

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

# revision identifiers, used by Alembic.
revision: str = "671b086a814e"
down_revision: str | Sequence[str] | None = "2c5d29c6e0fe"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "encounters",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("spot_id", sa.Integer(), nullable=False),
        sa.Column("slug", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.Column("text", sa.String(length=300), nullable=False),
        sa.Column("chance_percent", mysql.TINYINT(), nullable=False),
        sa.CheckConstraint(
            "chance_percent BETWEEN 1 AND 100", name=op.f("ck_encounters_chance_range")
        ),
        sa.ForeignKeyConstraint(["spot_id"], ["spots.id"], name=op.f("fk_encounters_spot_id")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug", name=op.f("uq_encounters_slug")),
    )
    op.create_index(op.f("ix_encounters_spot_id"), "encounters", ["spot_id"], unique=False)
    op.add_column("spots", sa.Column("address", sa.String(length=200), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column("spots", "address")
    op.drop_table("encounters")
