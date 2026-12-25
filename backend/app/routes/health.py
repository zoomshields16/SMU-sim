from fastapi import APIRouter
from sqlalchemy import text

from app.dependencies import SessionDep

router = APIRouter(tags=["health"])


@router.get("/health", responses={503: {}})
def health(session: SessionDep) -> dict[str, str]:
    """Says ok only if the API can also reach the database. If it can't, main.py sends a 503."""
    session.execute(text("SELECT 1"))
    return {"status": "ok"}
