import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "mysql+pymysql://smusim:smusim@127.0.0.1:3306/smusim_test"
)
# Set before the app is imported, so a test can never reach the real database.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["ALLOWED_ORIGINS"] = "http://localhost:8765, https://example.com"


@pytest.fixture(scope="session")
def alembic_config() -> Config:
    # The migration test drops every table, so refuse to run on a real database.
    name = make_url(TEST_DATABASE_URL).database or ""
    if not name.endswith("_test"):
        pytest.exit(f"Test database name must end in _test, got {name!r}", returncode=1)

    config = Config(Path(__file__).parent.parent / "alembic.ini")
    config.attributes["database_url"] = TEST_DATABASE_URL
    return config


@pytest.fixture(scope="session")
def engine(alembic_config: Config) -> Iterator[Engine]:
    command.upgrade(alembic_config, "head")
    engine = create_engine(TEST_DATABASE_URL)
    yield engine
    engine.dispose()


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    """A session whose changes are rolled back after each test, even if it commits."""
    with engine.connect() as connection:
        transaction = connection.begin()
        with Session(connection, join_transaction_mode="create_savepoint") as session:
            yield session
        transaction.rollback()


@pytest.fixture
def client(session: Session) -> Iterator[TestClient]:
    """Calls the API using the test's own session, so it sees rows the test has added."""
    from app.db import get_session
    from app.main import app
    from app.rate_limit import rating_limit, visit_limit

    app.dependency_overrides[get_session] = lambda: session
    rating_limit.hits.clear()
    visit_limit.hits.clear()
    yield TestClient(app)
    app.dependency_overrides.clear()
