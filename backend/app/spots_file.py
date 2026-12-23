"""The shape of data/spots.yaml, checked before anything reaches the database."""

from decimal import Decimal
from pathlib import Path
from typing import Annotated, Self

import yaml
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Slug = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=40)]


def text(max_length: int) -> StringConstraints:
    return StringConstraints(min_length=1, max_length=max_length)


class FileModel(BaseModel):
    # extra="forbid" turns a misspelled field name into an error.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class CategoryEntry(FileModel):
    slug: Slug
    name: Annotated[str, text(60)]


class EncounterEntry(FileModel):
    slug: Slug
    name: Annotated[str, text(60)]
    text: Annotated[str, text(300)]
    chance_percent: int = Field(ge=1, le=100)


class SpotEntry(FileModel):
    number: Annotated[str, StringConstraints(pattern=r"^[0-9]{3}$")]
    name: Annotated[str, text(100)]
    category: Slug
    address: Annotated[str, text(200)] | None = None
    tagline: Annotated[str, text(160)]
    description: Annotated[str, text(5000)]
    founded: int | None = Field(default=None, ge=1800, le=2100)
    best_time: Annotated[str, text(100)] | None = None
    latitude: Decimal = Field(ge=-90, le=90, decimal_places=6)
    longitude: Decimal = Field(ge=-180, le=180, decimal_places=6)
    icon: Annotated[str, text(30)]
    image: Annotated[str, text(200)] | None = None
    facts: list[Annotated[str, text(300)]] = []
    encounters: list[EncounterEntry] = []


class SpotsFile(FileModel):
    categories: list[CategoryEntry]
    spots: list[SpotEntry]

    @model_validator(mode="after")
    def check_references(self) -> Self:
        slugs = [category.slug for category in self.categories]
        for spot in self.spots:
            if spot.category not in slugs:
                raise ValueError(f"spot {spot.number} uses unknown category {spot.category!r}")

        _require_unique("category slug", slugs)
        _require_unique("spot number", [spot.number for spot in self.spots])
        _require_unique("encounter slug", [e.slug for spot in self.spots for e in spot.encounters])
        return self


def _require_unique(label: str, values: list[str]) -> None:
    repeated = sorted({value for value in values if values.count(value) > 1})
    if repeated:
        raise ValueError(f"{label} used more than once: {', '.join(repeated)}")


class _StrictLoader(yaml.SafeLoader):
    """YAML normally keeps the last of two repeated fields. This makes it an error instead."""

    def construct_mapping(self, node: yaml.MappingNode, deep: bool = False) -> dict:
        seen = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=True)
            if key in seen:
                raise yaml.constructor.ConstructorError(
                    None, None, f"{key!r} appears twice in the same entry", key_node.start_mark
                )
            seen.add(key)
        return super().construct_mapping(node, deep)


def read_spots_file(path: Path) -> SpotsFile:
    # _StrictLoader extends SafeLoader, so this is as safe as yaml.safe_load.
    return SpotsFile.model_validate(yaml.load(path.read_text(encoding="utf-8"), _StrictLoader))
