import json

from app.export_spots import SPOTS_FILE, export
from app.spots_file import read_spots_file


def test_export_keeps_every_spot_and_its_card():
    spots_file = read_spots_file(SPOTS_FILE)

    exported = json.loads(json.dumps(export(spots_file)))

    assert [s["number"] for s in exported] == [s.number for s in spots_file.spots]
    shugs = next(s for s in exported if s["number"] == "006")
    assert shugs["category"] == {"slug": "food", "name": "Food"}
    assert isinstance(shugs["latitude"], float)
    assert [e["slug"] for e in shugs["encounters"]] == ["timmy"]
