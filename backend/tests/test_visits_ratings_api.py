from datetime import UTC, date, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Category, Rating, Spot, Visit, Visitor
from app.services import visitors
from tests.helpers import make_spot

WRITES = [("POST", "/api/spots/{}/visit", None), ("PUT", "/api/spots/{}/rating", {"stars": 4})]


@pytest.fixture(autouse=True)
def spot(session: Session) -> Spot:
    spot = make_spot("906", Category(slug="food", name="Food"), name="Bagels")
    session.add(spot)
    session.commit()
    return spot


@pytest.fixture
def me() -> dict[str, str]:
    return {"X-Visitor-Id": str(uuid4())}


def count(session: Session, model) -> int:
    return session.scalar(select(func.count()).select_from(model))


def set_time(monkeypatch: pytest.MonkeyPatch, *moment: int) -> None:
    monkeypatch.setattr(visitors, "current_time", lambda: datetime(*moment, tzinfo=UTC))


# Visits


def test_opening_a_card_many_times_in_a_day_counts_once(client: TestClient, me: dict):
    for _ in range(3):
        response = client.post("/api/spots/906/visit", headers=me)
        assert response.status_code == 204
        assert response.content == b""

    assert client.get("/api/spots/906").json()["visit_count"] == 1


def test_each_visitor_counts(client: TestClient):
    for _ in range(2):
        client.post("/api/spots/906/visit", headers={"X-Visitor-Id": str(uuid4())})

    assert client.get("/api/spots/906").json()["visit_count"] == 2


@pytest.mark.parametrize(
    ("before", "after", "days"),
    [
        # Midnight in Dallas is 06:00 UTC in winter and 05:00 UTC in summer.
        ((2026, 12, 26, 5, 59), (2026, 12, 26, 6, 0), [date(2026, 12, 25), date(2026, 12, 26)]),
        ((2026, 7, 2, 4, 59), (2026, 7, 2, 5, 0), [date(2026, 7, 1), date(2026, 7, 2)]),
    ],
)
def test_the_day_changes_at_midnight_in_dallas(
    client: TestClient, session: Session, monkeypatch, me: dict, before, after, days
):
    set_time(monkeypatch, *before)
    client.post("/api/spots/906/visit", headers=me)
    set_time(monkeypatch, *after)
    client.post("/api/spots/906/visit", headers=me)

    assert session.scalars(select(Visit.visit_date).order_by(Visit.visit_date)).all() == days


def test_midnight_in_london_is_still_the_same_day_in_dallas(
    client: TestClient, session: Session, monkeypatch, me: dict
):
    set_time(monkeypatch, 2026, 12, 25, 23, 59)
    client.post("/api/spots/906/visit", headers=me)
    set_time(monkeypatch, 2026, 12, 26, 0, 1)
    client.post("/api/spots/906/visit", headers=me)

    assert count(session, Visit) == 1


# Ratings


def test_rating_returns_the_new_average(client: TestClient, me: dict):
    client.put("/api/spots/906/rating", json={"stars": 3}, headers={"X-Visitor-Id": str(uuid4())})

    response = client.put("/api/spots/906/rating", json={"stars": 5}, headers=me)

    assert response.status_code == 200
    assert response.json() == {"average_rating": 4.0, "rating_count": 2, "my_rating": 5}


def test_rating_again_replaces_the_old_one(client: TestClient, session: Session, me: dict):
    client.put("/api/spots/906/rating", json={"stars": 5}, headers=me)
    long_ago = datetime(2026, 1, 1)
    rating = session.scalars(select(Rating)).one()
    rating.created_at = rating.updated_at = long_ago
    session.commit()

    response = client.put("/api/spots/906/rating", json={"stars": 2}, headers=me)

    assert response.json() == {"average_rating": 2.0, "rating_count": 1, "my_rating": 2}
    assert client.get("/api/spots/906", headers=me).json()["my_rating"] == 2
    session.refresh(rating)
    assert rating.created_at == long_ago
    assert rating.updated_at > long_ago


@pytest.mark.parametrize("stars", [0, 6, -1, 3.5, "5", True, None])
def test_only_whole_stars_from_1_to_5(client: TestClient, session: Session, me: dict, stars):
    response = client.put("/api/spots/906/rating", json={"stars": stars}, headers=me)

    assert response.status_code == 422
    assert count(session, Rating) == 0
    assert count(session, Visitor) == 0


# Both


@pytest.mark.parametrize(("method", "path", "body"), WRITES)
@pytest.mark.parametrize("headers", [{}, {"X-Visitor-Id": ""}, {"X-Visitor-Id": "not-a-uuid"}])
def test_writes_need_a_real_visitor_id(
    client: TestClient, session: Session, method, path, body, headers
):
    response = client.request(method, path.format("906"), json=body, headers=headers)

    assert response.status_code == 400
    assert response.json() == {"detail": "X-Visitor-Id must be a UUID"}
    assert count(session, Visitor) == 0


@pytest.mark.parametrize(("method", "path", "body"), WRITES)
def test_missing_and_inactive_spots_are_404(
    client: TestClient, session: Session, spot: Spot, me: dict, method, path, body
):
    spot.active = False
    session.commit()

    for number in ("906", "999"):
        response = client.request(method, path.format(number), json=body, headers=me)
        assert response.status_code == 404
        assert response.json() == {"detail": "Spot not found"}
    assert count(session, Visitor) == 0


@pytest.mark.parametrize(("method", "path", "body"), WRITES)
def test_writing_again_only_updates_when_the_visitor_was_last_seen(
    client: TestClient, session: Session, me: dict, method, path, body
):
    long_ago = datetime(2026, 1, 1)
    session.add(Visitor(id=me["X-Visitor-Id"], first_seen=long_ago, last_seen=long_ago))
    session.commit()

    client.request(method, path.format("906"), json=body, headers=me)

    visitor = session.scalars(select(Visitor)).one()
    session.refresh(visitor)
    assert visitor.first_seen == long_ago
    assert visitor.last_seen > long_ago


@pytest.mark.parametrize(("method", "path", "body"), WRITES)
def test_the_map_is_allowed_to_write(client: TestClient, method, path, body):
    response = client.options(
        path.format("906"),
        headers={
            "Origin": "http://localhost:8765",
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "content-type,x-visitor-id",
        },
    )

    assert response.status_code == 200
