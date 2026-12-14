"""Spec 039, criteria 15 to 18 and 30 (the API's side): collecting suggested combos."""

import logging
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions import collector
from combo_api.submissions.inbox import InboxError
from tests.submissions.support import (
    GLOVES,
    KNIFE,
    FakeInbox,
    row,
    stored,
    suggestion,
    waiting_combo,
    waiting_report,
)
from tests.submissions.test_collector import state

pytestmark = pytest.mark.anyio


async def test_a_combo_is_saved_beside_reports_then_removed(committed: AsyncEngine) -> None:
    sent = waiting_combo()
    bare = waiting_combo(description=None, contact=None, received_at="2026-12-15T11:00:00Z")
    inbox = FakeInbox(waiting_report(), sent, bare)
    await collector.collect(committed, inbox)
    report, combo, alone = await stored(committed)
    assert report.kind == "bug"
    assert (str(combo.id), combo.kind) == (sent["id"], "combo")
    assert (combo.body, combo.contact) == ("The same pink.", "someone on Discord")
    # The pair as sent, and nothing else: what makes one pair of several messages.
    assert combo.details == {"gloves": GLOVES, "knife": KNIFE} == alone.details
    assert combo.received_at == datetime(2026, 12, 15, 10, tzinfo=UTC)
    assert (combo.started_at, combo.done_at) == (None, None)
    assert (alone.body, alone.contact) == ("", None)
    assert inbox.reports == []
    assert (await state(committed)).unreadable == 0


async def test_a_pair_no_catalog_knows_is_saved_with_the_others(committed: AsyncEngine) -> None:
    odd = [
        waiting_combo(gloves={"type": "sport", "finish": "not-there-yet"}),
        waiting_combo(gloves=KNIFE, knife=GLOVES),
    ]
    inbox = FakeInbox(waiting_combo(), *odd, waiting_report())
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 4
    assert inbox.reports == []


@pytest.mark.parametrize(
    "bad",
    [
        {"gloves": None},
        {"knife": {"type": "karambit"}},
        {"knife": {**KNIFE, "float": 0.1}},
        {"gloves": {**GLOVES, "finish": ""}},
        {"gloves": {**GLOVES, "finish": "a" * 65}},
        {"gloves": {**GLOVES, "type": "Sport"}},
        {"gloves": {**GLOVES, "type": "sport\n"}},
        {"gloves": {**GLOVES, "type": "<b>"}},
        {"gloves": {**GLOVES, "type": 5}},
        {"description": ""},
        {"description": "a" * 4001},
        {"description": "nul\x00"},
        {"contact": "a" * 201},
        {"body": {}},
        {"body": {**waiting_combo()["body"], "browser": "x"}},
        {"kind": "bug"},
        {"kind": "idea"},
        {"kind": ["combo"]},
        {"extra": True},
    ],
)
async def test_an_unreadable_combo_holds_up_no_other(
    committed: AsyncEngine, bad: dict[str, Any]
) -> None:
    inbox = FakeInbox(
        waiting_combo(), waiting_combo(**bad), waiting_report(), waiting_combo(), page=2
    )
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 3
    assert [one["seq"] for one in inbox.reports] == [2]
    found = await state(committed)
    assert (found.unreadable, found.last_error) == (1, None)


async def test_every_limit_is_readable(committed: AsyncEngine) -> None:
    longest = {"type": "a" * 64, "finish": f"3{'-' * 63}"}
    sent = waiting_combo(gloves=longest, knife=longest, description="😀" * 4000, contact="é" * 200)
    await collector.collect(committed, FakeInbox(sent))
    assert len(await stored(committed)) == 1


@pytest.mark.parametrize("step", ["list", "remove", "removed"])
async def test_stopping_anywhere_loses_and_repeats_nothing(
    committed: AsyncEngine, step: str
) -> None:
    sent = [waiting_combo(), waiting_combo()]
    inbox = FakeInbox(*sent)
    inbox.fail[step] = InboxError("unreachable")
    await collector.collect(committed, inbox)
    here = {str(saved.id) for saved in await stored(committed)}
    assert here | {one["id"] for one in inbox.reports} == {one["id"] for one in sent}
    await collector.collect(committed, inbox)
    assert len(await stored(committed)) == 2
    assert inbox.reports == []


async def test_a_deleted_combo_never_comes_back(committed: AsyncEngine) -> None:
    sent = waiting_combo()
    inbox = FakeInbox(sent)
    inbox.fail["remove"] = InboxError("unreachable")
    await collector.collect(committed, inbox)
    async with AsyncSession(committed) as db:
        # Not as a report.
        assert not await collector.forget(db, "bug", uuid.UUID(sent["id"]))
        assert await collector.forget(db, "combo", uuid.UUID(sent["id"]))
        await db.commit()
    await collector.collect(committed, inbox)
    assert await stored(committed) == []
    assert inbox.reports == []


async def test_old_combos_are_deleted(committed: AsyncEngine) -> None:
    now = datetime.now(UTC)

    def ago(days: float) -> datetime:
        return now - timedelta(days=days)

    kept = [
        suggestion(received_at=ago(364)),
        suggestion(received_at=ago(120), done_at=ago(89)),
        # Being in progress keeps a report neither longer nor shorter.
        row(received_at=ago(364), started_at=ago(200)),
    ]
    gone = [
        suggestion(received_at=ago(366)),
        suggestion(received_at=ago(120), done_at=ago(91)),
        row(received_at=ago(366), started_at=ago(1)),
    ]
    kept_ids = {one.id for one in kept}
    async with AsyncSession(committed) as db:
        db.add_all([*kept, *gone])
        await db.commit()
    await collector.expire(committed)
    assert {one.id for one in await stored(committed)} == kept_ids


async def test_a_failing_save_logs_nothing_of_it(
    committed: AsyncEngine, caplog: pytest.LogCaptureFixture
) -> None:
    sent = waiting_combo(
        gloves={"type": "mark-slug", "finish": "a"}, description="MARK-TEXT", contact="MARK-CONTACT"
    )
    inbox = FakeInbox(sent)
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
    assert len(inbox.reports) == 1
    assert (await state(committed)).last_error == "not_saved"
    assert "mark" not in caplog.text.lower()
