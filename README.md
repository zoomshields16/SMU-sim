# SMU Campus Explorer

An explorable map of the SMU campus that looks like an early-2000s video game.
Click a spot to learn about it.

**Status:** early preview. The 3D map works; the backend is next.

## Run the preview

    cd references/mockups/v2-3d-topdown
    python3 -m http.server 8765

Then open http://localhost:8765

The cards come from `backend/data/spots.yaml`. After editing it, update the preview
from the `backend` folder:

    python -m app.export_spots

## Built with

- three.js for the 3D map
- OpenStreetMap data (© OpenStreetMap contributors, ODbL)
- Python backend (coming soon)
