from datetime import date
from decimal import Decimal
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.models import Category, Encounter, Fact, Rating, Spot, Visit, Visitor


def make_spot(number: str, category: Category, **fields) -> Spot:
    values = {
        "name": f"Spot {number}",
        "tagline": "A test spot",
        "description": "Only used in tests.",
        "latitude": Decimal("32.842000"),
        "longitude": Decimal("-96.783000"),
        "icon": "dome",
    }
    return Spot(number=number, category=category, **values | fields)


@pytest.fixture
def food(session: Session) -> Category:
    food = Category(slug="food", name="Food")
    session.add(food)
    session.commit()
    return food


@pytest.fixture
def bagels(session: Session, food: Category) -> Spot:
    spot = make_spot("906", food, name="Bagels", address="1 Test Ln", founded=2020)
    spot.facts = [Fact(text="second", sort_order=2), Fact(text="first", sort_order=1)]
    session.add(spot)
    session.flush()
    session.add(
        Encounter(spot_id=spot.id, slug="pigeon", name="Pigeon", text="Coo.", chance_percent=5)
    )
    session.commit()
    return spot


def add_rating(session: Session, spot: Spot, stars: int) -> str:
    visitor = Visitor(id=str(uuid4()))
    session.add(visitor)
    session.flush()
    session.add(Rating(spot_id=spot.id, visitor_id=visitor.id, stars=stars))
    session.commit()
    return visitor.id


def test_list_has_what_the_map_needs(client: TestClient, bagels: Spot):
    response = client.get("/api/spots")

    assert response.status_code == 200
    assert response.json() == [
        {
            "number": "906",
            "name": "Bagels",
            "category": {"slug": "food", "name": "Food"},
            "icon": "dome",
            "latitude": 32.842,
            "longitude": -96.783,
            "average_rating": None,
            "rating_count": 0,
        }
    ]


def test_list_is_in_order_and_hides_inactive_spots(
    client: TestClient, session: Session, food: Category
):
    session.add_all(
        [make_spot("903", food), make_spot("901", food), make_spot("902", food, active=False)]
    )
    session.commit()

    assert [s["number"] for s in client.get("/api/spots").json()] == ["901", "903"]


def test_ratings_are_averaged_per_spot(
    client: TestClient, session: Session, food: Category, bagels: Spot
):
    other = make_spot("907", food)
    session.add(other)
    session.commit()
    for stars in (5, 4, 4):
        add_rating(session, bagels, stars)
    add_rating(session, other, 1)

    listed = {s["number"]: s for s in client.get("/api/spots").json()}

    assert (listed["906"]["average_rating"], listed["906"]["rating_count"]) == (4.33, 3)
    assert (listed["907"]["average_rating"], listed["907"]["rating_count"]) == (1.0, 1)
    assert client.get("/api/spots/906").json()["average_rating"] == 4.33


def test_list_uses_one_query_however_many_spots_there_are(
    client: TestClient, session: Session, food: Category
):
    session.add_all([make_spot(str(n), food) for n in range(910, 930)])
    session.commit()
    session.expire_all()
    queries = []

    def record(conn, cursor, statement, *args):
        if statement.startswith("SELECT"):
            queries.append(statement)

    connection = session.connection()
    event.listen(connection, "before_cursor_execute", record)
    response = client.get("/api/spots")
    event.remove(connection, "before_cursor_execute", record)

    assert len(response.json()) == 20
    assert len(queries) == 1


def test_detail_has_the_whole_card(client: TestClient, bagels: Spot):
    response = client.get("/api/spots/906")

    assert response.status_code == 200
    assert response.json() == {
        "number": "906",
        "name": "Bagels",
        "category": {"slug": "food", "name": "Food"},
        "icon": "dome",
        "latitude": 32.842,
        "longitude": -96.783,
        "average_rating": None,
        "rating_count": 0,
        "address": "1 Test Ln",
        "tagline": "A test spot",
        "description": "Only used in tests.",
        "founded": 2020,
        "best_time": None,
        "image": None,
        "facts": ["first", "second"],
        "encounters": [{"slug": "pigeon", "name": "Pigeon", "text": "Coo.", "chance_percent": 5}],
        "visit_count": 0,
        "my_rating": None,
    }


def test_detail_counts_visits_without_changing_the_rating_count(
    client: TestClient, session: Session, bagels: Spot
):
    visitor_id = add_rating(session, bagels, 4)
    for day in (1, 2, 3):
        session.add(Visit(spot_id=bagels.id, visitor_id=visitor_id, visit_date=date(2026, 12, day)))
    session.commit()

    body = client.get("/api/spots/906").json()

    assert (body["visit_count"], body["rating_count"]) == (3, 1)


def test_detail_shows_a_visitor_their_own_rating(
    client: TestClient, session: Session, bagels: Spot
):
    mine = add_rating(session, bagels, 5)
    add_rating(session, bagels, 2)

    def my_rating(headers: dict) -> int | None:
        response = client.get("/api/spots/906", headers=headers)
        assert response.status_code == 200
        return response.json()["my_rating"]

    assert my_rating({"X-Visitor-Id": mine}) == 5
    assert my_rating({"X-Visitor-Id": str(uuid4())}) is None
    assert my_rating({"X-Visitor-Id": "not-a-uuid"}) is None
    assert my_rating({}) is None


def test_reading_never_creates_a_visitor(client: TestClient, session: Session, bagels: Spot):
    visitor_id = str(uuid4())

    client.get("/api/spots/906", headers={"X-Visitor-Id": visitor_id})

    assert session.get(Visitor, visitor_id) is None


@pytest.mark.parametrize("number", ["999", "abc", "9060"])
def test_unknown_spot_is_404(client: TestClient, bagels: Spot, number: str):
    response = client.get(f"/api/spots/{number}")

    assert response.status_code == 404
    assert response.json() == {"detail": "Spot not found"}


def test_inactive_spot_is_404(client: TestClient, session: Session, bagels: Spot):
    bagels.active = False
    session.commit()

    assert client.get("/api/spots/906").status_code == 404


def test_categories_are_listed_by_name_without_empty_ones(client: TestClient, session: Session):
    food, arts, hidden = (Category(slug=n.lower(), name=n) for n in ("Food", "Arts", "Hidden"))
    session.add_all(
        [
            make_spot("901", food),
            make_spot("902", food),
            make_spot("903", arts),
            make_spot("904", hidden, active=False),
            Category(slug="empty", name="Empty"),
        ]
    )
    session.commit()

    assert client.get("/api/categories").json() == [
        {"slug": "arts", "name": "Arts"},
        {"slug": "food", "name": "Food"},
    ]


def test_only_allowed_sites_can_call_the_api(client: TestClient):
    def allowed(origin: str) -> str | None:
        response = client.get("/api/categories", headers={"Origin": origin})
        return response.headers.get("access-control-allow-origin")

    assert allowed("http://localhost:8765") == "http://localhost:8765"
    assert allowed("https://example.com") == "https://example.com"
    assert allowed("https://somewhere-else.com") is None
