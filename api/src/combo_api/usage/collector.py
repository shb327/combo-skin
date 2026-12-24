"""Collects the usage counts from the inbox: saves each day's totals so far, and asks for a day's
removal only once it was saved after it was over. A total is saved as it stands and never goes
down, so stopping anywhere loses nothing and counts nothing twice.

Apart from the submissions: a failure of one doesn't stop the other.
"""

import asyncio
import logging
import re
from dataclasses import dataclass
from datetime import date
from typing import Any, Literal, Protocol, get_args

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.admins import clock
from combo_api.catalog.models import Agent, Finish, ItemType
from combo_api.combos.models import Combo
from combo_api.submissions.collector import one_round
from combo_api.submissions.inbox import CollectError, InboxError
from combo_api.usage.models import UsageCollection, UsageCount, UsageDay

logger = logging.getLogger("combo_api.usage")

EVERY_SECONDS: float = 60 * 60
# A day has about 10 pages at the Worker's limit.
MAX_PAGES = 100
# Far more than a day can have.
MAX_TOTAL = 10**9
ROUND_LOCK = 4_100_001
MAP = re.compile(r"[a-z0-9_]{1,32}")

Event = Literal[
    "item_view",
    "combo_view",
    "view_3d",
    "map_pick",
    "agent_pick",
    "playground_open",
    "playground_pick",
    "search",
]
# `not_counting`: the Worker is older than the counts.
UsageError = CollectError | Literal["not_counting"]
# A total's event and target.
Key = tuple[str, str]


class Counts(Protocol):
    async def days(self) -> dict[str, Any]:
        """The days the Worker has totals of, as it answered."""
        ...

    async def totals_of(self, day: date, after: Key | None) -> dict[str, Any]:
        """A day's totals after one of them, as the Worker answered."""
        ...

    async def remove_day(self, day: date) -> None: ...


@dataclass(frozen=True)
class Known:
    """The targets that exist: anyone can send the Worker a made-up one."""

    finishes: set[str]
    combos: set[str]
    agents: set[str]

    def has(self, event: str, target: str) -> bool:
        match event:
            case "item_view" | "playground_pick":
                return target in self.finishes
            case "combo_view" | "view_3d":
                return target in self.combos
            case "agent_pick":
                return target in self.agents
            case "map_pick":
                # The maps are the viewer's: the API has no list of them.
                return MAP.fullmatch(target) is not None
            case _:
                return event in get_args(Event) and target == ""


async def known(db: AsyncSession) -> Known:
    finishes = await db.execute(select(ItemType.kind, ItemType.slug, Finish.slug).join(Finish))
    return Known(
        finishes={"/".join(row) for row in finishes},
        combos=set(await db.scalars(select(Combo.public_id))),
        agents={str(index) for index in await db.scalars(select(Agent.def_index))},
    )


@dataclass(frozen=True)
class Day:
    day: date
    over: bool
    full: bool


def read_days(answer: dict[str, Any]) -> list[Day]:
    try:
        found = [
            Day(date.fromisoformat(one["day"]), one["over"], one["full"]) for one in answer["days"]
        ]
    except KeyError, TypeError, ValueError:
        raise InboxError("bad_answer") from None
    if not all(isinstance(one.over, bool) and isinstance(one.full, bool) for one in found):
        raise InboxError("bad_answer")
    return found


def read_totals(answer: dict[str, Any], after: Key | None) -> tuple[dict[Key, int], bool]:
    """A page's totals, and whether there are more."""
    rows, more = answer.get("counts"), answer.get("more")
    if not isinstance(rows, list) or not isinstance(more, bool) or (more and not rows):
        raise InboxError("bad_answer")
    found: dict[Key, int] = {}
    for row in rows:
        match row:
            # `bool` is an `int` too.
            case [str(event), str(target), int(n)] if n is not True and 0 < n <= MAX_TOTAL:
                key = (event, target)
            case _:
                raise InboxError("bad_answer")
        # Always forward, so a round ends.
        if after is not None and key <= after:
            raise InboxError("bad_answer")
        found[key] = n
        after = key
    return found, more


async def read_day(counts: Counts, day: date) -> dict[Key, int]:
    found: dict[Key, int] = {}
    after: Key | None = None
    for _ in range(MAX_PAGES):
        page, more = read_totals(await counts.totals_of(day, after), after)
        found |= page
        if not more:
            return found
        after = next(reversed(page))
    raise InboxError("bad_answer")


async def save(engine: AsyncEngine, one: Day, totals: dict[Key, int]) -> None:
    """Saves a day's totals, all or none."""
    async with AsyncSession(engine) as db:
        targets = await known(db)
        rows = [
            {"day": one.day, "event": event, "target": target, "n": n}
            for (event, target), n in totals.items()
            if targets.has(event, target)
        ]
        # In parts: a statement takes 65,535 values.
        for start in range(0, len(rows), 5000):
            new = insert(UsageCount).values(rows[start : start + 5000])
            await db.execute(
                new.on_conflict_do_update(
                    index_elements=["day", "event", "target"],
                    set_={"n": func.greatest(UsageCount.n, new.excluded.n)},
                )
            )
        day = insert(UsageDay).values(
            day=one.day, is_full=one.full, is_final=one.over, collected_at=clock.now()
        )
        await db.execute(
            day.on_conflict_do_update(
                index_elements=["day"],
                set_={
                    "is_full": UsageDay.is_full | day.excluded.is_full,
                    "is_final": UsageDay.is_final | day.excluded.is_final,
                    "collected_at": day.excluded.collected_at,
                },
            )
        )
        await db.commit()


async def final_days(engine: AsyncEngine) -> set[date]:
    async with AsyncSession(engine) as db:
        return set(await db.scalars(select(UsageDay.day).where(UsageDay.is_final)))


async def note(engine: AsyncEngine, error: UsageError | None) -> None:
    now = clock.now()
    values: dict[str, Any] = {"last_tried_at": now, "last_error": error}
    if error is None:
        values["last_collected_at"] = now
    async with AsyncSession(engine) as db:
        statement = insert(UsageCollection).values(id=1, **values)
        await db.execute(statement.on_conflict_do_update(index_elements=["id"], set_=values))
        await db.commit()


async def remove(counts: Counts, day: date) -> bool:
    """Asks for a saved day's removal. False when the Worker puts it off to spare its own daily
    limit: a later round asks again."""
    try:
        await counts.remove_day(day)
    except InboxError as refused:
        if refused.status == 429:
            return False
        raise
    return True


async def round_of(engine: AsyncEngine, counts: Counts) -> None:
    try:
        listed = read_days(await counts.days())
    except InboxError as error:
        if error.status == 404:
            raise NotCounting from None
        raise
    saved = await final_days(engine)
    removing = True
    for one in listed:
        if not (one.over and one.day in saved):
            totals = await read_day(counts, one.day)
            try:
                await save(engine, one, totals)
            except Exception:
                raise InboxError("not_saved") from None
        if one.over and removing:
            removing = await remove(counts, one.day)


class NotCounting(Exception):
    """The Worker has no counts yet."""


async def collect(engine: AsyncEngine, counts: Counts) -> None:
    """One round. What goes wrong is noted for the dashboard, not raised."""
    async with one_round(engine, ROUND_LOCK):
        error: UsageError | None = None
        try:
            await round_of(engine, counts)
        except NotCounting:
            error = "not_counting"
        except InboxError as stopped:
            error = stopped.code
        await note(engine, error)
    if error is not None:
        logger.warning("collecting usage counts failed error=%s", error)


async def keep_collecting(engine: AsyncEngine, counts: Counts) -> None:
    """The API's background task: a round at the start and every hour."""
    while True:
        try:
            await collect(engine, counts)
        except Exception as error:
            # Such as no database yet. The next round tries again.
            logger.warning("usage round failed error=%s", type(error).__name__)
        await asyncio.sleep(EVERY_SECONDS)
