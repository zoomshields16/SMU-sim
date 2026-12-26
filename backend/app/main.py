import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.config import get_settings
from app.routes import health, spots, visitors

logger = logging.getLogger(__name__)

app = FastAPI(title="SMU-sim API")

# Browsers only let a website call this API if its address is on this list.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().origins,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["X-Visitor-Id"],
)


@app.exception_handler(SQLAlchemyError)
def database_error(request: Request, error: SQLAlchemyError) -> JSONResponse:
    """Tell the map what went wrong, and keep the details in the log."""
    logger.error("Database error on %s", request.url.path, exc_info=error)
    return JSONResponse({"detail": "Database unavailable"}, status_code=503)


if not get_settings().origins:
    logger.warning("ALLOWED_ORIGINS is empty, so browsers will block the map from using this API")

app.include_router(health.router, prefix="/api")
app.include_router(spots.router, prefix="/api")
app.include_router(visitors.router, prefix="/api")
