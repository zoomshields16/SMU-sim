from fastapi import APIRouter, HTTPException

from app.dependencies import OptionalVisitorId, SessionDep
from app.schemas import CategoryOut, SpotDetail, SpotSummary
from app.services import spots

router = APIRouter(tags=["spots"])


@router.get("/spots", response_model=list[SpotSummary])
def list_spots(session: SessionDep):
    """Every spot on the map, with just enough to place its badge."""
    return spots.list_spots(session)


@router.get("/spots/{number}", response_model=SpotDetail, responses={404: {}})
def get_spot(number: str, session: SessionDep, visitor_id: OptionalVisitorId):
    """One spot's whole card. Send X-Visitor-Id to include that visitor's own rating."""
    spot = spots.get_spot(session, number, visitor_id)
    if spot is None:
        raise HTTPException(404, "Spot not found")
    return spot


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(session: SessionDep):
    return spots.list_categories(session)
