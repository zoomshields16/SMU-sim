"""Saves what visitors do: opening a spot's card and rating it."""

from datetime import UTC, date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.dialects.mysql import insert
from sqlalchemy.orm import Session

from app.models import Rating, Spot, Visit, Visitor, utc_now
from app.schemas import RatingResult
from app.services.spots import rating_summary

DALLAS = ZoneInfo("America/Chicago")


def current_time() -> datetime:
    return datetime.now(UTC)


def dallas_today() -> date:
    return current_time().astimezone(DALLAS).date()


def record_visit(session: Session, number: str, visitor_id: str) -> bool:
    """Count today's visit, once. False if there's no such spot."""
    spot_id = _active_spot_id(session, number)
    if spot_id is None:
        return False

    _save_visitor(session, visitor_id)
    visit = insert(Visit).values(spot_id=spot_id, visitor_id=visitor_id, visit_date=dallas_today())
    # Already counted today: set a column to itself, which changes nothing.
    session.execute(visit.on_duplicate_key_update(visit_date=Visit.visit_date))
    session.commit()
    return True


def rate_spot(session: Session, number: str, visitor_id: str, stars: int) -> RatingResult | None:
    """Save or replace this visitor's rating. None if there's no such spot."""
    spot_id = _active_spot_id(session, number)
    if spot_id is None:
        return None

    _save_visitor(session, visitor_id)
    now = utc_now()
    rating = insert(Rating).values(
        spot_id=spot_id, visitor_id=visitor_id, stars=stars, created_at=now, updated_at=now
    )
    session.execute(rating.on_duplicate_key_update(stars=stars, updated_at=now))
    # Commit first, so the average also includes ratings other people just saved.
    session.commit()

    average, total = rating_summary(session, spot_id)
    return RatingResult(average_rating=average, rating_count=total, my_rating=stars)


def _active_spot_id(session: Session, number: str) -> int | None:
    return session.scalar(select(Spot.id).where(Spot.number == number, Spot.active))


def _save_visitor(session: Session, visitor_id: str) -> None:
    """Add the visitor the first time, and update when they were last seen after that."""
    now = utc_now()
    visitor = insert(Visitor).values(id=visitor_id, first_seen=now, last_seen=now)
    session.execute(visitor.on_duplicate_key_update(last_seen=now))
