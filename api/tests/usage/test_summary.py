"""Spec 047, criteria 1 to 6: the numbers of a report."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.usage.models import UsageCollection
from tests.combos.support import create, logged_in
from tests.usage.support import counted, day_row
from tests.usage.test_routes import FADE, KIMONO, RUBY, VICE, add, db

__all__ = ["db"]

pytestmark = [pytest.mark.anyio, pytest.mark.usefixtures("committed", "admin")]

NOW = datetime(2027, 2, 22, 9, 30, tzinfo=UTC)
TODAY = NOW.date()
START = date(2026, 12, 24)
FIRST, LAST = date(2027, 1, 23), date(2027, 2, 21)
NOTHING = dict.fromkeys(
    ("item_views", "combo_views", "views_3d", "playground_opens", "searches"), 0
)


@pytest.fixture(autouse=True)
def today(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("combo_api.usage.routes.today", lambda: TODAY)


def collected(at: datetime | None = NOW) -> UsageCollection:
    return UsageCollection(id=1, last_tried_at=NOW, last_collected_at=at, last_error=None)


async def summary(client: AsyncClient, first: date = FIRST, last: date = LAST) -> dict[str, Any]:
    params = {"first": first.isoformat(), "last": last.isoformat()}
    response = await client.get("/admin/stats/summary", params=params)
    assert response.status_code == 200, response.text
    found: dict[str, Any] = response.json()
    return found


async def test_only_an_admin(client: AsyncClient) -> None:
    response = await client.get("/admin/stats/summary?first=2027-01-23&last=2027-02-21")
    assert response.status_code == 401


@pytest.mark.parametrize(
    ("query", "status"),
    [
        ("first=2027-02-21&last=2027-02-21", 200),
        ("first=2027-02-21&last=2027-02-20", 422),
        ("first=2027-02-01&last=2027-02-22", 422),
        ("first=2026-02-21&last=2027-02-21", 200),
        ("first=2026-02-20&last=2027-02-21", 422),
        ("first=2027-02-01", 422),
        ("first=soon&last=2027-02-21", 422),
        ("first=0001-01-01&last=0001-01-02", 200),
    ],
)
async def test_the_periods_it_takes(
    admin_client: AsyncClient, db: AsyncSession, query: str, status: int
) -> None:
    await logged_in(admin_client)
    response = await admin_client.get(f"/admin/stats/summary?{query}")
    assert response.status_code == status, response.text


async def test_nothing_counted_yet(admin_client: AsyncClient, db: AsyncSession) -> None:
    await logged_in(admin_client)
    found = await summary(admin_client)
    assert (found["first"], found["last"], found["made_on"]) == (
        "2027-01-23",
        "2027-02-21",
        "2027-02-22",
    )
    assert (found["counted_from"], found["before"], found["totals"]) == (None, None, NOTHING)
    assert len(found["days"]) == 30
    for kind in ("combos", "gloves", "knives"):
        assert found[kind] == {"by_views": [], "by_3d_views": []}


async def test_exactly_the_period(admin_client: AsyncClient, db: AsyncSession) -> None:
    day = timedelta(days=1)
    await add(
        db,
        *[
            counted(when, "search", n=10**i)
            for i, when in enumerate(
                [FIRST - 31 * day, FIRST - 30 * day, FIRST - day, FIRST, LAST, TODAY], start=1
            )
        ],
        counted(FIRST + day, "view_3d", "000000000000", 7),
        collected(),
    )
    await logged_in(admin_client)
    found = await summary(admin_client)
    assert found["totals"] == {**NOTHING, "searches": 110000, "views_3d": 7}
    # The thirty days before, and not the day before those.
    assert found["before"] == {**NOTHING, "searches": 1100}
    days = found["days"]
    assert [one["day"] for one in days] == [(FIRST + i * day).isoformat() for i in range(30)]
    assert (days[0]["searches"], days[1]["views_3d"], days[29]["searches"]) == (10000, 7, 100000)


@pytest.mark.parametrize(
    ("first", "last", "compared"),
    [
        # The first period of thirty days with a whole one before it, and a day earlier.
        (date(2027, 1, 23), date(2027, 2, 21), True),
        (date(2027, 1, 22), date(2027, 2, 20), False),
        (date(2027, 1, 1), date(2027, 1, 30), False),
        (date(2026, 12, 10), date(2027, 1, 8), False),
        (date(2026, 11, 1), date(2026, 11, 30), False),
    ],
)
async def test_what_it_is_compared_with(
    admin_client: AsyncClient, db: AsyncSession, first: date, last: date, compared: bool
) -> None:
    await add(db, counted(START, "search", n=3), counted(date(2027, 1, 5), "search", n=2))
    await logged_in(admin_client)
    found = await summary(admin_client, first, last)
    assert found["counted_from"] == "2026-12-24"
    assert found["before"] == ({**NOTHING, "searches": 5} if compared else None)


async def test_a_quiet_period_before_is_still_one(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    await add(db, counted(START, "search"))
    await logged_in(admin_client)
    found = await summary(admin_client, date(2027, 2, 15), LAST)
    assert (found["totals"], found["before"]) == (NOTHING, NOTHING)


async def test_the_days_marks(admin_client: AsyncClient, db: AsyncSession) -> None:
    day = timedelta(days=1)
    await add(
        db,
        counted(START, "search"),
        day_row(LAST - 4 * day, full=True, at=NOW),
        day_row(LAST - 3 * day, final=False, at=NOW),
        # Nobody came, and it was collected since.
        # LAST - 2 * day has no row.
        # The last time was during LAST - day.
        collected(datetime(2027, 2, 20, 23, 59, tzinfo=UTC)),
    )
    await logged_in(admin_client)
    days = (await summary(admin_client, LAST - 4 * day, LAST))["days"]
    assert [(one["full"], one["unfinished"]) for one in days] == [
        (True, False),
        (False, True),
        (False, False),
        (False, True),
        (False, True),
    ]


async def test_days_before_counting_are_not_unfinished(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    await add(db, counted(START, "search"), day_row(START, at=NOW))
    await logged_in(admin_client)
    days = (await summary(admin_client, START - timedelta(days=1), START))["days"]
    assert [one["unfinished"] for one in days] == [False, False]


async def test_the_lists_and_the_library(admin_client: AsyncClient, db: AsyncSession) -> None:
    headers = await logged_in(admin_client)
    before = (await summary(admin_client))["library"]
    one = await create(admin_client, headers, glove=VICE, knife=RUBY)
    two = await create(admin_client, headers, glove=KIMONO, knife=FADE)
    published = await admin_client.post(
        "/admin/combos/publish", headers=headers, json={"ids": [one["id"]]}
    )
    assert published.status_code == 200, published.text
    await add(
        db,
        counted(FIRST, "combo_view", one["id"], 5),
        counted(LAST, "combo_view", two["id"], 4),
        counted(LAST, "view_3d", two["id"], 3),
        counted(LAST, "item_view", "glove/sport/vice", 2),
        # Outside the period.
        counted(TODAY, "combo_view", two["id"], 99),
        counted(FIRST - timedelta(days=1), "item_view", "knife/karambit/fade", 99),
    )
    found = await summary(admin_client)
    assert [(c["id"], c["views"]) for c in found["combos"]["by_views"]] == [
        (one["id"], 5),
        (two["id"], 4),
    ]
    assert [c["id"] for c in found["combos"]["by_3d_views"]] == [two["id"]]
    assert [g["finish_slug"] for g in found["gloves"]["by_views"]] == ["vice"]
    assert found["knives"]["by_views"] == []
    assert [(k["finish_slug"], k["views_3d"]) for k in found["knives"]["by_3d_views"]] == [
        ("fade", 3)
    ]
    # Drafts don't count, and the finishes are the public catalog's.
    counts = {}
    for kind in ("gloves", "knives"):
        types = (await admin_client.get(f"/{kind}")).json()
        counts[kind] = sum(one["finish_count"] for one in types)
    assert found["library"] == {"combos": before["combos"] + 1, **counts}


async def test_the_stats_page_knows_when_counting_began(
    admin_client: AsyncClient, db: AsyncSession
) -> None:
    await logged_in(admin_client)
    assert (await admin_client.get("/admin/stats")).json()["counted_from"] is None
    await add(db, counted(START, "search"))
    assert (await admin_client.get("/admin/stats?range=7")).json()["counted_from"] == "2026-12-24"
