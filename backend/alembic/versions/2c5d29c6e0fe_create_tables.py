"""create tables

Revision ID: 2c5d29c6e0fe
Revises:
Create Date: 2026-12-21 16:25:42.477275

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import mysql

# revision identifiers, used by Alembic.
revision: str = "2c5d29c6e0fe"
down_revision: str | Sequence[str] | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "categories",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("slug", sa.String(length=40), nullable=False),
        sa.Column("name", sa.String(length=60), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug", name=op.f("uq_categories_slug")),
    )
    op.create_table(
        "visitors",
        sa.Column("id", mysql.CHAR(length=36), nullable=False),
        sa.Column("first_seen", sa.DateTime(), nullable=False),
        sa.Column("last_seen", sa.DateTime(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "spots",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("number", mysql.CHAR(length=3), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=False),
        sa.Column("tagline", sa.String(length=160), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("founded", sa.SmallInteger(), nullable=True),
        sa.Column("best_time", sa.String(length=100), nullable=True),
        sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=False),
        sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=False),
        sa.Column("icon", sa.String(length=30), nullable=False),
        sa.Column("image", sa.String(length=200), nullable=True),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.ForeignKeyConstraint(
            ["category_id"], ["categories.id"], name=op.f("fk_spots_category_id")
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("number", name=op.f("uq_spots_number")),
    )
    op.create_index(op.f("ix_spots_category_id"), "spots", ["category_id"], unique=False)
    op.create_table(
        "facts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("spot_id", sa.Integer(), nullable=False),
        sa.Column("text", sa.String(length=300), nullable=False),
        sa.Column("sort_order", sa.SmallInteger(), nullable=False),
        sa.ForeignKeyConstraint(["spot_id"], ["spots.id"], name=op.f("fk_facts_spot_id")),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_facts_spot_id"), "facts", ["spot_id"], unique=False)
    op.create_table(
        "ratings",
        sa.Column("spot_id", sa.Integer(), nullable=False),
        sa.Column("visitor_id", mysql.CHAR(length=36), nullable=False),
        sa.Column("stars", mysql.TINYINT(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("stars BETWEEN 1 AND 5", name=op.f("ck_ratings_stars_range")),
        sa.ForeignKeyConstraint(["spot_id"], ["spots.id"], name=op.f("fk_ratings_spot_id")),
        sa.ForeignKeyConstraint(
            ["visitor_id"], ["visitors.id"], name=op.f("fk_ratings_visitor_id")
        ),
        sa.PrimaryKeyConstraint("spot_id", "visitor_id"),
    )
    op.create_index(op.f("ix_ratings_visitor_id"), "ratings", ["visitor_id"], unique=False)
    op.create_table(
        "visits",
        sa.Column("spot_id", sa.Integer(), nullable=False),
        sa.Column("visitor_id", mysql.CHAR(length=36), nullable=False),
        sa.Column("visit_date", sa.Date(), nullable=False),
        sa.ForeignKeyConstraint(["spot_id"], ["spots.id"], name=op.f("fk_visits_spot_id")),
        sa.ForeignKeyConstraint(["visitor_id"], ["visitors.id"], name=op.f("fk_visits_visitor_id")),
        sa.PrimaryKeyConstraint("spot_id", "visitor_id", "visit_date"),
    )
    op.create_index(op.f("ix_visits_visitor_id"), "visits", ["visitor_id"], unique=False)


def downgrade() -> None:
    """Downgrade schema."""
    # Dropping a table drops its indexes. MySQL refuses to drop them separately
    # while a foreign key uses them.
    op.drop_table("visits")
    op.drop_table("ratings")
    op.drop_table("facts")
    op.drop_table("spots")
    op.drop_table("visitors")
    op.drop_table("categories")
