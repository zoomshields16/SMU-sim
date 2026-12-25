"""Values that routes ask FastAPI to supply."""

from typing import Annotated
from uuid import UUID

from fastapi import Depends, Header, HTTPException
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


def required_visitor_id(visitor_id: OptionalVisitorId) -> str:
    if visitor_id is None:
        raise HTTPException(400, "X-Visitor-Id must be a UUID")
    return visitor_id


VisitorId = Annotated[str, Depends(required_visitor_id)]
