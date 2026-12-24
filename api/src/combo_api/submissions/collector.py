"""Collects submissions from the inbox: saves a page, and only then asks for its removal. What
was saved or deleted before is known by its id, so stopping anywhere loses nothing and repeats
nothing. Also deletes what is too old.

Nothing here logs an exception or its text: the database's messages can hold what a visitor
wrote.
"""

import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import and_, delete, or_, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.admins import clock
from combo_api.submissions.inbox import CollectError, Inbox, InboxError
from combo_api.submissions.models import Collection, RemovedSubmission, Submission
from combo_api.submissions.schemas import WAITING, Waiting

logger = logging.getLogger("combo_api.submissions")

EVERY_SECONDS: float = 5 * 60
# A round stops after this many pages; the next one goes on.
MAX_PAGES = 100
KEEP_DONE = timedelta(days=90)
KEEP = timedelta(days=365)
# Longer than the inbox keeps a submission (90 days), so it can't offer a deleted one again.
KEEP_IDS = timedelta(days=100)
# Advisory locks: one round at a time, and no deletion between reading the ids and saving.
ROUND_LOCK = 3_800_001
SAVE_LOCK = 3_800_002


@asynccontextmanager
async def one_round(engine: AsyncEngine, key: int = ROUND_LOCK) -> AsyncIterator[None]:
    """Waits for a round that is already running, in this process or another."""
    async with engine.connect() as connection:
        await connection.execution_options(isolation_level="AUTOCOMMIT")
        await connection.execute(text("SELECT pg_advisory_lock(:key)"), {"key": key})
        try:
            yield
        finally:
            await connection.execute(text("SELECT pg_advisory_unlock(:key)"), {"key": key})


async def lock_saving(db: AsyncSession) -> None:
    """Held until the transaction ends."""
    await db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": SAVE_LOCK})


def read_page(page: dict[str, Any], after: int) -> tuple[list[Waiting], int, int]:
    """The page's readable submissions, how many could not be read, and its last place."""
    items = page.get("items")
    if not isinstance(items, list):
        raise InboxError("bad_answer")
    found: list[Waiting] = []
    unreadable = 0
    for item in items:
        place = item.get("seq") if isinstance(item, dict) else None
        # Always forward, so a round ends.
        if not isinstance(place, int) or place <= after:
            raise InboxError("bad_answer")
        after = place
        try:
            found.append(WAITING.validate_python(item))
        except ValidationError:
            unreadable += 1
    return found, unreadable, after


async def save(engine: AsyncEngine, items: list[Waiting]) -> int:
    """Saves the ones never seen before. Returns how many that was."""
    now = clock.now()
    ids = [item.id for item in items]
    async with AsyncSession(engine) as db:
        await lock_saving(db)
        deleted = set(
            await db.scalars(select(RemovedSubmission.id).where(RemovedSubmission.id.in_(ids)))
        )
        rows = [
            {
                "id": item.id,
                "kind": item.kind,
                "body": item.body.description or "",
                "contact": item.body.contact,
                "details": item.body.details(),
                "received_at": item.received_at,
                "collected_at": now,
            }
            for item in items
            if item.id not in deleted
        ]
        saved: list[UUID] = []
        if rows:
            statement = insert(Submission).values(rows).on_conflict_do_nothing()
            saved = list(await db.scalars(statement.returning(Submission.id)))
        await db.commit()
    return len(saved)


async def note(engine: AsyncEngine, error: CollectError | None, unreadable: int) -> None:
    now = clock.now()
    values: dict[str, Any] = {"last_tried_at": now, "last_error": error}
    if error is None:
        values |= {"last_collected_at": now, "unreadable": unreadable}
    async with AsyncSession(engine) as db:
        statement = insert(Collection).values(id=1, **values)
        await db.execute(statement.on_conflict_do_update(index_elements=["id"], set_=values))
        await db.commit()


async def collect(engine: AsyncEngine, inbox: Inbox) -> None:
    """One round. What goes wrong is noted for the dashboard, not raised."""
    async with one_round(engine):
        saved = unreadable = after = 0
        error: CollectError | None = None
        try:
            for _ in range(MAX_PAGES):
                items, unread, last = read_page(await inbox.waiting(after), after)
                if last == after:
                    break
                after = last
                unreadable += unread
                if items:
                    try:
                        saved += await save(engine, items)
                    except Exception:
                        raise InboxError("not_saved") from None
                    await inbox.remove([str(item.id) for item in items])
        except InboxError as stopped:
            error = stopped.code
        await note(engine, error, unreadable)
    if saved or unreadable:
        logger.info("submissions collected saved=%d unreadable=%d", saved, unreadable)
    if error is not None:
        logger.warning("collecting submissions failed error=%s", error)


async def forget(db: AsyncSession, kind: str, submission_id: UUID) -> bool:
    """Deletes a submission of this kind and keeps its id. False when there is none. The caller
    commits."""
    await lock_saving(db)
    return bool(await _forget(db, and_(Submission.kind == kind, Submission.id == submission_id)))


async def _forget(db: AsyncSession, which: Any) -> int:
    gone = list(await db.scalars(delete(Submission).where(which).returning(Submission.id)))
    if gone:
        now = clock.now()
        rows = [{"id": one, "removed_at": now} for one in gone]
        await db.execute(insert(RemovedSubmission).values(rows).on_conflict_do_nothing())
    return len(gone)


async def expire(engine: AsyncEngine) -> None:
    """Deletes what was done or sent too long ago, and the ids no longer needed."""
    now: datetime = clock.now()
    async with AsyncSession(engine) as db:
        await lock_saving(db)
        gone = await _forget(
            db, or_(Submission.done_at < now - KEEP_DONE, Submission.received_at < now - KEEP)
        )
        await db.execute(
            delete(RemovedSubmission).where(RemovedSubmission.removed_at < now - KEEP_IDS)
        )
        await db.commit()
    if gone:
        logger.info("submissions expired count=%d", gone)


async def keep_collecting(engine: AsyncEngine, inbox: Inbox | None) -> None:
    """The API's background task: a round at the start and every five minutes. Without an inbox
    it only deletes what is too old."""
    while True:
        try:
            await expire(engine)
            if inbox is not None:
                await collect(engine, inbox)
        except Exception as error:
            # Such as no database yet. The next round tries again.
            logger.warning("submissions round failed error=%s", type(error).__name__)
        await asyncio.sleep(EVERY_SECONDS)
