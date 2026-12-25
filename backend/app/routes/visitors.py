from fastapi import APIRouter, Depends, HTTPException

from app.dependencies import SessionDep, VisitorId
from app.rate_limit import rating_limit, visit_limit
from app.schemas import RatingIn, RatingResult
from app.services import visitors

router = APIRouter(tags=["visits and ratings"])


@router.post(
    "/spots/{number}/visit",
    status_code=204,
    dependencies=[Depends(visit_limit)],
    responses={400: {}, 404: {}, 429: {}},
)
def record_visit(number: str, session: SessionDep, visitor_id: VisitorId) -> None:
    """Call this when a card opens. Counts once per visitor per spot per day in Dallas."""
    if not visitors.record_visit(session, number, visitor_id):
        raise HTTPException(404, "Spot not found")


@router.put(
    "/spots/{number}/rating",
    response_model=RatingResult,
    dependencies=[Depends(rating_limit)],
    responses={400: {}, 404: {}, 429: {}},
)
def rate_spot(number: str, rating: RatingIn, session: SessionDep, visitor_id: VisitorId):
    """Give a spot 1 to 5 stars. Rating it again replaces the old rating."""
    result = visitors.rate_spot(session, number, visitor_id, rating.stars)
    if result is None:
        raise HTTPException(404, "Spot not found")
    return result
