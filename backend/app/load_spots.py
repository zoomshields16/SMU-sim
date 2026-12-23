"""Load data/spots.yaml into the database: python -m app.load_spots"""

import argparse
import sys
from dataclasses import dataclass, field
from pathlib import Path

import yaml
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import get_engine
from app.models import Category, Encounter, Fact, Spot
from app.spots_file import SpotEntry, SpotsFile, read_spots_file

DEFAULT_FILE = Path(__file__).parent.parent / "data" / "spots.yaml"


@dataclass
class Summary:
    added: list[str] = field(default_factory=list)
    updated: list[str] = field(default_factory=list)
    deactivated: list[str] = field(default_factory=list)

    def __str__(self) -> str:
        parts = {"Added": self.added, "Updated": self.updated, "Deactivated": self.deactivated}
        return "\n".join(
            f"{label}: {len(numbers)}" + (f" ({', '.join(numbers)})" if numbers else "")
            for label, numbers in parts.items()
        )


def load_spots(session: Session, data: SpotsFile) -> Summary:
    """Make the content tables match the file. The caller commits.

    Ratings and visits are never touched. A spot missing from the file is hidden, not deleted.
    """
    summary = Summary()
    categories = _load_categories(session, data)
    spots = {spot.number: spot for spot in session.scalars(select(Spot))}

    for entry in data.spots:
        spot = spots.get(entry.number)
        if spot is None:
            spot = Spot(number=entry.number)
            session.add(spot)
            summary.added.append(entry.number)
            _update_spot(spot, entry, categories)
        else:
            _update_spot(spot, entry, categories)
            if session.is_modified(spot):
                summary.updated.append(entry.number)
        spots[entry.number] = spot
    session.flush()

    for number in _load_encounters(session, data, spots):
        if number not in summary.added and number not in summary.updated:
            summary.updated.append(number)

    in_file = {entry.number for entry in data.spots}
    for number, spot in spots.items():
        if number not in in_file and spot.active:
            spot.active = False
            summary.deactivated.append(number)

    session.flush()
    _delete_unused_categories(session, data)
    return summary


def _load_categories(session: Session, data: SpotsFile) -> dict[str, Category]:
    categories = {category.slug: category for category in session.scalars(select(Category))}
    for entry in data.categories:
        category = categories.setdefault(entry.slug, Category(slug=entry.slug))
        category.name = entry.name
        session.add(category)
    session.flush()
    return categories


def _delete_unused_categories(session: Session, data: SpotsFile) -> None:
    """Delete categories that left the file, unless a hidden spot still uses one."""
    in_file = [category.slug for category in data.categories]
    in_use = select(Spot.category_id)
    session.execute(
        delete(Category).where(Category.slug.not_in(in_file), Category.id.not_in(in_use))
    )


def _update_spot(spot: Spot, entry: SpotEntry, categories: dict[str, Category]) -> None:
    # Read the facts first. Loading them later would save the changes below early,
    # and the summary would miss them.
    current_facts = [fact.text for fact in spot.facts]

    for name, value in entry.model_dump(exclude={"category", "facts", "encounters"}).items():
        setattr(spot, name, value)
    spot.category_id = categories[entry.category].id
    spot.active = True
    if current_facts != entry.facts:
        spot.facts = [Fact(text=text, sort_order=i) for i, text in enumerate(entry.facts, start=1)]


def _load_encounters(session: Session, data: SpotsFile, spots: dict[str, Spot]) -> list[str]:
    """Match encounters by slug and return the numbers of the spots that changed."""
    changed = []
    leftover = {encounter.slug: encounter for encounter in session.scalars(select(Encounter))}
    numbers = {spot.id: number for number, spot in spots.items()}

    for spot_entry in data.spots:
        for entry in spot_entry.encounters:
            encounter = leftover.pop(entry.slug, None) or Encounter()
            for name, value in entry.model_dump().items():
                setattr(encounter, name, value)
            encounter.spot_id = spots[spot_entry.number].id
            session.add(encounter)
            if session.is_modified(encounter):
                changed.append(spot_entry.number)

    # Hidden spots keep their encounters, the same way they keep their facts.
    in_file = {entry.number for entry in data.spots}
    for encounter in leftover.values():
        number = numbers[encounter.spot_id]
        if number in in_file:
            changed.append(number)
            session.delete(encounter)
    return changed


def main() -> int:
    parser = argparse.ArgumentParser(description="Load the spots file into the database.")
    parser.add_argument("--file", type=Path, default=DEFAULT_FILE)
    path = parser.parse_args().file

    try:
        data = read_spots_file(path)
    except (OSError, yaml.YAMLError, ValidationError) as error:
        print(f"Nothing was loaded. Problem with {path}:\n{error}", file=sys.stderr)
        return 1

    with Session(get_engine()) as session, session.begin():
        summary = load_spots(session, data)
    print(summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
