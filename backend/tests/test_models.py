from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from app.models import Category, Fact, Rating, Spot, Visit, Visitor


@pytest.fixture
def spot(session: Session) -> Spot:
    spot = Spot(
        number="999",
        name="Test Hall",
        category=Category(slug="test", name="Test"),
        tagline="A test spot",
        description="Only used in tests.",
        latitude=Decimal("32.842000"),
        longitude=Decimal("-96.783000"),
        icon="dome",
    )
    session.add(spot)
    session.commit()
    return spot


@pytest.fixture
def visitor(session: Session) -> Visitor:
    visitor = Visitor(id=str(uuid4()))
    session.add(visitor)
    session.commit()
    return visitor


def test_spot_is_saved_with_facts_in_order(session: Session, spot: Spot):
    spot.facts = [Fact(text="second", sort_order=2), Fact(text="first", sort_order=1)]
    session.commit()
    session.expire_all()

    saved = session.scalars(select(Spot).where(Spot.number == "999")).one()

    assert [fact.text for fact in saved.facts] == ["first", "second"]
    assert saved.longitude == Decimal("-96.783000")
    assert saved.active is True


def test_visitor_cannot_have_two_ratings_for_one_spot(
    session: Session, spot: Spot, visitor: Visitor
):
    ids = {"spot_id": spot.id, "visitor_id": visitor.id}
    session.add(Rating(**ids, stars=4))
    session.commit()
    session.expunge_all()

    session.add(Rating(**ids, stars=5))
    with pytest.raises(IntegrityError):
        session.commit()


@pytest.mark.parametrize("stars", [0, 6])
def test_stars_outside_one_to_five_are_rejected(
    session: Session, spot: Spot, visitor: Visitor, stars: int
):
    session.add(Rating(spot_id=spot.id, visitor_id=visitor.id, stars=stars))
    with pytest.raises(DBAPIError, match="ck_ratings_stars_range"):
        session.commit()


def test_visit_counts_once_per_day(session: Session, spot: Spot, visitor: Visitor):
    ids = {"spot_id": spot.id, "visitor_id": visitor.id}
    session.add(Visit(**ids, visit_date=date(2026, 12, 21)))
    session.add(Visit(**ids, visit_date=date(2026, 12, 22)))
    session.commit()
    assert session.scalar(select(func.count()).select_from(Visit)) == 2
    session.expunge_all()

    session.add(Visit(**ids, visit_date=date(2026, 12, 22)))
    with pytest.raises(IntegrityError):
        session.commit()
