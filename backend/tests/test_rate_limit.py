import os
import subprocess
import sys
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import rate_limit
from app.config import get_settings
from app.models import Category, Visit
from app.rate_limit import HOUR, RateLimit, rating_limit, visit_limit
from tests.helpers import make_spot


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> list[float]:
    """The time the limits see. Change clock[0] to move it."""
    now = [1000.0]
    monkeypatch.setattr(rate_limit, "monotonic", lambda: now[0])
    return now


@pytest.fixture
def spot(session: Session, low_limits: None) -> None:
    session.add(make_spot("906", Category(slug="food", name="Food")))
    session.commit()


def test_limits_leave_room_for_a_campus_sharing_one_connection():
    assert (rating_limit.per_hour, visit_limit.per_hour) == (300, 2000)


@pytest.fixture
def low_limits(monkeypatch: pytest.MonkeyPatch) -> None:
    """Smaller limits, so the tests can reach them quickly."""
    monkeypatch.setattr(rating_limit, "per_hour", 30)
    monkeypatch.setattr(visit_limit, "per_hour", 40)


def rate(client: TestClient, **headers: str):
    """Rate the spot as a brand new visitor each time."""
    headers = {"X-Visitor-Id": str(uuid4())} | {k.replace("_", "-"): v for k, v in headers.items()}
    return client.put("/api/spots/906/rating", json={"stars": 4}, headers=headers)


def test_allows_the_limit_then_waits_for_the_oldest_to_expire(clock: list[float]):
    limit = RateLimit(2)

    assert limit.wait("a") == 0
    clock[0] += 600
    assert limit.wait("a") == 0
    assert limit.wait("a") == HOUR - 600
    assert limit.wait("b") == 0

    clock[0] += HOUR - 600
    assert limit.wait("a") == 0
    assert limit.wait("a") == 600


def test_forgets_connections_that_have_gone_quiet(clock: list[float]):
    limit = RateLimit(2)
    for n in range(50):
        limit.wait(str(n))

    clock[0] += HOUR
    limit.wait("new")

    assert list(limit.hits) == ["new"]


def test_ratings_stop_at_the_limit_even_with_new_visitor_ids(
    client: TestClient, spot: None, clock: list[float]
):
    assert {rate(client).status_code for _ in range(30)} == {200}

    response = rate(client)

    assert response.status_code == 429
    assert response.json() == {"detail": "Too many requests. Try again later."}
    assert response.headers["retry-after"] == str(HOUR)
    assert client.get("/api/spots/906").json()["rating_count"] == 30
    clock[0] += HOUR
    assert rate(client).status_code == 200


def test_visits_stop_at_the_limit_and_are_counted_apart_from_ratings(
    client: TestClient, session: Session, spot: None, clock: list[float]
):
    def visit() -> int:
        headers = {"X-Visitor-Id": str(uuid4())}
        return client.post("/api/spots/906/visit", headers=headers).status_code

    assert {visit() for _ in range(40)} == {204}
    assert visit() == 429
    assert session.scalar(select(func.count()).select_from(Visit)) == 40
    assert rate(client).status_code == 200
    assert client.get("/api/spots").status_code == 200


def test_a_made_up_ip_header_is_ignored_without_a_proxy(client: TestClient, spot: None):
    codes = [rate(client, X_Real_IP=f"203.0.113.{n}").status_code for n in range(31)]

    assert codes[-1] == 429


def test_behind_a_proxy_each_real_ip_has_its_own_limit(
    client: TestClient, spot: None, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "trusted_proxy_header", "X-Real-IP")
    for _ in range(30):
        rate(client, X_Real_IP="203.0.113.1")

    assert rate(client, X_Real_IP="203.0.113.1").status_code == 429
    assert rate(client, X_Real_IP="203.0.113.2").status_code == 200


def test_a_second_copy_of_the_proxy_header_does_not_dodge_the_limit(
    client: TestClient, spot: None, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "trusted_proxy_header", "X-Forwarded-For")

    def rate_as(fake_ip: str) -> int:
        # The visitor's own header comes first, and the proxy adds the real one after it.
        headers = [
            ("X-Visitor-Id", str(uuid4())),
            ("X-Forwarded-For", fake_ip),
            ("X-Forwarded-For", "203.0.113.1"),
        ]
        return client.put("/api/spots/906/rating", json={"stars": 1}, headers=headers).status_code

    codes = [rate_as(f"198.51.100.{n}") for n in range(31)]

    assert codes[-1] == 429


@pytest.mark.parametrize(
    ("setting", "headers"),
    [("X-Real-IP", {}), ("", {"X_Forwarded_For": "203.0.113.1"})],
)
def test_a_wrong_proxy_setting_is_logged_once_without_any_ip(
    client: TestClient, spot: None, monkeypatch, caplog, setting: str, headers: dict
):
    monkeypatch.setattr(get_settings(), "trusted_proxy_header", setting)
    rate_limit.warn_about_proxy.cache_clear()

    rate(client, **headers)
    rate(client, **headers)

    messages = [r.getMessage() for r in caplog.records if r.name == "app.rate_limit"]
    assert len(messages) == 1
    assert "TRUSTED_PROXY_HEADER" in messages[0]
    assert "203.0.113.1" not in messages[0]


@pytest.mark.parametrize(
    ("value", "key"),
    [
        ("203.0.113.1", "203.0.113.1"),
        # Only the last address was added by our proxy. The visitor can invent the others.
        ("1.2.3.4, 203.0.113.1", "203.0.113.1"),
        # One home gets a whole IPv6 /64, so its addresses share a limit.
        ("2001:db8:1:2::5", "2001:db8:1:2::/64"),
        ("2001:db8:1:2:ffff::9", "2001:db8:1:2::/64"),
        ("::ffff:203.0.113.1", "203.0.113.1"),
        # Some proxies add the port, which changes with every new connection.
        ("203.0.113.1:51234", "203.0.113.1"),
        ("[2001:db8:1:2::5]:443", "2001:db8:1:2::/64"),
        ("nonsense", None),
        ("", None),
    ],
)
def test_connection_names(value: str, key: str | None):
    assert rate_limit.connection_key(value) == key


def test_junk_in_the_proxy_header_does_not_dodge_the_limit(
    client: TestClient, spot: None, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setattr(get_settings(), "trusted_proxy_header", "X-Real-IP")

    codes = [rate(client, X_Real_IP=f"junk-{n}").status_code for n in range(31)]

    assert codes[-1] == 429


def test_warns_at_startup_when_no_website_is_allowed():
    def start(origins: str) -> str:
        return subprocess.run(
            [sys.executable, "-c", "import app.main"],
            env=os.environ | {"ALLOWED_ORIGINS": origins},
            capture_output=True,
            text=True,
            check=True,
        ).stderr

    assert "ALLOWED_ORIGINS" in start("")
    assert start("http://localhost:8765") == ""


def test_the_api_starts_on_a_server_without_timezone_files():
    # An empty PYTHONTZPATH hides the computer's own timezone files.
    result = subprocess.run(
        [sys.executable, "-c", "import app.main"],
        env=os.environ | {"PYTHONTZPATH": ""},
        capture_output=True,
        text=True,
    )

    assert result.returncode == 0, result.stderr[-300:]
