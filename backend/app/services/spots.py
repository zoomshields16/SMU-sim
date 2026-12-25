"""Reads spots, with their ratings and visits, from the database."""

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session, contains_eager

from app.models import Category, Encounter, Rating, Spot, Visit
from app.schemas import CategoryOut, EncounterOut, SpotDetail, SpotSummary


def list_categories(session: Session) -> list[Category]:
    """Only categories with a spot on the map, so filtering never shows an empty one."""
    return list(
        session.scalars(
            select(Category).where(Category.spots.any(Spot.active)).order_by(Category.name)
        )
    )


def list_spots(session: Session) -> list[SpotSummary]:
    # Work out every spot's rating in the same query, instead of asking once per spot.
    ratings = (
        select(
            Rating.spot_id,
            func.avg(Rating.stars).label("average"),
            func.count().label("total"),
        )
        .group_by(Rating.spot_id)
        .subquery()
    )
    rows = session.execute(
        select(Spot, ratings.c.average, ratings.c.total)
        .join(Spot.category)
        .outerjoin(ratings, ratings.c.spot_id == Spot.id)
        .options(contains_eager(Spot.category))
        .where(Spot.active)
        .order_by(Spot.number)
    )
    return [SpotSummary(**_summary(spot, average, total)) for spot, average, total in rows]


def get_spot(session: Session, number: str, visitor_id: str | None) -> SpotDetail | None:
    spot = session.scalar(select(Spot).where(Spot.number == number, Spot.active))
    if spot is None:
        return None

    average, total = session.execute(
        select(func.avg(Rating.stars), func.count()).where(Rating.spot_id == spot.id)
    ).one()
    visit_count = session.scalar(select(func.count()).where(Visit.spot_id == spot.id))
    encounters = session.scalars(
        select(Encounter).where(Encounter.spot_id == spot.id).order_by(Encounter.id)
    )
    my_rating = session.get(Rating, (spot.id, visitor_id)) if visitor_id else None

    return SpotDetail(
        **_summary(spot, average, total),
        address=spot.address,
        tagline=spot.tagline,
        description=spot.description,
        founded=spot.founded,
        best_time=spot.best_time,
        image=spot.image,
        facts=[fact.text for fact in spot.facts],
        encounters=[EncounterOut.model_validate(encounter) for encounter in encounters],
        visit_count=visit_count,
        my_rating=my_rating.stars if my_rating else None,
    )


def _summary(spot: Spot, average: Decimal | None, total: int | None) -> dict:
    """The fields that the list and the full card share."""
    return {
        "number": spot.number,
        "name": spot.name,
        "category": CategoryOut.model_validate(spot.category),
        "icon": spot.icon,
        "latitude": spot.latitude,
        "longitude": spot.longitude,
        "average_rating": None if average is None else round(average, 2),
        "rating_count": total or 0,
    }
