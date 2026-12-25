"""The JSON the API accepts and sends back."""

from pydantic import BaseModel, ConfigDict, Field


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


class RatingIn(BaseModel):
    # strict turns away "5", 5.0 and true, which would otherwise be turned into numbers.
    stars: int = Field(ge=1, le=5, strict=True)


class RatingResult(BaseModel):
    average_rating: float
    rating_count: int
    my_rating: int
