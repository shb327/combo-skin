"""A stand-in for the inbox Worker's counts, and the rows these tests commit."""

from collections.abc import Callable
from datetime import date, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions.inbox import InboxError
from combo_api.usage.models import UsageCollection, UsageCount, UsageDay

Totals = dict[tuple[str, str], int]


class FakeCounts:
    """The Worker's totals of each day; `fail` raises before or after a step, like a connection
    that breaks there."""

    def __init__(self, page: int = 1000) -> None:
        self.totals: dict[date, Totals] = {}
        self.over: set[date] = set()
        self.full: set[date] = set()
        self.page = page
        self.calls: list[str] = []
        self.fail: dict[str, InboxError] = {}
        self.before: Callable[[str], None] = lambda step: None

    def _step(self, step: str) -> None:
        self.calls.append(step)
        self.before(step)
        if step in self.fail:
            raise self.fail.pop(step)

    async def days(self) -> dict[str, Any]:
        self._step("days")
        return {
            "days": [
                {"day": day.isoformat(), "over": day in self.over, "full": day in self.full}
                for day in sorted(self.totals)
            ]
        }

    async def totals_of(self, day: date, after: tuple[str, str] | None) -> dict[str, Any]:
        self._step("totals")
        rows = sorted((*key, n) for key, n in self.totals[day].items())
        rest = [row for row in rows if after is None or row[:2] > after]
        return {"counts": [list(row) for row in rest[: self.page]], "more": len(rest) > self.page}

    async def remove_day(self, day: date) -> None:
        self._step("remove")
        if day not in self.over:
            raise InboxError("unreachable", 409)
        self.totals.pop(day, None)
        self._step("removed")


async def clean(engine: AsyncEngine) -> None:
    async with AsyncSession(engine) as db:
        for table in (UsageCount, UsageDay, UsageCollection):
            await db.execute(delete(table))
        await db.commit()


async def saved(engine: AsyncEngine) -> dict[date, Totals]:
    found: dict[date, Totals] = {}
    async with AsyncSession(engine) as db:
        for row in await db.scalars(select(UsageCount)):
            found.setdefault(row.day, {})[(row.event, row.target)] = row.n
    return found


async def days(engine: AsyncEngine) -> dict[date, tuple[bool, bool]]:
    """Each saved day: whether it's final, and whether it was full."""
    async with AsyncSession(engine) as db:
        return {row.day: (row.is_final, row.is_full) for row in await db.scalars(select(UsageDay))}


def counted(day: date, event: str, target: str = "", n: int = 1) -> UsageCount:
    return UsageCount(day=day, event=event, target=target, n=n)


def day_row(day: date, *, final: bool = True, full: bool = False, at: datetime) -> UsageDay:
    return UsageDay(day=day, is_final=final, is_full=full, collected_at=at)


def before(day: date, count: int) -> date:
    return day - timedelta(days=count)
