"""Write the spots to a JSON file, so the map preview can show cards without a backend.

Usage:
    python -m app.export_spots
"""

import json
from pathlib import Path

from app.spots_file import SpotsFile, read_spots_file

ROOT = Path(__file__).resolve().parents[2]
SPOTS_FILE = ROOT / "backend" / "data" / "spots.yaml"
OUTPUT_FILE = ROOT / "references" / "mockups" / "v2-3d-topdown" / "spots.json"


def export(spots_file: SpotsFile) -> list[dict]:
    names = {category.slug: category.name for category in spots_file.categories}
    return [
        {
            **spot.model_dump(mode="json", exclude={"category", "image"}),
            "latitude": float(spot.latitude),
            "longitude": float(spot.longitude),
            "category": {"slug": spot.category, "name": names[spot.category]},
        }
        for spot in spots_file.spots
    ]


def main() -> None:
    spots = export(read_spots_file(SPOTS_FILE))
    OUTPUT_FILE.write_text(json.dumps(spots, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(spots)} spots to {OUTPUT_FILE.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
