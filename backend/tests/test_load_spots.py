from copy import deepcopy
from uuid import uuid4

import pytest
import yaml
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import load_spots as load_spots_module
from app.load_spots import DEFAULT_FILE, load_spots, main
from app.models import Category, Encounter, Fact, Rating, Spot, Visitor
from app.spots_file import SpotsFile, read_spots_file

CONTENT = {
    "categories": [{"slug": "food", "name": "Food"}],
    "spots": [
        {
            "number": number,
            "name": f"Spot {number}",
            "category": "food",
            "tagline": "A test spot",
            "description": "Only used in tests.",
            "latitude": 32.8372,
            "longitude": -96.7801,
            "icon": "bagel",
            "facts": ["first", "second"],
            "encounters": [
                {"slug": f"bird-{number}", "name": "Bird", "text": "A bird.", "chance_percent": 5}
            ],
        }
        for number in ("901", "902")
    ],
}


@pytest.fixture
def content() -> dict:
    return deepcopy(CONTENT)


def load(session: Session, content: dict):
    summary = load_spots(session, SpotsFile.model_validate(content))
    session.commit()
    session.expire_all()
    return summary


def get_spot(session: Session, number: str) -> Spot:
    return session.scalars(select(Spot).where(Spot.number == number)).one()


def test_the_real_spots_file_loads(session: Session):
    load_spots(session, read_spots_file(DEFAULT_FILE))

    assert get_spot(session, "006").name == "Shug's Bagels"
    timmy = session.scalars(select(Encounter).where(Encounter.slug == "timmy")).one()
    assert timmy.chance_percent == 5


def test_loading_twice_changes_nothing(session: Session, content: dict):
    first = load(session, content)
    fact_ids = session.scalars(select(Fact.id)).all()
    second = load(session, content)

    assert first.added == ["901", "902"]
    assert (second.added, second.updated, second.deactivated) == ([], [], [])
    assert session.scalars(select(Fact.id)).all() == fact_ids


def test_edits_update_the_spot(session: Session, content: dict):
    load(session, content)
    content["spots"][0]["tagline"] = "New line"
    content["spots"][0]["facts"] = ["second", "third"]
    content["spots"][1]["encounters"][0]["chance_percent"] = 10

    summary = load(session, content)

    assert summary.updated == ["901", "902"]
    spot = get_spot(session, "901")
    assert spot.tagline == "New line"
    assert [fact.text for fact in spot.facts] == ["second", "third"]
    bird = session.scalars(select(Encounter).where(Encounter.slug == "bird-902")).one()
    assert bird.chance_percent == 10


def test_changing_only_one_field_counts_as_an_update(session: Session, content: dict):
    load(session, content)
    content["spots"][0]["tagline"] = "New line"

    assert load(session, content).updated == ["901"]


def test_removed_encounter_is_deleted(session: Session, content: dict):
    load(session, content)
    content["spots"][0]["encounters"] = []

    assert load(session, content).updated == ["901"]
    assert session.scalars(select(Encounter.slug)).all() == ["bird-902"]


def test_removed_spot_is_hidden_keeps_ratings_and_can_come_back(session: Session, content: dict):
    load(session, content)
    visitor = Visitor(id=str(uuid4()))
    session.add(visitor)
    session.flush()
    spot_id = get_spot(session, "902").id
    session.add(Rating(spot_id=spot_id, visitor_id=visitor.id, stars=5))
    session.commit()

    removed = content["spots"].pop()
    assert load(session, content).deactivated == ["902"]
    assert get_spot(session, "902").active is False
    assert session.scalars(select(Rating.stars)).all() == [5]

    content["spots"].append(removed)
    assert load(session, content).updated == ["902"]
    assert get_spot(session, "902").active is True
    assert get_spot(session, "902").id == spot_id


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"category": "nope"}, "unknown category"),
        ({"number": "902"}, "spot number used more than once"),
        ({"number": 901}, "valid string"),
        ({"tag_line": "typo"}, "Extra inputs"),
        ({"facts": ["x" * 301]}, "at most 300"),
        ({"latitude": 132.8}, "less than or equal to 90"),
    ],
)
def test_mistakes_in_the_file_are_rejected(content: dict, changes: dict, message: str):
    content["spots"][0].update(changes)

    with pytest.raises(ValidationError, match=message):
        SpotsFile.model_validate(content)


def test_command_stops_before_the_database_when_the_file_is_wrong(tmp_path, monkeypatch, capsys):
    bad_file = tmp_path / "spots.yaml"
    bad_file.write_text("categories: []\nspots: [{number: 1}]\n")
    monkeypatch.setattr("sys.argv", ["load_spots", "--file", str(bad_file)])
    monkeypatch.setattr(load_spots_module, "get_engine", lambda: pytest.fail("used the database"))

    assert main() == 1
    assert "Nothing was loaded" in capsys.readouterr().err


def test_repeated_field_in_the_file_is_rejected(tmp_path):
    path = tmp_path / "spots.yaml"
    path.write_text("categories: []\nspots: []\nspots: []\n")

    with pytest.raises(yaml.YAMLError, match="'spots' appears twice"):
        read_spots_file(path)


def test_unused_category_is_deleted(session: Session, content: dict):
    load(session, content)
    content["categories"] = [{"slug": "restaurants", "name": "Restaurants"}]
    for spot in content["spots"]:
        spot["category"] = "restaurants"
    load(session, content)

    assert session.scalars(select(Category.slug)).all() == ["restaurants"]


def test_category_of_a_hidden_spot_is_kept(session: Session, content: dict):
    load(session, content)
    content["categories"].append({"slug": "landmark", "name": "Landmark"})
    content["spots"][1]["category"] = "landmark"
    load(session, content)
    content["categories"].pop()
    content["spots"].pop()
    load(session, content)

    assert set(session.scalars(select(Category.slug))) == {"food", "landmark"}
