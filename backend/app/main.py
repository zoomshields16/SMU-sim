from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routes import health, spots

app = FastAPI(title="SMU-sim API")

# Browsers only let a website call this API if its address is on this list.
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().origins,
    allow_methods=["GET"],
    allow_headers=["X-Visitor-Id"],
)

app.include_router(health.router, prefix="/api")
app.include_router(spots.router, prefix="/api")
