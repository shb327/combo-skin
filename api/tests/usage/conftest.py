from collections.abc import AsyncIterator

import pytest
from sqlalchemy.ext.asyncio import AsyncEngine

# The admin app, clients and accounts, shared with the admin tests.
from tests.admins.conftest import (  # noqa: F401
    admin,
    admin_client,
    admin_settings,
    app,
    clients,
    fake_clock,
    storage,
)
from tests.submissions.support import clean as clean_submissions
from tests.usage.support import clean


@pytest.fixture
async def committed(engine: AsyncEngine) -> AsyncIterator[AsyncEngine]:
    """The test database without counts or submissions, before and after: the collectors
    commit."""
    for tidy in (clean, clean_submissions):
        await tidy(engine)
    yield engine
    for tidy in (clean, clean_submissions):
        await tidy(engine)
