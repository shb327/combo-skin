"""Spec 039, criteria 16, 20, 21, 23 and 29 (the API's side): the admin routes for suggestions."""

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.catalog.importer import import_snapshot
from combo_api.catalog.models import Finish
from combo_api.submissions.models import RemovedSubmission, Submission
from tests.combos.conftest import ORDER, SNAPSHOT
from tests.combos.support import create, finish_id, logged_in, retire_finish
from tests.submissions.support import GLOVES, KNIFE, row, suggestion

pytestmark = [pytest.mark.anyio, pytest.mark.usefixtures("committed", "admin")]

NOW = datetime.now(UTC)
KIMONO = {"type": "specialist", "finish": "crimson-kimono"}
RUBY = {"type": "karambit", "finish": "doppler-ruby"}
MISSING = (404, {"detail": "suggestion_not_found"})


def ago(hours: float) -> datetime:
    return NOW - timedelta(hours=hours)


@pytest.fixture
async def db(db_session: AsyncSession) -> AsyncSession:
    await import_snapshot(db_session, SNAPSHOT, ORDER)
    return db_session


async def add(db: AsyncSession, *rows: Submission) -> None:
    db.add_all(rows)
    await db.commit()


async def listed(client: AsyncClient, **params: Any) -> dict[str, Any]:
    response = await client.get("/admin/suggestions", params=params)
    assert response.status_code == 200, response.text
    found: dict[str, Any] = response.json()
    return found


async def pairs(client: AsyncClient, **params: Any) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = (await listed(client, **params))["pairs"]
    return found


def ids(pair: dict[str, Any]) -> list[str]:
    return [message["id"] for message in pair["messages"]]


async def resolve(
    client: AsyncClient, headers: dict[str, str], *which: Any, resolved: bool = True
) -> int:
    body = {"ids": [str(one) for one in which], "resolved": resolved}
    response = await client.post("/admin/suggestions/resolve", json=body, headers=headers)
    assert response.status_code == 200, response.text
    changed: int = response.json()["changed"]
    return changed


async def test_one_entry_for_a_pair(admin_client: AsyncClient, db: AsyncSession) -> None:
    newest = suggestion(body="<b>one</b>\ntwo", contact="someone", received_at=ago(1))
    other = suggestion(KIMONO, RUBY, received_at=ago(2))
    first = suggestion(body="", received_at=ago(3))
    await add(db, first, other, newest, row())
    await logged_in(admin_client)
    found = await listed(admin_client)
    assert found["more"] is False
    pair, second = found["pairs"]
    assert pair["gloves"]["type_slug"] == "sport"
    assert pair["gloves"]["finish_slug"] == "vice"
    item = pair["gloves"]["item"]
    assert (item["type_name"], item["display_name"], item["active"]) == (
        "Sport Gloves",
        "Vice",
        True,
    )
    assert "/catalog/" in item["image_url"]
    assert item["fallback_image_url"].startswith("https://")
    assert pair["knife"]["item"]["display_name"] == "Doppler (Phase 2)"
    assert (pair["combo"], pair["count"]) == (None, 2)
    assert pair["newest"] == {
        "id": str(newest.id),
        "received_at": newest.received_at.isoformat().replace("+00:00", "Z"),
    }
    assert pair["messages"] == [
        {
            "id": str(newest.id),
            "description": "<b>one</b>\ntwo",
            "contact": "someone",
            "received_at": newest.received_at.isoformat().replace("+00:00", "Z"),
            "resolved_at": None,
        },
        {
            "id": str(first.id),
            "description": None,
            "contact": None,
            "received_at": first.received_at.isoformat().replace("+00:00", "Z"),
            "resolved_at": None,
        },
    ]
    assert ids(second) == [str(other.id)]


async def test_resolving_covers_what_was_shown(admin_client: AsyncClient, db: AsyncSession) -> None:
    await add(db, suggestion(received_at=ago(3)), suggestion(received_at=ago(2)))
    headers = await logged_in(admin_client)
    [pair] = await pairs(admin_client)
    late = suggestion(received_at=ago(1))
    await add(db, late)
    assert await resolve(admin_client, headers, *ids(pair)) == 2
    [pair] = await pairs(admin_client)
    assert pair["count"] == 3
    # The new one first, and the earlier ones still there.
    assert [one["resolved_at"] is None for one in pair["messages"]] == [True, False, False]
    assert ids(pair)[0] == str(late.id)
    assert await pairs(admin_client, status="resolved") == []

    await resolve(admin_client, headers, late.id)
    assert await pairs(admin_client) == []
    [pair] = await pairs(admin_client, status="resolved")
    assert len(await pairs(admin_client, status="all")) == 1

    # Resolved twice keeps the first date, so it's kept no longer.
    before = {one["id"]: one["resolved_at"] for one in pair["messages"]}
    assert await resolve(admin_client, headers, *ids(pair)) == 0
    [pair] = await pairs(admin_client, status="resolved")
    assert {one["id"]: one["resolved_at"] for one in pair["messages"]} == before

    # Sent again: new, with everything before.
    await add(db, suggestion(received_at=ago(0)))
    [pair] = await pairs(admin_client)
    assert pair["count"] == 4

    assert await resolve(admin_client, headers, *ids(pair), resolved=False) == 3
    [pair] = await pairs(admin_client)
    assert all(one["resolved_at"] is None for one in pair["messages"])


async def test_resolving_leaves_other_kinds_and_shapes_alone(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    report = row()
    await add(db, report)
    headers = await logged_in(admin_client)
    assert await resolve(admin_client, headers, report.id, uuid.uuid4()) == 0
    await db.refresh(report)
    assert report.done_at is None
    many = [str(uuid.uuid4()) for _ in range(51)]
    for body in (
        {},
        {"ids": [], "resolved": True},
        {"ids": many, "resolved": True},
        {"ids": ["x"], "resolved": True},
        {"ids": many[:1], "resolved": "yes"},
        {"ids": many[:1]},
        {"ids": many[:1], "resolved": True, "x": 1},
    ):
        response = await admin_client.post("/admin/suggestions/resolve", json=body, headers=headers)
        assert response.status_code == 422, body


async def test_the_owner_s_combo(admin_client: AsyncClient, db: AsyncSession) -> None:
    await add(db, suggestion(KIMONO, RUBY), suggestion(received_at=ago(5)))
    headers = await logged_in(admin_client)

    async def combo() -> Any:
        return (await pairs(admin_client))[0]["combo"]

    assert await combo() is None
    made = await create(admin_client, headers, rating=9.4)
    assert await combo() == {"id": made["id"], "status": "draft", "rating": 9.4}
    # Adding one resolves nothing, and another pair of the same gloves is not it.
    await create(admin_client, headers, knife=("karambit", "fade"))
    assert [pair["combo"] is None for pair in await pairs(admin_client)] == [False, True]
    which = {"ids": [made["id"]]}
    for action, status in (("publish", "published"), ("unpublish", "unpublished")):
        done = await admin_client.post(f"/admin/combos/{action}", json=which, headers=headers)
        assert done.status_code == 200
        assert (await combo())["status"] == status
    stored = (await admin_client.get(f"/admin/combos/{made['id']}")).json()
    gone = await admin_client.delete(
        f"/admin/combos/{made['id']}", params={"version": stored["version"]}, headers=headers
    )
    assert gone.status_code == 204
    assert await combo() is None


async def test_a_pair_the_catalog_does_not_know(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    later = {"type": "sport", "finish": "not-there-yet"}
    await add(
        db,
        suggestion(later, KNIFE, received_at=ago(1)),
        # A knife sent as gloves, and gloves as a knife.
        suggestion(KNIFE, GLOVES, received_at=ago(2)),
        suggestion(GLOVES, KNIFE, received_at=ago(3)),
    )
    await logged_in(admin_client)
    first, swapped, known = await pairs(admin_client)
    assert first["gloves"] == {"type_slug": "sport", "finish_slug": "not-there-yet", "item": None}
    assert first["knife"]["item"]["type_name"] == "Butterfly Knife"
    assert (swapped["gloves"]["item"], swapped["knife"]["item"]) == (None, None)
    assert first["combo"] is swapped["combo"] is None
    assert known["gloves"]["item"] is not None

    vice = await finish_id(db, "glove", "sport", "vice")
    await db.execute(update(Finish).where(Finish.id == vice).values(slug="not-there-yet"))
    first, *_ = await pairs(admin_client)
    assert first["gloves"]["item"]["display_name"] == "Vice"


async def test_a_retired_finish_is_named(admin_client: AsyncClient, db: AsyncSession) -> None:
    await add(db, suggestion())
    await retire_finish(db, "glove", "sport", "vice")
    await logged_in(admin_client)
    [pair] = await pairs(admin_client)
    assert pair["gloves"]["item"]["active"] is False
    assert pair["knife"]["item"]["active"] is True


async def test_the_list_goes_on_after_50_pairs(admin_client: AsyncClient, db: AsyncSession) -> None:
    # All at the same moment: the id decides.
    rows = [
        suggestion(knife={"type": "t", "finish": f"f{n}"}, received_at=ago(1)) for n in range(60)
    ]
    await add(db, *rows, *[suggestion(received_at=ago(2)) for _ in range(3)])
    await logged_in(admin_client)
    first = await listed(admin_client)
    assert (len(first["pairs"]), first["more"]) == (50, True)
    rest = await listed(admin_client, before=first["pairs"][-1]["newest"]["id"])
    assert (len(rest["pairs"]), rest["more"]) == (11, False)
    names = [pair["knife"]["finish_slug"] for pair in first["pairs"] + rest["pairs"]]
    assert len(set(names)) == 61
    for before in (uuid.uuid4(), None):
        if before is None:
            report = row()
            await add(db, report)
            before = report.id
        response = await admin_client.get("/admin/suggestions", params={"before": str(before)})
        assert (response.status_code, response.json()) == MISSING
    assert (await admin_client.get("/admin/suggestions?status=done")).status_code == 422


async def test_at_most_50_messages_of_a_pair_new_ones_first(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    done = [suggestion(received_at=ago(n + 1), done_at=NOW) for n in range(5)]
    new = [suggestion(received_at=ago(n + 10)) for n in range(60)]
    await add(db, *done, *new)
    headers = await logged_in(admin_client)
    [pair] = await pairs(admin_client)
    assert pair["count"] == 65
    assert pair["newest"]["id"] == str(done[0].id)
    assert ids(pair) == [str(one.id) for one in new[:50]]
    await resolve(admin_client, headers, *ids(pair))
    [pair] = await pairs(admin_client)
    assert ids(pair)[:15] == [str(one.id) for one in [*new[50:], *done]]


async def test_delete_one_message(
    admin_client: AsyncClient, db: AsyncSession, caplog: pytest.LogCaptureFixture
) -> None:
    one = suggestion(body="MARK-TEXT", contact="MARK-CONTACT")
    two, report = suggestion(), row()
    await add(db, one, two, report)
    headers = await logged_in(admin_client)
    with caplog.at_level(logging.DEBUG, logger="combo_api"):
        gone = await admin_client.delete(f"/admin/suggestions/{one.id}", headers=headers)
        await resolve(admin_client, headers, two.id)
    assert (gone.status_code, gone.content) == (204, b"")
    assert "MARK" not in caplog.text
    assert str(one.id) in caplog.text
    [kept] = (await db.scalars(select(RemovedSubmission))).all()
    assert kept.id == one.id
    for missing in (one.id, report.id):
        again = await admin_client.delete(f"/admin/suggestions/{missing}", headers=headers)
        assert (again.status_code, again.json()) == MISSING
    [pair] = await pairs(admin_client, status="all")
    assert pair["count"] == 1
    await admin_client.delete(f"/admin/suggestions/{two.id}", headers=headers)
    assert await pairs(admin_client, status="all") == []


async def test_nothing_of_a_suggestion_is_public(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    await add(db, suggestion(KIMONO, RUBY, body="MARK-TEXT"))
    for path in ("/gloves/specialist/crimson-kimono/combos", "/combo-counts"):
        response = await admin_client.get(path)
        assert response.status_code == 200, path
        assert "MARK" not in response.text
        assert "ruby" not in response.text
