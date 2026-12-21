from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, inspect


def test_migrations_match_the_models(engine: Engine, alembic_config: Config):
    command.check(alembic_config)


def test_migrations_can_be_undone_and_reapplied(engine: Engine, alembic_config: Config):
    command.downgrade(alembic_config, "base")
    assert inspect(engine).get_table_names() == ["alembic_version"]

    command.upgrade(alembic_config, "head")
    assert "spots" in inspect(engine).get_table_names()
