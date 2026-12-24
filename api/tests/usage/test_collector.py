"""Spec 041, criteria 17 to 20: collecting the usage counts."""

import asyncio
import logging
from datetime import date
from typing import Any

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions import collector as submissions
from combo_api.submissions.inbox import InboxError
from combo_api.submissions.models import Collection
from combo_api.usage import collector
from combo_api.usage.collector import Known
from combo_api.usage.models import UsageCollection
from tests.submissions.support import FakeInbox, stored, waiting_report
from tests.usage.support import FakeCounts, days, saved

pytestmark = pytest.mark.anyio

DAY = date(2026, 12, 23)
TODAY = date(2026, 12, 24)
COMBO = "0a1b2c3d4e5f"
VICE = "glove/sport/vice"
KNOWN = Known(finishes={VICE, "knife/karambit/fade"}, combos={COMBO}, agents={"5404"})


@pytest.fixture(autouse=True)
def known(monkeypatch: pytest.MonkeyPatch) -> None:
    async def found(db: AsyncSession) -> Known:
        return KNOWN

    monkeypatch.setattr(collector, "known", found)


async def error(engine: AsyncEngine) -> str | None:
    async with AsyncSession(engine) as db:
        return (await db.scalars(select(UsageCollection))).one().last_error


def worker(**changes: Any) -> FakeCounts:
    made = FakeCounts(**changes)
    made.totals = {
        DAY: {("item_view", VICE): 5, ("combo_view", COMBO): 7, ("search", ""): 2},
        TODAY: {("item_view", VICE): 1},
    }
    made.over = {DAY}
    return made


async def test_a_day_is_saved_and_removed_once_over(committed: AsyncEngine) -> None:
    inbox = worker(page=2)
    everything = {day: dict(totals) for day, totals in inbox.totals.items()}
    await collector.collect(committed, inbox)
    assert await saved(committed) == everything
    assert await days(committed) == {DAY: (True, False), TODAY: (False, False)}
    assert set(inbox.totals) == {TODAY}
    assert await error(committed) is None


# Criterion 17


async def test_collecting_again_saves_the_total_so_far(committed: AsyncEngine) -> None:
    inbox = worker()
    await collector.collect(committed, inbox)
    await collector.collect(committed, inbox)
    assert (await saved(committed))[TODAY] == {("item_view", VICE): 1}
    inbox.totals[TODAY] = {("item_view", VICE): 4, ("search", ""): 1}
    await collector.collect(committed, inbox)
    assert (await saved(committed))[TODAY] == inbox.totals[TODAY]
    # Such as after the Worker's database was put back to an earlier time.
    inbox.totals[TODAY] = {("item_view", VICE): 2}
    await collector.collect(committed, inbox)
    assert (await saved(committed))[TODAY] == {("item_view", VICE): 4, ("search", ""): 1}


@pytest.mark.parametrize("step", ["days", "totals", "remove", "removed"])
async def test_stopping_anywhere_loses_and_repeats_nothing(
    committed: AsyncEngine, step: str
) -> None:
    inbox = worker()
    everything = {day: dict(totals) for day, totals in inbox.totals.items()}
    inbox.fail[step] = InboxError("unreachable")
    await collector.collect(committed, inbox)
    assert await error(committed) == "unreachable"
    here = await saved(committed)
    assert here.get(DAY) == everything[DAY] or inbox.totals.get(DAY) == everything[DAY]
    await collector.collect(committed, inbox)
    assert await saved(committed) == everything
    assert set(inbox.totals) == {TODAY}
    assert await error(committed) is None


async def test_a_day_is_not_removed_before_it_was_saved_whole(committed: AsyncEngine) -> None:
    """Saved while it still counted, then over: read once more before it goes."""
    inbox = worker()
    inbox.over = set()
    await collector.collect(committed, inbox)
    assert "remove" not in inbox.calls
    inbox.totals[DAY][("search", "")] = 9
    inbox.over = {DAY}
    await collector.collect(committed, inbox)
    assert (await saved(committed))[DAY][("search", "")] == 9
    assert (await days(committed))[DAY] == (True, False)


async def test_a_removal_put_off_is_asked_again_without_reading(committed: AsyncEngine) -> None:
    inbox = worker()
    inbox.fail["remove"] = InboxError("unreachable", 429)
    await collector.collect(committed, inbox)
    # Nothing is wrong: the Worker only spreads its removals over days.
    assert await error(committed) is None
    assert (await saved(committed))[TODAY]
    del inbox.totals[TODAY]
    inbox.calls.clear()
    await collector.collect(committed, inbox)
    assert inbox.calls == ["days", "remove", "removed"]


async def test_a_full_day_is_marked(committed: AsyncEngine) -> None:
    inbox = worker()
    inbox.full = {TODAY}
    await collector.collect(committed, inbox)
    assert await days(committed) == {DAY: (True, False), TODAY: (False, True)}


async def test_two_rounds_at_once_are_one_after_the_other(committed: AsyncEngine) -> None:
    inbox = worker(page=1)
    everything = {day: dict(totals) for day, totals in inbox.totals.items()}
    await asyncio.gather(*[collector.collect(committed, inbox) for _ in range(3)])
    assert await saved(committed) == everything
    assert await error(committed) is None


# Criterion 18


async def test_counts_and_submissions_fail_apart(committed: AsyncEngine) -> None:
    counts, reports = worker(), FakeInbox(waiting_report())
    counts.fail["days"] = InboxError("unreachable")
    await submissions.collect(committed, reports)
    await collector.collect(committed, counts)
    assert len(await stored(committed)) == 1
    assert await error(committed) == "unreachable"
    async with AsyncSession(committed) as db:
        assert (await db.scalars(select(Collection))).one().last_error is None

    reports.fail["list"] = InboxError("refused")
    await submissions.collect(committed, reports)
    await collector.collect(committed, counts)
    assert await error(committed) is None
    assert set(await saved(committed)) == {DAY, TODAY}
    async with AsyncSession(committed) as db:
        assert (await db.scalars(select(Collection))).one().last_error == "refused"


# Criterion 19


async def test_unknown_things_are_not_saved(
    committed: AsyncEngine, caplog: pytest.LogCaptureFixture
) -> None:
    inbox = worker()
    good: dict[tuple[str, str], int] = {
        ("item_view", VICE): 1,
        ("combo_view", COMBO): 1,
        ("view_3d", COMBO): 1,
        ("map_pick", "de_dust2"): 1,
        ("agent_pick", "5404"): 1,
        ("playground_open", ""): 1,
        ("playground_pick", "knife/karambit/fade"): 1,
        ("search", ""): 1,
    }
    bad: dict[tuple[str, str], int] = {
        ("item_view", "glove/sport/mark"): 1,
        ("item_view", COMBO): 1,
        ("combo_view", "markmarkmark"): 1,
        ("view_3d", VICE): 1,
        ("map_pick", "<b>mark</b>"): 1,
        ("agent_pick", "1"): 1,
        ("search", "mark"): 1,
        ("mark", ""): 1,
    }
    inbox.totals = {TODAY: {**good, **bad}}
    with caplog.at_level(logging.DEBUG):
        await collector.collect(committed, inbox)
    assert await saved(committed) == {TODAY: good}
    assert await error(committed) is None
    assert "mark" not in caplog.text


@pytest.mark.parametrize(
    "answer",
    [
        {},
        {"counts": [], "more": True},
        {"counts": [["search", ""]], "more": False},
        {"counts": [["search", "", 0]], "more": False},
        {"counts": [["search", "", True]], "more": False},
        {"counts": [["search", "", 2**60]], "more": False},
        {"counts": [["search", "", 1], ["search", "", 1]], "more": False},
        {"counts": [["search", "", 1]], "more": "no"},
    ],
)
async def test_a_strange_answer_saves_and_removes_nothing(
    committed: AsyncEngine, monkeypatch: pytest.MonkeyPatch, answer: dict[str, Any]
) -> None:
    inbox = worker()

    async def totals_of(day: date, after: tuple[str, str] | None) -> dict[str, Any]:
        return answer

    monkeypatch.setattr(inbox, "totals_of", totals_of)
    await collector.collect(committed, inbox)
    assert await error(committed) == "bad_answer"
    assert await saved(committed) == {}
    assert "remove" not in inbox.calls


@pytest.mark.parametrize(
    "found", [None, [1], [{"day": "x", "over": True, "full": False}], [{"day": "2026-12-23"}]]
)
async def test_a_strange_list_of_days_is_a_bad_answer(
    committed: AsyncEngine, monkeypatch: pytest.MonkeyPatch, found: Any
) -> None:
    inbox = worker()

    async def listed() -> dict[str, Any]:
        return {"days": found}

    monkeypatch.setattr(inbox, "days", listed)
    await collector.collect(committed, inbox)
    assert await error(committed) == "bad_answer"


# Criterion 20


async def test_a_worker_that_does_not_count_yet_is_named(committed: AsyncEngine) -> None:
    inbox = worker()
    inbox.fail["days"] = InboxError("unreachable", 404)
    await collector.collect(committed, inbox)
    assert await error(committed) == "not_counting"


async def test_the_api_goes_on_every_hour(
    committed: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert collector.EVERY_SECONDS == 3600
    assert submissions.EVERY_SECONDS == 300
    monkeypatch.setattr(collector, "EVERY_SECONDS", 0.01)
    inbox = worker()
    enough = asyncio.Event()

    def broken_once(step: str) -> None:
        if inbox.calls == ["days"]:
            raise RuntimeError("such as no database yet")
        if len(inbox.calls) > 8:
            enough.set()

    inbox.before = broken_once
    task = asyncio.create_task(collector.keep_collecting(committed, inbox))
    try:
        await asyncio.wait_for(enough.wait(), 10)
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
    assert set(await saved(committed)) == {DAY, TODAY}
