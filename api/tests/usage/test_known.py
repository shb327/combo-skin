"""Spec 041, criterion 19: which targets the API knows."""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.catalog.importer import import_snapshot
from combo_api.usage.collector import known
from tests.combos.conftest import ORDER, SNAPSHOT
from tests.combos.support import create, logged_in

pytestmark = [pytest.mark.anyio, pytest.mark.usefixtures("admin")]


async def test_the_catalog_and_the_combos(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    await import_snapshot(db_session, SNAPSHOT, ORDER)
    combo = await create(admin_client, await logged_in(admin_client))
    found = await known(db_session)
    assert "glove/sport/vice" in found.finishes
    assert "knife/karambit/vanilla" in found.finishes
    assert "knife/sport/vice" not in found.finishes
    assert found.combos == {combo["id"]}
    assert "5404" in found.agents
