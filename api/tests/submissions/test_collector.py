"""Spec 038, criteria 19 to 23: collecting from the inbox, and how long reports are kept."""

import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions import collector
from combo_api.submissions.inbox import InboxError
from combo_api.submissions.models import Collection, RemovedSubmission, Submission
from tests.submissions.support import FakeInbox, clean, row, stored, waiting_report

pytestmark = pytest.mark.anyio


async def state(engine: AsyncEngine) -> Collection:
    async with AsyncSession(engine) as db:
        return (await db.scalars(select(Collection))).one()


async def test_a_report_is_saved_then_removed(committed: AsyncEngine) -> None:
    report = waiting_report()
    inbox = FakeInbox(report)
    await collector.collect(committed, inbox)
    [saved] = await stored(committed)
    assert str(saved.id) == report["id"]
    assert saved.kind == "bug"
    assert saved.body == report["body"]["description"]
    assert saved.contact == "someone on Discord"
    assert saved.details == {
        "browser": "TestBrowser/1.0",
        "screen": {"width": 1440, "height": 900, "scale": 2},
        "window": {"width": 1440, "height": 789, "scale": None},
    }
    assert saved.received_at == datetime(2026, 12, 14, 10, tzinfo=UTC)
    assert saved.done_at is None
    assert inbox.reports == []
    found = await state(committed)
    assert found.last_error is None
    assert found.last_collected_at == found.last_tried_at
    assert found.unreadable == 0


async def test_many_reports_take_several_pages(committed: AsyncEngine) -> None:
    inbox = FakeInbox(*[waiting_report() for _ in range(7)], page=3)
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 7
    assert inbox.reports == []


# Criterion 19


@pytest.mark.parametrize("step", ["list", "remove", "removed"])
async def test_stopping_anywhere_loses_and_repeats_nothing(
    committed: AsyncEngine, step: str
) -> None:
    reports = [waiting_report(), waiting_report()]
    inbox = FakeInbox(*reports)
    inbox.fail[step] = InboxError("unreachable")
    await collector.collect(committed, inbox)
    assert (await state(committed)).last_error == "unreachable"
    # Each report is on at least one side.
    here = {str(saved.id) for saved in await stored(committed)}
    assert here | {report["id"] for report in inbox.reports} == {r["id"] for r in reports}

    await collector.collect(committed, inbox)
    assert sorted(str(saved.id) for saved in await stored(committed)) == sorted(
        report["id"] for report in reports
    )
    assert inbox.reports == []
    assert (await state(committed)).last_error is None


async def test_stopping_while_saving_removes_nothing(
    committed: AsyncEngine, caplog: pytest.LogCaptureFixture
) -> None:
    """Criterion 19, and 28: the database's own message holds the text, so it's never logged."""
    report = waiting_report(description="MARK-TEXT", contact="MARK-CONTACT")
    inbox = FakeInbox(report)
    async with committed.begin() as connection:
        await connection.execute(
            text("ALTER TABLE submissions ADD CONSTRAINT no_marks CHECK (body <> 'MARK-TEXT')")
        )
    try:
        with caplog.at_level(logging.DEBUG):
            await collector.collect(committed, inbox)
    finally:
        async with committed.begin() as connection:
            await connection.execute(text("ALTER TABLE submissions DROP CONSTRAINT no_marks"))
    assert await stored(committed) == []
    assert len(inbox.reports) == 1
    assert "remove" not in inbox.calls
    assert (await state(committed)).last_error == "not_saved"
    assert "MARK" not in caplog.text
    assert "not_saved" in caplog.text

    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 1


async def test_two_collections_at_once_save_once(committed: AsyncEngine) -> None:
    inbox = FakeInbox(*[waiting_report() for _ in range(5)], page=2)
    await asyncio.gather(*[collector.collect(committed, inbox) for _ in range(3)])
    assert len(await stored(committed)) == 5
    assert inbox.reports == []


# Criterion 20


async def test_a_deleted_report_never_comes_back(committed: AsyncEngine) -> None:
    report = waiting_report()
    inbox = FakeInbox(report)
    inbox.fail["remove"] = InboxError("unreachable")
    await collector.collect(committed, inbox)
    async with AsyncSession(committed) as db:
        assert await collector.forget(db, "bug", uuid.UUID(report["id"]))
        await db.commit()
    await collector.collect(committed, inbox)
    assert await stored(committed) == []
    assert inbox.reports == []


# Criterion 21


@pytest.mark.parametrize(
    "bad",
    [
        {"kind": "combo"},
        {"id": "x"},
        {"received_at": "yesterday"},
        {"received_at": "2026-12-14T10:00:00"},
        {"body": None},
        {"body": {}},
        {"description": ""},
        {"description": "a" * 4001},
        {"description": "nul\x00"},
        {"description": "half an emoji \ud83d"},
        {"browser": "\ud83d"},
        {"contact": "a" * 201},
        {"browser": 5},
        {"screen": {"width": "wide", "height": 1}},
        {"window": {"width": 1, "height": -1}},
        {"extra": True},
    ],
)
async def test_an_unreadable_report_holds_up_no_other(
    committed: AsyncEngine, bad: dict[str, Any]
) -> None:
    inbox = FakeInbox(waiting_report(), waiting_report(**bad), waiting_report(), page=1)
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 2
    assert [report["seq"] for report in inbox.reports] == [2]
    found = await state(committed)
    assert (found.unreadable, found.last_error) == (1, None)


async def test_a_text_at_every_limit_is_readable(committed: AsyncEngine) -> None:
    sizes = {"width": 100_000, "height": 0}
    inbox = FakeInbox(
        waiting_report(
            description="😀" * 4000,
            contact="é" * 200,
            browser="U" * 400,
            screen={**sizes, "scale": 10},
            window=sizes,
        ),
        waiting_report(contact=None, browser="", screen=None, window=None),
    )
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 2


@pytest.mark.parametrize(
    "page",
    [
        {},
        {"items": None, "waiting": 0},
        {"items": [{"id": "x"}], "waiting": 1},
        {"items": [{"seq": 0}], "waiting": 1},
        {"items": [{"seq": 2}, {"seq": 2}], "waiting": 1},
    ],
)
async def test_an_answer_of_another_shape_is_refused(
    committed: AsyncEngine, page: dict[str, Any]
) -> None:
    class Odd(FakeInbox):
        async def waiting(self, after: int) -> dict[str, Any]:
            return page

    await collector.collect(committed, Odd())
    assert (await state(committed)).last_error == "bad_answer"


async def test_an_error_keeps_the_last_success(
    committed: AsyncEngine, caplog: pytest.LogCaptureFixture
) -> None:
    inbox = FakeInbox()
    await collector.collect(committed, inbox)
    worked = (await state(committed)).last_collected_at
    inbox.fail["list"] = InboxError("refused")
    await collector.collect(committed, inbox)
    found = await state(committed)
    assert found.last_error == "refused"
    assert found.last_collected_at == worked
    assert worked is not None
    assert found.last_tried_at > worked
    assert "refused" in caplog.text


# Criterion 23


async def test_old_reports_and_ids_are_deleted(committed: AsyncEngine) -> None:
    now = datetime.now(UTC)

    def ago(days: float) -> datetime:
        return now - timedelta(days=days)

    kept = {
        "new, 364 days old": row(received_at=ago(364)),
        "done 89 days ago": row(received_at=ago(120), done_at=ago(89)),
    }
    gone = {
        "done 91 days ago": row(received_at=ago(120), done_at=ago(91)),
        "sent 366 days ago": row(received_at=ago(366)),
    }
    kept_ids = {one.id for one in kept.values()}
    gone_ids = {one.id for one in gone.values()}
    old, recent = uuid.uuid4(), uuid.uuid4()
    async with AsyncSession(committed) as db:
        db.add_all([*kept.values(), *gone.values()])
        db.add(RemovedSubmission(id=old, removed_at=ago(101)))
        db.add(RemovedSubmission(id=recent, removed_at=ago(99)))
        await db.commit()
    await collector.expire(committed)
    assert {one.id for one in await stored(committed)} == kept_ids
    async with AsyncSession(committed) as db:
        assert set(await db.scalars(select(RemovedSubmission.id))) == {recent, *gone_ids}


async def test_the_task_goes_on_after_a_failure(
    committed: AsyncEngine, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """The first round fails outright, and the next still collects."""
    monkeypatch.setattr(collector, "EVERY_SECONDS", 0.01)
    inbox = FakeInbox(waiting_report())
    rounds = 0

    async def expire(engine: AsyncEngine) -> None:
        nonlocal rounds
        rounds += 1
        if rounds == 1:
            raise RuntimeError("MARK-FAILURE")

    monkeypatch.setattr(collector, "expire", expire)
    task = asyncio.create_task(collector.keep_collecting(committed, inbox))
    async with asyncio.timeout(10):
        while inbox.reports:  # noqa: ASYNC110
            await asyncio.sleep(0.01)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    assert rounds >= 2
    assert "RuntimeError" in caplog.text
    assert "MARK-FAILURE" not in caplog.text
    await clean(committed)


async def test_without_an_inbox_old_reports_still_go(
    committed: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(collector, "EVERY_SECONDS", 0.01)
    async with AsyncSession(committed) as db:
        db.add(row(received_at=datetime.now(UTC) - timedelta(days=400)))
        await db.commit()
    task = asyncio.create_task(collector.keep_collecting(committed, None))
    async with asyncio.timeout(10):
        while await stored(committed):  # noqa: ASYNC110
            await asyncio.sleep(0.01)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    async with AsyncSession(committed) as db:
        assert (await db.scalars(select(Collection))).all() == []
        assert (await db.scalars(select(Submission))).all() == []
