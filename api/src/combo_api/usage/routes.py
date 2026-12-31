"""Admin endpoints for the usage counts. Every route depends on `require_admin`."""

from collections import Counter
from collections.abc import Callable
from datetime import date, timedelta
from typing import Annotated, Any, Literal, Self

from fastapi import APIRouter, Query, Request, status
from pydantic import BaseModel, model_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.admins import clock
from combo_api.admins.deps import ADMIN_RESPONSES, AdminDep, Session, error_response, refuse
from combo_api.catalog.images import copy_url
from combo_api.catalog.models import Agent, Finish, ItemType
from combo_api.combos.models import Combo
from combo_api.combos.queries import PUBLISHED
from combo_api.screenshots.models import ComboScreenshot
from combo_api.screenshots.shapes import ImageBase, screenshot_out
from combo_api.usage import collector
from combo_api.usage.models import UsageCollection, UsageCount, UsageDay
from combo_api.usage.schemas import (
    ItemName,
    Library,
    Numbers,
    PickedAgent,
    PickedFinish,
    PickedMap,
    Popular,
    PopularCombo,
    PopularCombos,
    PopularFinish,
    PopularFinishes,
    ShownFinish,
    Stats,
    StatsDay,
    StatsSummary,
)

router = APIRouter(prefix="/admin/stats", tags=["admin"], responses=ADMIN_RESPONSES)

Range = Literal["7", "30", "90", "all"]
POPULAR = 10
PICKED = 5
# The longest period of a report, in days.
LONGEST = 366
# The five numbers of a day, by their event.
NUMBERS = {
    "item_view": "item_views",
    "combo_view": "combo_views",
    "view_3d": "views_3d",
    "playground_open": "playground_opens",
    "search": "searches",
}
# Per target, how often.
Tally = Counter[str]
FinishRow = tuple[Finish, ItemType]


def today() -> date:
    """The Worker's day, in UTC."""
    return clock.now().date()


class Period(BaseModel):
    """Whole days, both ends included."""

    first: date
    last: date

    @property
    def length(self) -> int:
        return (self.last - self.first).days + 1

    @model_validator(mode="after")
    def check(self) -> Self:
        if self.first > self.last:
            raise ValueError("first is after last")
        if self.last >= today():
            raise ValueError("last must be before today")
        if self.length > LONGEST:
            raise ValueError(f"at most {LONGEST} days")
        return self


async def counted_from(db: AsyncSession) -> date | None:
    """The first day ever counted, or None when nothing was."""
    return await db.scalar(select(func.min(UsageCount.day)))


async def days_of(
    db: AsyncSession, first: date, last: date, grows: Callable[[date], bool]
) -> list[StatsDay]:
    """Each day's numbers. `grows` says whether a day that wasn't saved yet can still get any."""
    rows = await db.execute(
        select(UsageCount.day, UsageCount.event, func.sum(UsageCount.n))
        .where(UsageCount.day.between(first, last), UsageCount.event.in_(NUMBERS))
        .group_by(UsageCount.day, UsageCount.event)
    )
    numbers: dict[date, dict[str, int]] = {}
    for day, event, n in rows:
        numbers.setdefault(day, {})[NUMBERS[event]] = int(n)
    found = await db.scalars(select(UsageDay).where(UsageDay.day.between(first, last)))
    saved = {row.day: row for row in found}
    days = [first + timedelta(days=i) for i in range((last - first).days + 1)]
    return [
        StatsDay(
            day=day,
            full=day in saved and saved[day].is_full,
            unfinished=not saved[day].is_final if day in saved else grows(day),
            **numbers.get(day, {}),
        )
        for day in days
    ]


def add_up(days: list[StatsDay]) -> Numbers:
    return Numbers(**{name: sum(getattr(day, name) for day in days) for name in NUMBERS.values()})


async def tallies(db: AsyncSession, first: date, last: date) -> dict[str, Tally]:
    """Each event's total per target."""
    rows = await db.execute(
        select(UsageCount.event, UsageCount.target, func.sum(UsageCount.n))
        .where(UsageCount.day.between(first, last), UsageCount.target != "")
        .group_by(UsageCount.event, UsageCount.target)
    )
    found: dict[str, Tally] = {}
    for event, target, n in rows:
        found.setdefault(event, Counter())[target] = int(n)
    return found


def top(by: Tally, then: Tally, count: int, among: Callable[[str], bool]) -> list[str]:
    """The targets with the highest totals. Equal ones in a fixed order."""
    found = [target for target in by if among(target)]
    return sorted(found, key=lambda target: (-by[target], -then[target], target))[:count]


async def finishes(db: AsyncSession) -> dict[str, FinishRow]:
    """The catalog, by the counts' targets."""
    rows = await db.execute(select(Finish, ItemType).join(ItemType))
    return {f"{kind.kind}/{kind.slug}/{finish.slug}": (finish, kind) for finish, kind in rows}


def name_of(row: FinishRow) -> ItemName:
    finish, kind = row
    return ItemName(type_name=kind.name, display_name=finish.display_name)


def shown(row: FinishRow, images: str) -> dict[str, Any]:
    finish, kind = row
    return ShownFinish(
        **name_of(row).model_dump(),
        kind="glove" if kind.kind == "glove" else "knife",
        type_slug=kind.slug,
        finish_slug=finish.slug,
        image_url=copy_url(images, finish.image_url),
        fallback_image_url=finish.image_url,
    ).model_dump()


async def popular(
    db: AsyncSession, catalog: dict[str, FinishRow], counted: dict[str, Tally], images: str
) -> Popular:
    """The combos, gloves and knives with the highest totals."""
    none: Tally = Counter()
    combo_views, combo_views_3d = counted.get("combo_view", none), counted.get("view_3d", none)
    rows = await db.execute(
        select(Combo, ComboScreenshot)
        .outerjoin(ComboScreenshot, ComboScreenshot.combo_id == Combo.id)
        .where(Combo.public_id.in_(combo_views.keys() | combo_views_3d.keys()))
    )
    combos = {combo.public_id: (combo, shot) for combo, shot in rows}
    targets = {finish.id: target for target, (finish, _) in catalog.items()}

    def combo_out(public_id: str) -> PopularCombo:
        combo, shot = combos[public_id]
        return PopularCombo(
            id=public_id,
            glove=name_of(catalog[targets[combo.glove_finish_id]]),
            knife=name_of(catalog[targets[combo.knife_finish_id]]),
            screenshot=screenshot_out(public_id, shot, images),
            views=combo_views[public_id],
            views_3d=combo_views_3d[public_id],
        )

    def popular_combos(by: Tally, then: Tally) -> list[PopularCombo]:
        return [combo_out(one) for one in top(by, then, POPULAR, combos.__contains__)]

    item_views = counted.get("item_view", none)
    item_views_3d: Tally = Counter()
    for public_id, (combo, _) in combos.items():
        if public_id in combo_views_3d:
            for finish_id in (combo.glove_finish_id, combo.knife_finish_id):
                item_views_3d[targets[finish_id]] += combo_views_3d[public_id]

    def popular_finishes(kind: str) -> PopularFinishes:
        def ranked(by: Tally, then: Tally) -> list[PopularFinish]:
            return [
                PopularFinish(
                    **shown(catalog[one], images),
                    views=item_views[one],
                    views_3d=item_views_3d[one],
                )
                for one in top(
                    by, then, POPULAR, lambda t: t in catalog and t.startswith(f"{kind}/")
                )
            ]

        return PopularFinishes(
            by_views=ranked(item_views, item_views_3d),
            by_3d_views=ranked(item_views_3d, item_views),
        )

    return Popular(
        combos=PopularCombos(
            by_views=popular_combos(combo_views, combo_views_3d),
            by_3d_views=popular_combos(combo_views_3d, combo_views),
        ),
        gloves=popular_finishes("glove"),
        knives=popular_finishes("knife"),
    )


@router.get("")
async def usage_stats(
    current: AdminDep,
    db: Session,
    request: Request,
    images: ImageBase,
    which: Annotated[Range, Query(alias="range")] = "30",
) -> Stats:
    """What was opened on the website in the last days, today included, or in all."""
    last = today()
    began = await counted_from(db)
    first = began if which == "all" else last - timedelta(days=int(which) - 1)
    days = [] if first is None else await days_of(db, first, last, last.__eq__)
    counted = {} if first is None else await tallies(db, first, last)

    def tally(event: collector.Event) -> Tally:
        return counted.get(event, Counter())

    catalog = await finishes(db)
    most = await popular(db, catalog, counted, images)
    none: Tally = Counter()
    picks, maps, agents = tally("playground_pick"), tally("map_pick"), tally("agent_pick")
    names = {
        str(index): name
        for index, name in await db.execute(
            select(Agent.def_index, Agent.name).where(Agent.def_index.in_(map(int, agents)))
        )
    }
    state = await db.get(UsageCollection, 1, populate_existing=True)
    return Stats(
        totals=add_up(days),
        days=days,
        counted_from=began,
        combos=most.combos,
        gloves=most.gloves,
        knives=most.knives,
        playground=[
            PickedFinish(**shown(catalog[one], images), picks=picks[one])
            for one in top(picks, none, PICKED, catalog.__contains__)
        ],
        maps=[
            PickedMap(id=one, picks=maps[one]) for one in top(maps, none, PICKED, lambda _: True)
        ],
        agents=[
            PickedAgent(def_index=int(one), name=names[one], picks=agents[one])
            for one in top(agents, none, PICKED, names.__contains__)
        ],
        collecting=request.app.state.inbox is not None,
        last_collected_at=state.last_collected_at if state else None,
        last_error=state.last_error if state else None,
    )


@router.get("/summary")
async def usage_summary(
    current: AdminDep, db: Session, images: ImageBase, period: Annotated[Period, Query()]
) -> StatsSummary:
    """The numbers of a report: what was opened on the website in a period of whole days, and in
    as many days just before."""
    first, last, length = period.first, period.last, timedelta(days=period.length)
    began = await counted_from(db)
    state = await db.get(UsageCollection, 1, populate_existing=True)
    collected = state.last_collected_at.date() if state and state.last_collected_at else None

    def grows(day: date) -> bool:
        """Over, but its counts may still be waiting to be collected."""
        return began is not None and began <= day and (collected is None or collected <= day)

    days = await days_of(db, first, last, grows)
    before = None
    if began is not None and first - began >= length:
        before = add_up(await days_of(db, first - length, first - timedelta(days=1), grows))
    catalog = await finishes(db)
    most = await popular(db, catalog, await tallies(db, first, last), images)
    in_game = Counter(
        kind.kind for finish, kind in catalog.values() if finish.active and kind.active
    )
    return StatsSummary(
        first=first,
        last=last,
        made_on=today(),
        counted_from=began,
        totals=add_up(days),
        before=before,
        days=days,
        library=Library(
            combos=await db.scalar(select(func.count()).select_from(Combo).where(PUBLISHED)) or 0,
            gloves=in_game["glove"],
            knives=in_game["knife"],
        ),
        combos=most.combos,
        gloves=most.gloves,
        knives=most.knives,
    )


@router.post(
    "/collect",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={status.HTTP_409_CONFLICT: error_response("`collecting_off`")},
)
async def collect_usage(current: AdminDep, request: Request) -> None:
    """Collect the counts now. A failure is in `GET /admin/stats`, as for a round of the API's
    own."""
    if request.app.state.inbox is None:
        raise refuse(status.HTTP_409_CONFLICT, "collecting_off")
    await collector.collect(request.app.state.engine, request.app.state.inbox)
