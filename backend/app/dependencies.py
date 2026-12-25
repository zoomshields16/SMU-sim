"""Values that routes ask FastAPI to supply."""

from typing import Annotated
from uuid import UUID

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.db import get_session

SessionDep = Annotated[Session, Depends(get_session)]


def optional_visitor_id(x_visitor_id: Annotated[str | None, Header()] = None) -> str | None:
    """The visitor's ID, or None if it's missing or isn't a real UUID."""
    try:
        return str(UUID(x_visitor_id)) if x_visitor_id else None
    except ValueError:
        return None


OptionalVisitorId = Annotated[str | None, Depends(optional_visitor_id)]
