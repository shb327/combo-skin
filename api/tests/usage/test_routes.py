"""Spec 041, criteria 19 and 21: the numbers of the Stats page."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.catalog.importer import import_snapshot
from combo_api.combos.models import Combo
from combo_api.usage.models import UsageCollection, UsageCount
from tests.combos.conftest import ORDER, SNAPSHOT
from tests.combos.support import create, logged_in
from tests.usage.support import FakeCounts, before, counted, day_row

pytestmark = [pytest.mark.anyio, pytest.mark.usefixtures("committed", "admin")]

NOW = datetime(2026, 12, 24, 15, 5, tzinfo=UTC)
TODAY = NOW.date()
VICE = ("sport", "vice")
KIMONO = ("specialist", "crimson-kimono")
RUBY = ("karambit", "doppler-ruby")
FADE = ("karambit", "fade")


@pytest.fixture(autouse=True)
def today(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("combo_api.usage.routes.today", lambda: TODAY)


@pytest.fixture
async def db(db_session: AsyncSession) -> AsyncSession:
    await import_snapshot(db_session, SNAPSHOT, ORDER)
    return db_session


async def add(db: AsyncSession, *rows: Any) -> None:
    db.add_all(rows)
    await db.commit()


async def stats(client: AsyncClient, which: str = "30") -> dict[str, Any]:
    response = await client.get("/admin/stats", params={"range": which})
    assert response.status_code == 200, response.text
    found: dict[str, Any] = response.json()
    return found


async def test_only_an_admin(client: AsyncClient) -> None:
    assert (await client.get("/admin/stats")).status_code == 401
    assert (await client.post("/admin/stats/collect")).status_code in (401, 403)


async def test_nothing_counted_yet(admin_client: AsyncClient, db: AsyncSession) -> None:
    await logged_in(admin_client)
    found = await stats(admin_client, "all")
    assert found["days"] == []
    assert set(found["totals"].values()) == {0}
    assert found["combos"] == {"by_views": [], "by_3d_views": []}
    assert (found["maps"], found["agents"], found["playground"]) == ([], [], [])
    assert (found["collecting"], found["last_collected_at"], found["last_error"]) == (
        False,
        None,
        None,
    )
    assert len((await stats(admin_client))["days"]) == 30


async def test_each_range(admin_client: AsyncClient, db: AsyncSession) -> None:
    edges = [0, 6, 7, 29, 30, 89, 90, 400]
    await add(db, *[counted(before(TODAY, ago), "search", n=10**i) for i, ago in enumerate(edges)])
    await logged_in(admin_client)
    for which, total, length in (
        ("7", 11, 7),
        ("30", 1111, 30),
        ("90", 111111, 90),
        ("all", 11111111, 401),
    ):
        found = await stats(admin_client, which)
        assert found["totals"]["searches"] == total, which
        assert len(found["days"]) == length
        assert found["days"][-1]["day"] == TODAY.isoformat()
        assert sum(day["searches"] for day in found["days"]) == total
    assert (await stats(admin_client))["days"][0]["day"] == "2026-11-25"
    assert (await admin_client.get("/admin/stats?range=8")).status_code == 422


async def test_the_days(admin_client: AsyncClient, db: AsyncSession) -> None:
    yesterday = before(TODAY, 1)
    full = before(TODAY, 2)
    await add(
        db,
        counted(full, "item_view", "glove/sport/vice", 3),
        counted(full, "item_view", "knife/karambit/fade", 4),
        counted(full, "combo_view", "000000000000", 5),
        counted(yesterday, "view_3d", "000000000000", 6),
        counted(yesterday, "playground_open", "", 7),
        counted(yesterday, "map_pick", "de_dust2", 8),
        day_row(full, full=True, at=NOW),
        day_row(yesterday, final=False, at=NOW),
    )
    await logged_in(admin_client)
    found = await stats(admin_client, "7")
    nothing = dict.fromkeys(
        ("item_views", "combo_views", "views_3d", "playground_opens", "searches"), 0
    )
    by_day = {day.pop("day"): day for day in found["days"]}
    assert by_day[full.isoformat()] == {
        **nothing,
        "item_views": 7,
        "combo_views": 5,
        "full": True,
        "unfinished": False,
    }
    assert by_day[yesterday.isoformat()] == {
        **nothing,
        "views_3d": 6,
        "playground_opens": 7,
        "full": False,
        "unfinished": True,
    }
    assert by_day[TODAY.isoformat()] == {**nothing, "full": False, "unfinished": True}
    # A total counts also when its combo is gone.
    assert found["totals"] == {
        "item_views": 7,
        "combo_views": 5,
        "views_3d": 6,
        "playground_opens": 7,
        "searches": 0,
    }


async def test_the_lists(admin_client: AsyncClient, db: AsyncSession) -> None:
    headers = await logged_in(admin_client)
    one = await create(admin_client, headers, glove=VICE, knife=RUBY)
    two = await create(admin_client, headers, glove=VICE, knife=FADE)
    three = await create(admin_client, headers, glove=KIMONO, knife=FADE)
    old = before(TODAY, 1)
    await add(
        db,
        counted(old, "combo_view", one["id"], 5),
        counted(TODAY, "combo_view", one["id"], 5),
        counted(TODAY, "combo_view", two["id"], 9),
        counted(TODAY, "view_3d", two["id"], 4),
        counted(TODAY, "view_3d", three["id"], 3),
        counted(TODAY, "item_view", "glove/sport/vice", 2),
        counted(TODAY, "item_view", "knife/karambit/fade", 1),
        counted(TODAY, "playground_pick", "glove/sport/vice", 6),
        counted(TODAY, "playground_pick", "knife/karambit/fade", 7),
        counted(TODAY, "map_pick", "de_dust2", 2),
        counted(TODAY, "map_pick", "de_mirage", 3),
        counted(TODAY, "agent_pick", "5404", 1),
        # Outside the range.
        counted(before(TODAY, 40), "combo_view", three["id"], 99),
    )
    found = await stats(admin_client)

    def short(entries: list[dict[str, Any]]) -> list[tuple[Any, int, int]]:
        return [
            (entry.get("id", entry.get("finish_slug")), entry["views"], entry["views_3d"])
            for entry in entries
        ]

    assert short(found["combos"]["by_views"]) == [(one["id"], 10, 0), (two["id"], 9, 4)]
    assert short(found["combos"]["by_3d_views"]) == [(two["id"], 9, 4), (three["id"], 0, 3)]
    first = found["combos"]["by_views"][0]
    assert first["glove"] == {"type_name": "Sport Gloves", "display_name": "Vice"}
    assert first["knife"] == {"type_name": "Karambit", "display_name": "Doppler (Ruby)"}
    assert first["screenshot"] is None
    # An item's 3D views are those of all its combos.
    assert short(found["gloves"]["by_views"]) == [("vice", 2, 4)]
    assert short(found["gloves"]["by_3d_views"]) == [("vice", 2, 4), ("crimson-kimono", 0, 3)]
    assert short(found["knives"]["by_3d_views"]) == [("fade", 1, 7)]
    vice = found["gloves"]["by_views"][0]
    assert (vice["type_slug"], vice["type_name"], vice["display_name"]) == (
        "sport",
        "Sport Gloves",
        "Vice",
    )
    assert vice["image_url"].startswith("http")
    assert vice["fallback_image_url"].startswith("http")
    picked = [(one["finish_slug"], one["kind"], one["picks"]) for one in found["playground"]]
    assert picked == [("fade", "knife", 7), ("vice", "glove", 6)]
    assert found["maps"] == [{"id": "de_mirage", "picks": 3}, {"id": "de_dust2", "picks": 2}]
    [agent] = found["agents"]
    assert (agent["def_index"], agent["name"], agent["picks"]) == (
        5404,
        "Lt. Commander Ricksaw | NSWC SEAL",
        1,
    )


async def test_the_lists_are_short(admin_client: AsyncClient, db: AsyncSession) -> None:
    knives = [
        f"knife/{kind.slug}/{finish.slug}"
        for kind in SNAPSHOT.item_types
        if kind.kind == "knife"
        for finish in kind.finishes
    ][:12]
    await add(
        db,
        *[counted(TODAY, "item_view", target, i + 1) for i, target in enumerate(knives)],
        *[counted(TODAY, "playground_pick", target, i + 1) for i, target in enumerate(knives)],
        *[counted(TODAY, "map_pick", f"map_{i}", i + 1) for i in range(12)],
    )
    await logged_in(admin_client)
    found = await stats(admin_client)
    assert [one["views"] for one in found["knives"]["by_views"]] == list(range(12, 2, -1))
    assert [one["picks"] for one in found["playground"]] == [12, 11, 10, 9, 8]
    assert [one["picks"] for one in found["maps"]] == [12, 11, 10, 9, 8]


async def test_a_total_outlives_its_combo(admin_client: AsyncClient, db: AsyncSession) -> None:
    combo = await create(admin_client, await logged_in(admin_client))
    await add(db, counted(TODAY, "combo_view", combo["id"], 5))
    await db.execute(delete(Combo).where(Combo.public_id == combo["id"]))
    await db.commit()
    found = await stats(admin_client)
    assert found["totals"]["combo_views"] == 5
    assert found["combos"]["by_views"] == []
    assert (await db.scalars(select(UsageCount.n))).all() == [5]


async def test_the_state_of_collecting(
    app: FastAPI, admin_client: AsyncClient, db: AsyncSession
) -> None:
    headers = await logged_in(admin_client)
    refused = await admin_client.post("/admin/stats/collect", headers=headers)
    assert (refused.status_code, refused.json()) == (409, {"detail": "collecting_off"})
    await add(
        db,
        UsageCollection(
            id=1,
            last_tried_at=NOW,
            last_collected_at=NOW - timedelta(hours=1),
            last_error="not_counting",
        ),
    )
    app.state.inbox = FakeCounts()
    found = await stats(admin_client)
    assert found["collecting"] is True
    assert found["last_collected_at"] == "2026-12-24T14:05:00Z"
    assert found["last_error"] == "not_counting"


async def test_collecting_now(
    app: FastAPI, admin_client: AsyncClient, db: AsyncSession, committed: AsyncEngine
) -> None:
    headers = await logged_in(admin_client)
    inbox = FakeCounts()
    inbox.totals = {date(2026, 12, 24): {("search", ""): 3}}
    app.state.inbox = inbox
    assert (await admin_client.post("/admin/stats/collect")).status_code == 403
    response = await admin_client.post("/admin/stats/collect", headers=headers)
    assert response.status_code == 204, response.text
    found = await stats(admin_client)
    assert found["totals"]["searches"] == 3
    assert found["last_error"] is None
    assert found["last_collected_at"] is not None
