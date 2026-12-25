# SMU Campus Explorer

An explorable map of the SMU campus that looks like an early-2000s video game.
Click a spot to learn about it.

**Status:** early preview. The map, the API and the database work on your own machine.
It isn't online yet.

## Run the preview

    cd references/mockups/v2-3d-topdown
    python3 -m http.server 8765

Then open http://localhost:8765

For visits and star ratings, also start the database and the API. This needs Docker and
Python 3.15. The first time, from the `backend` folder:

    python3.15 -m venv ../.venv
    source ../.venv/bin/activate
    pip install -e . --group dev
    cp .env.example .env

Then, each time (with the environment active):

    docker compose up -d --wait
    alembic upgrade head
    python -m app.load_spots
    uvicorn app.main:app --no-proxy-headers

The API's own page is at http://127.0.0.1:8000/docs. Without the API, the map still works,
just with no visits or ratings.

The cards come from `backend/data/spots.yaml`. After editing it, update the
database and the preview from the `backend` folder:

    python -m app.load_spots
    python -m app.export_spots

## Built with

- three.js for the 3D map
- OpenStreetMap data (© OpenStreetMap contributors, ODbL)
- FastAPI, SQLAlchemy and MySQL for the backend
