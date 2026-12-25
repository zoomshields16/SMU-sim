"""The JSON the API sends back."""

from pydantic import BaseModel, ConfigDict


class ReadModel(BaseModel):
    # Lets these be filled straight from database rows.
    model_config = ConfigDict(from_attributes=True)


class CategoryOut(ReadModel):
    slug: str
    name: str


class EncounterOut(ReadModel):
    slug: str
    name: str
    text: str
    chance_percent: int


class SpotSummary(ReadModel):
    """What the map needs to place a badge."""

    number: str
    name: str
    category: CategoryOut
    icon: str
    latitude: float
    longitude: float
    average_rating: float | None
    rating_count: int


class SpotDetail(SpotSummary):
    """The whole card."""

    address: str | None
    tagline: str
    description: str
    founded: int | None
    best_time: str | None
    image: str | None
    facts: list[str]
    encounters: list[EncounterOut]
    visit_count: int
    my_rating: int | None
