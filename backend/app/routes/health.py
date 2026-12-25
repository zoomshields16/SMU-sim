from fastapi import APIRouter, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.dependencies import SessionDep

router = APIRouter(tags=["health"])


@router.get("/health", responses={503: {}})
def health(session: SessionDep) -> dict[str, str]:
    """Says ok only if the API can also reach the database."""
    try:
        session.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        raise HTTPException(503, "Database unavailable") from error
    return {"status": "ok"}
