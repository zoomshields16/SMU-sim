from datetime import UTC, date, datetime
from decimal import Decimal

from sqlalchemy import CheckConstraint, ForeignKey, MetaData, Numeric, SmallInteger, String, Text
from sqlalchemy.dialects.mysql import CHAR, TINYINT
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    """Current UTC time without a timezone, because MySQL DATETIME doesn't store one."""
    return datetime.now(UTC).replace(tzinfo=None, microsecond=0)


class Base(DeclarativeBase):
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(table_name)s_%(column_0_name)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "ck": "ck_%(table_name)s_%(constraint_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s",
        }
    )


# Content written by hand and loaded from the spots file.


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(60))

    spots: Mapped[list[Spot]] = relationship(back_populates="category")


class Spot(Base):
    __tablename__ = "spots"

    id: Mapped[int] = mapped_column(primary_key=True)
    number: Mapped[str] = mapped_column(CHAR(3), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    address: Mapped[str | None] = mapped_column(String(200))
    tagline: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    founded: Mapped[int | None] = mapped_column(SmallInteger)
    best_time: Mapped[str | None] = mapped_column(String(100))
    latitude: Mapped[Decimal] = mapped_column(Numeric(9, 6))
    longitude: Mapped[Decimal] = mapped_column(Numeric(9, 6))
    icon: Mapped[str] = mapped_column(String(30))
    image: Mapped[str | None] = mapped_column(String(200))
    active: Mapped[bool] = mapped_column(default=True)

    category: Mapped[Category] = relationship(back_populates="spots")
    facts: Mapped[list[Fact]] = relationship(
        back_populates="spot", cascade="all, delete-orphan", order_by="Fact.sort_order"
    )


class Fact(Base):
    __tablename__ = "facts"

    id: Mapped[int] = mapped_column(primary_key=True)
    spot_id: Mapped[int] = mapped_column(ForeignKey("spots.id"), index=True)
    text: Mapped[str] = mapped_column(String(300))
    sort_order: Mapped[int] = mapped_column(SmallInteger)

    spot: Mapped[Spot] = relationship(back_populates="facts")


class Encounter(Base):
    """A rare find that sometimes appears when a spot's page opens."""

    __tablename__ = "encounters"
    __table_args__ = (CheckConstraint("chance_percent BETWEEN 1 AND 100", name="chance_range"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    spot_id: Mapped[int] = mapped_column(ForeignKey("spots.id"), index=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(60))
    text: Mapped[str] = mapped_column(String(300))
    chance_percent: Mapped[int] = mapped_column(TINYINT)


# Rows created by people using the site.


class Visitor(Base):
    __tablename__ = "visitors"

    id: Mapped[str] = mapped_column(CHAR(36), primary_key=True)
    first_seen: Mapped[datetime] = mapped_column(default=utc_now)
    last_seen: Mapped[datetime] = mapped_column(default=utc_now)


class Rating(Base):
    """The primary key allows one rating per visitor per spot."""

    __tablename__ = "ratings"
    __table_args__ = (CheckConstraint("stars BETWEEN 1 AND 5", name="stars_range"),)

    spot_id: Mapped[int] = mapped_column(ForeignKey("spots.id"), primary_key=True)
    visitor_id: Mapped[str] = mapped_column(ForeignKey("visitors.id"), primary_key=True, index=True)
    stars: Mapped[int] = mapped_column(TINYINT)
    created_at: Mapped[datetime] = mapped_column(default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(default=utc_now, onupdate=utc_now)


class Visit(Base):
    """The primary key allows one visit per visitor per spot per Dallas calendar day."""

    __tablename__ = "visits"

    spot_id: Mapped[int] = mapped_column(ForeignKey("spots.id"), primary_key=True)
    visitor_id: Mapped[str] = mapped_column(ForeignKey("visitors.id"), primary_key=True, index=True)
    visit_date: Mapped[date] = mapped_column(primary_key=True)
