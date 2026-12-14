"""Spec 039, criterion 19: migration 0010 on a database of spec 038."""

from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import Engine, create_engine, text

from combo_api.settings import Settings

REPORTS = text(
    """
    INSERT INTO submissions (id, kind, body, contact, details, received_at, collected_at, done_at)
    VALUES
      ('00000000-0000-4000-8000-000000000001', 'bug', 'New', NULL, '{"browser": "x"}',
       '2026-12-14 10:00Z', '2026-12-14 10:05Z', NULL),
      ('00000000-0000-4000-8000-000000000002', 'bug', 'Done', 'someone', '{"browser": "y"}',
       '2026-12-14 11:00Z', '2026-12-14 11:05Z', '2026-12-14 12:00Z')
    """
)
COLUMNS = "id, kind, body, contact, details, received_at, collected_at, done_at"
ROWS = text(f"SELECT {COLUMNS} FROM submissions ORDER BY id")  # noqa: S608
COMBO = text(
    """
    INSERT INTO submissions (id, kind, body, details, received_at, collected_at)
    VALUES ('00000000-0000-4000-8000-000000000003', 'combo', '', '{}', now(), now())
    """
)


@pytest.fixture
def database(test_settings: Settings, migrations: Config) -> Iterator[Engine]:
    engine = create_engine(test_settings.database_url())
    empty = text("DELETE FROM submissions")
    with engine.begin() as connection:
        connection.execute(empty)
    yield engine
    with engine.begin() as connection:
        connection.execute(empty)
    engine.dispose()


def test_reports_stay_as_they_are(database: Engine, migrations: Config) -> None:
    command.downgrade(migrations, "0009")
    with database.begin() as connection:
        connection.execute(REPORTS)
        before = connection.execute(ROWS).all()
    command.upgrade(migrations, "0010")
    with database.begin() as connection:
        assert connection.execute(ROWS).all() == before
        started = connection.scalars(text("SELECT started_at FROM submissions")).all()
        assert started == [None, None]
        connection.execute(COMBO)
    # A suggestion is never deleted to go back.
    with pytest.raises(RuntimeError, match="suggested combos"):
        command.downgrade(migrations, "0009")
    with database.begin() as connection:
        assert len(connection.execute(ROWS).all()) == 3
        connection.execute(text("DELETE FROM submissions WHERE kind = 'combo'"))
    command.downgrade(migrations, "0009")
    with database.begin() as connection:
        assert connection.execute(ROWS).all() == before
