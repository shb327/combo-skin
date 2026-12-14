"""A stand-in for the inbox Worker, and the rows these tests commit."""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions.inbox import InboxError
from combo_api.submissions.models import Collection, RemovedSubmission, Submission

TOKEN = "placeholder-inbox-token-placeholder-inbox-token"


def waiting_report(**changes: Any) -> dict[str, Any]:
    """A report as the Worker lists it, without its place."""
    body = {
        "description": "The 3D view stays black.\nTwice.",
        "contact": "someone on Discord",
        "browser": "TestBrowser/1.0",
        "screen": {"width": 1440, "height": 900, "scale": 2},
        "window": {"width": 1440, "height": 789},
    }
    known = {name: changes.pop(name) for name in list(changes) if name not in body}
    return {
        "id": str(uuid.uuid4()),
        "kind": "bug",
        "received_at": "2026-12-14T10:00:00Z",
        "body": {**body, **changes},
        **known,
    }


GLOVES = {"type": "sport", "finish": "vice"}
KNIFE = {"type": "butterfly", "finish": "doppler-phase-2"}


def waiting_combo(**changes: Any) -> dict[str, Any]:
    """A suggested combo as the Worker lists it, without its place."""
    body = {
        "gloves": GLOVES,
        "knife": KNIFE,
        "description": "The same pink.",
        "contact": "someone on Discord",
    }
    known = {name: changes.pop(name) for name in list(changes) if name not in body}
    return {
        "id": str(uuid.uuid4()),
        "kind": "combo",
        "received_at": "2026-12-15T10:00:00Z",
        "body": {**body, **changes},
        **known,
    }


class FakeInbox:
    """What waits, in order; `fail` raises before or after a step, like a connection that breaks
    there."""

    def __init__(self, *reports: dict[str, Any], page: int = 50) -> None:
        self.reports = [{"seq": i + 1, **report} for i, report in enumerate(reports)]
        self.page = page
        self.calls: list[str] = []
        self.fail: dict[str, InboxError] = {}
        self.before: Callable[[str], None] = lambda step: None

    def _step(self, step: str) -> None:
        self.calls.append(step)
        if step in self.fail:
            raise self.fail.pop(step)

    async def waiting(self, after: int) -> dict[str, Any]:
        self._step("list")
        found = [report for report in self.reports if report["seq"] > after][: self.page]
        return {"items": found, "waiting": len(self.reports)}

    async def remove(self, ids: list[str]) -> None:
        self._step("remove")
        self.reports = [report for report in self.reports if report["id"] not in ids]
        self._step("removed")


async def clean(engine: AsyncEngine) -> None:
    async with AsyncSession(engine) as db:
        for table in (Submission, RemovedSubmission, Collection):
            await db.execute(delete(table))
        await db.commit()


async def stored(engine: AsyncEngine) -> list[Submission]:
    async with AsyncSession(engine) as db:
        return list(await db.scalars(select(Submission).order_by(Submission.received_at)))


def row(**changes: Any) -> Submission:
    now = datetime.now(UTC)
    values: dict[str, Any] = {
        "id": uuid.uuid4(),
        "kind": "bug",
        "body": "Broken",
        "contact": None,
        "details": {"browser": "TestBrowser/1.0", "screen": None, "window": None},
        "received_at": now - timedelta(hours=1),
        "collected_at": now,
        "started_at": None,
        "done_at": None,
    }
    return Submission(**{**values, **changes})


def suggestion(
    gloves: dict[str, str] = GLOVES, knife: dict[str, str] = KNIFE, **changes: Any
) -> Submission:
    """A stored message about a pair."""
    details = {"gloves": gloves, "knife": knife}
    return row(**{"kind": "combo", "body": "Nice", "details": details, **changes})
