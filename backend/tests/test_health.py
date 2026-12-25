import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.db import get_session
from app.main import app


def test_health_is_ok_when_the_database_answers(client: TestClient):
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


@pytest.mark.parametrize("path", ["/api/health", "/api/spots", "/api/spots/006", "/api/categories"])
def test_database_trouble_is_a_readable_503(client: TestClient, path: str):
    class BrokenSession:
        def execute(self, *args):
            raise OperationalError("SELECT 1", {}, Exception("connection refused"))

        scalar = scalars = execute

    app.dependency_overrides[get_session] = BrokenSession

    response = client.get(path, headers={"Origin": "http://localhost:8765"})

    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}
    # Without this header, the browser hides the error from the map.
    assert response.headers["access-control-allow-origin"] == "http://localhost:8765"
