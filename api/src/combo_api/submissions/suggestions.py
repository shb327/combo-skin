"""Admin endpoints for the combos visitors suggest: one entry for each pair, with every message
about it. Nothing here makes a combo. Every route depends on `require_admin`."""

import logging
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Query, status
from sqlalchemy import Select, func, select, tuple_, update
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.admins import clock
from combo_api.admins.deps import ADMIN_RESPONSES, AdminDep, Session, error_response, refuse
from combo_api.catalog.images import copy_url
from combo_api.catalog.models import Finish, ItemType
from combo_api.combos.models import Combo
from combo_api.screenshots.shapes import ImageBase
from combo_api.submissions import collector
from combo_api.submissions.models import Submission
from combo_api.submissions.schemas import (
    NewestMessage,
    OwnCombo,
    Resolved,
    ResolveRequest,
    SuggestedFinish,
    SuggestedItem,
    SuggestedPair,
    SuggestionMessage,
    SuggestionPage,
)

logger = logging.getLogger("combo_api.submissions")
router = APIRouter(prefix="/admin/suggestions", tags=["admin"], responses=ADMIN_RESPONSES)

PAGE = 50
MESSAGES = 50
KIND = "combo"
NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: error_response("`suggestion_not_found`")
}

# A finish by its kind and slugs, and a pair by its `details`.
Slugs = tuple[str, str, str]
Finishes = dict[Slugs, tuple[Finish, ItemType]]


def sides(details: dict[str, Any]) -> tuple[Slugs, Slugs]:
    """The gloves and the knife of a pair. The catalog's kinds: a knife sent as gloves is looked
    for among the gloves, and not found."""
    gloves, knife = details["gloves"], details["knife"]
    return (
        ("glove", gloves["type"], gloves["finish"]),
        ("knife", knife["type"], knife["finish"]),
    )


def newest_of_pairs() -> Select[Any]:
    """Each pair's newest message, with how many the pair has and how many of them are new."""
    pair = Submission.details
    ranked = (
        select(
            Submission.id,
            Submission.received_at,
            Submission.details,
            func.count().over(partition_by=pair).label("count"),
            func.count().filter(Submission.done_at.is_(None)).over(partition_by=pair).label("new"),
            func.row_number()
            .over(
                partition_by=pair,
                order_by=(Submission.received_at.desc(), Submission.id.desc()),
            )
            .label("place"),
        )
        .where(Submission.kind == KIND)
        .subquery()
    )
    return select(ranked).where(ranked.c.place == 1)


async def messages_of(db: AsyncSession, pairs: list[Any]) -> dict[tuple[Slugs, Slugs], Any]:
    """The messages of these pairs, at most 50 of each: new ones first, then the newest."""
    ranked = (
        select(
            Submission.id,
            func.row_number()
            .over(
                partition_by=Submission.details,
                order_by=(
                    Submission.done_at.is_not(None),
                    Submission.received_at.desc(),
                    Submission.id.desc(),
                ),
            )
            .label("place"),
        )
        .where(Submission.kind == KIND, Submission.details.in_(pairs))
        .subquery()
    )
    rows = await db.scalars(
        select(Submission)
        .join(ranked, ranked.c.id == Submission.id)
        .where(ranked.c.place <= MESSAGES)
        .order_by(ranked.c.place)
    )
    found: dict[tuple[Slugs, Slugs], list[Submission]] = {}
    for row in rows:
        found.setdefault(sides(row.details), []).append(row)
    return found


async def finishes_of(db: AsyncSession, wanted: set[Slugs]) -> Finishes:
    slugs = tuple_(ItemType.kind, ItemType.slug, Finish.slug)
    rows = await db.execute(select(Finish, ItemType).join(ItemType).where(slugs.in_(wanted)))
    return {(kind.kind, kind.slug, finish.slug): (finish, kind) for finish, kind in rows}


async def combos_of(db: AsyncSession, pairs: set[tuple[int, int]]) -> dict[tuple[int, int], Combo]:
    """The owner's combos of these pairs of finish ids, in any status."""
    ids = tuple_(Combo.glove_finish_id, Combo.knife_finish_id)
    rows = await db.scalars(select(Combo).where(ids.in_(pairs)))
    return {(row.glove_finish_id, row.knife_finish_id): row for row in rows}


def finish_out(slugs: Slugs, finishes: Finishes, base_url: str) -> SuggestedFinish:
    _, type_slug, finish_slug = slugs
    item = None
    if slugs in finishes:
        finish, item_type = finishes[slugs]
        item = SuggestedItem(
            type_name=item_type.name,
            display_name=finish.display_name,
            image_url=copy_url(base_url, finish.image_url),
            fallback_image_url=finish.image_url,
            active=finish.active and item_type.active,
        )
    return SuggestedFinish(type_slug=type_slug, finish_slug=finish_slug, item=item)


def message_out(row: Submission) -> SuggestionMessage:
    return SuggestionMessage(
        id=row.id,
        description=row.body or None,
        contact=row.contact,
        received_at=row.received_at,
        resolved_at=row.done_at,
    )


@router.get("", responses=NOT_FOUND)
async def list_suggestions(
    current: AdminDep,
    db: Session,
    images: ImageBase,
    status: Annotated[Literal["new", "resolved", "all"], Query()] = "new",
    before: Annotated[UUID | None, Query()] = None,
) -> SuggestionPage:
    """Suggested pairs, 50 at a time, the one with the newest message first. A pair is new while
    any of its messages is."""
    query = newest_of_pairs()
    found = query.selected_columns
    if status != "all":
        query = query.where(found.new > 0 if status == "new" else found.new == 0)
    if before is not None:
        last = await db.get(Submission, before)
        if last is None or last.kind != KIND:
            raise refuse(404, "suggestion_not_found")
        query = query.where(tuple_(found.received_at, found.id) < tuple_(last.received_at, last.id))
    query = query.order_by(found.received_at.desc(), found.id.desc()).limit(PAGE + 1)
    rows = (await db.execute(query)).all()
    shown = rows[:PAGE]

    pairs = [sides(row.details) for row in shown]
    messages = await messages_of(db, [row.details for row in shown])
    finishes = await finishes_of(db, {side for pair in pairs for side in pair})
    ids = {
        pair: (finishes[pair[0]][0].id, finishes[pair[1]][0].id)
        for pair in pairs
        if pair[0] in finishes and pair[1] in finishes
    }
    combos = await combos_of(db, set(ids.values()))

    def pair_out(row: Any, pair: tuple[Slugs, Slugs]) -> SuggestedPair:
        combo = combos.get(ids[pair]) if pair in ids else None
        return SuggestedPair(
            gloves=finish_out(pair[0], finishes, images),
            knife=finish_out(pair[1], finishes, images),
            combo=combo
            and OwnCombo(id=combo.public_id, status=combo.status, rating=float(combo.rating)),
            count=row.count,
            newest=NewestMessage(id=row.id, received_at=row.received_at),
            messages=[message_out(one) for one in messages.get(pair, [])],
        )

    return SuggestionPage(
        pairs=[pair_out(row, pair) for row, pair in zip(shown, pairs, strict=True)],
        more=len(rows) > PAGE,
    )


@router.post("/resolve")
async def resolve_suggestions(change: ResolveRequest, current: AdminDep, db: Session) -> Resolved:
    """Resolve messages, or mark them new again. Those that are so already keep their date, and
    ids that are gone are ignored."""
    done = Submission.done_at
    ids = await db.scalars(
        update(Submission)
        .where(Submission.kind == KIND, Submission.id.in_(change.ids))
        .where(done.is_(None) if change.resolved else done.is_not(None))
        .values(done_at=clock.now() if change.resolved else None)
        .returning(Submission.id)
        .execution_options(synchronize_session=False)
    )
    changed = [str(one) for one in ids]
    await db.commit()
    logger.info(
        "suggestions changed admin=%s resolved=%s ids=%s",
        current.username,
        change.resolved,
        ",".join(changed),
    )
    return Resolved(changed=len(changed))


@router.delete("/{suggestion_id}", status_code=status.HTTP_204_NO_CONTENT, responses=NOT_FOUND)
async def remove_suggestion(suggestion_id: UUID, current: AdminDep, db: Session) -> None:
    """Delete one message. Its id alone is kept, so collecting can't bring it back."""
    if not await collector.forget(db, KIND, suggestion_id):
        raise refuse(status.HTTP_404_NOT_FOUND, "suggestion_not_found")
    await db.commit()
    logger.info("suggestion deleted admin=%s id=%s", current.username, suggestion_id)
