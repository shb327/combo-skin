"""Load the groups file into the database. Groups are frozen once imported (spec 020): the
import adds groups, adds seeds for item types a group did not cover yet and updates sources, and
refuses a file that changes a group's name, kind or finish or removes a seed. A changed example
seed is taken, and the combos that use it move to the new one (spec 037). A group the file leaves
out is removed, with its seeds, if no combo uses it, and refused while one does (spec 035)."""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from sqlalchemy import ColumnElement, and_, delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

import combo_api.admins.models  # noqa: F401  (combos refer to admins; saving one needs the table)
from combo_api.admins import clock
from combo_api.catalog.models import Finish, ItemType
from combo_api.combos.models import Combo
from combo_api.patterns.data import (
    Catalog,
    Group,
    GroupsFile,
    PatternError,
    catalog_from_db,
    problems_with,
)
from combo_api.patterns.models import PatternGroup, PatternGroupSeed


@dataclass
class SeedChange:
    """An example seed the file changes, and the public ids of the combos it moves."""

    group: str
    type_slug: str
    before: int
    after: int
    moved: list[str] = field(default_factory=list)


@dataclass
class Counts:
    inserted: int = 0
    updated: int = 0
    unchanged: int = 0
    # Slugs of the groups the file left out and the import removes, in slug order.
    removed: list[str] = field(default_factory=list)
    # In file order, then by item type.
    seed_changes: list[SeedChange] = field(default_factory=list)


def sources_of(group: Group) -> list[dict[str, Any]]:
    return [source.model_dump(mode="json") for source in group.sources]


async def users_of(db: AsyncSession, row: PatternGroup) -> list[Combo]:
    """The combos, in any status, whose knife or gloves link the group."""
    found = await db.scalars(
        select(Combo)
        .where(or_(Combo.knife_pattern_group_id == row.id, Combo.glove_pattern_group_id == row.id))
        .order_by(Combo.public_id)
    )
    return list(found)


def removal_refused(slug: str, users: list[Combo]) -> str:
    named = ", ".join(f"{combo.public_id} ({combo.status})" for combo in users)
    uses = "combo uses" if len(users) == 1 else "combos use"
    return f"{slug}: removed from the file, but {len(users)} {uses} it: {named}"


def frozen_changes(group: Group, row: PatternGroup, seeds: dict[str, int], slug: str) -> list[str]:
    """What a file may not change in an imported group; empty when it changes nothing frozen."""
    changes = [
        f"{slug}: {label} changed from {before!r} to {after!r}"
        for label, before, after in (
            ("name", row.name, group.name),
            ("kind", row.kind, group.kind),
            ("finish", row.finish_slug, group.finish),
        )
        if before != after
    ]
    for type_slug, seed in sorted(seeds.items()):
        if type_slug not in group.seeds:
            changes.append(f"{slug}: {type_slug}'s seed {seed} removed")
    return changes


def uses(row: PatternGroup, change: SeedChange) -> ColumnElement[bool]:
    """Whether a combo's item of the group's kind links the group, is of the change's item type
    and has the old seed. Without the link or the old seed, its seeds are the owner's own."""
    side = row.kind
    finishes = (
        select(Finish.id)
        .join(ItemType)
        .where(ItemType.kind == side, ItemType.slug == change.type_slug)
    )
    return and_(
        getattr(Combo, f"{side}_pattern_group_id") == row.id,
        getattr(Combo, f"{side}_finish_id").in_(finishes),
        getattr(Combo, f"{side}_seeds").contains([change.before]),
    )


async def move_combos(
    db: AsyncSession, changes: list[tuple[PatternGroup, SeedChange]], now: datetime, *, check: bool
) -> None:
    """Give the combos that use a changed seed the new one, unless `check`, and name them in the
    change. A moved combo's version goes up, so an edit form opened before is refused."""
    if not changes:
        return
    used = [uses(row, change) for row, change in changes]
    query = select(Combo, *used).where(or_(*used)).order_by(Combo.id)
    if not check:
        # Locked in id order, as every combo lock is (`queries.lock`), and read afresh: an edit
        # being saved finishes first, and what it saved decides.
        query = query.with_for_update(of=Combo).execution_options(populate_existing=True)
    for combo, *moves in (await db.execute(query)).all():
        for (row, change), moved in zip(changes, moves, strict=True):
            if not moved:
                continue
            change.moved.append(combo.public_id)
            if not check:
                column = f"{row.kind}_seeds"
                kept = set(getattr(combo, column)) - {change.before}
                setattr(combo, column, sorted(kept | {change.after}))
        if not check:
            combo.version += 1
            combo.updated_at = now
    for _, change in changes:
        change.moved.sort()


async def import_groups(
    db: AsyncSession, groups: GroupsFile, catalog: Catalog | None = None, *, check: bool = False
) -> Counts:
    """Check the file against the catalog and the imported groups, then write it, unless `check`.
    Nothing is written when anything is refused. The caller commits."""
    problems = problems_with(groups, catalog or await catalog_from_db(db))
    rows = {row.slug: row for row in await db.scalars(select(PatternGroup))}
    seeds: dict[int, dict[str, int]] = {}
    for seed in await db.scalars(select(PatternGroupSeed)):
        seeds.setdefault(seed.group_id, {})[seed.type_slug] = seed.seed
    by_slug = {group.slug: group for group in groups.groups}
    removed: list[PatternGroup] = []
    for slug, row in sorted(rows.items()):
        group = by_slug.get(slug)
        if group is not None:
            problems += frozen_changes(group, row, seeds.get(row.id, {}), slug)
        elif users := await users_of(db, row):
            problems.append(removal_refused(slug, users))
        else:
            removed.append(row)
    if problems:
        raise PatternError(problems)

    counts = Counts(removed=[row.slug for row in removed])
    if removed and not check:
        # Seeds go with their group (ON DELETE CASCADE). A combo linked since the check above
        # makes this fail on its foreign key, and the whole import rolls back.
        await db.execute(
            delete(PatternGroup).where(PatternGroup.id.in_([row.id for row in removed]))
        )
    now = clock.now()
    changes = [
        (rows[group.slug], SeedChange(group.slug, type_slug, seed, group.seeds[type_slug]))
        for group in groups.groups
        if group.slug in rows
        for type_slug, seed in sorted(seeds.get(rows[group.slug].id, {}).items())
        if group.seeds[type_slug] != seed
    ]
    await move_combos(db, changes, now, check=check)
    counts.seed_changes = [change for _, change in changes]
    if not check:
        for row, change in changes:
            await db.execute(
                update(PatternGroupSeed)
                .where(
                    PatternGroupSeed.group_id == row.id,
                    PatternGroupSeed.type_slug == change.type_slug,
                )
                .values(seed=change.after)
            )
    reseeded = {row.id for row, _ in changes}
    for position, group in enumerate(groups.groups, start=1):
        existing = rows.get(group.slug)
        if existing is None:
            counts.inserted += 1
            if check:
                continue
            row = PatternGroup(
                slug=group.slug,
                name=group.name,
                kind=group.kind,
                finish_slug=group.finish,
                position=position,
                sources=sources_of(group),
                updated_at=now,
            )
            db.add(row)
            await db.flush()
            db.add_all(
                PatternGroupSeed(group_id=row.id, type_slug=t, seed=s)
                for t, s in group.seeds.items()
            )
            continue
        row = existing
        stored = seeds.get(row.id, {})
        added = {t: s for t, s in group.seeds.items() if t not in stored}
        changed = (
            added
            or row.id in reseeded
            or row.sources != sources_of(group)
            or row.position != position
        )
        if not changed:
            counts.unchanged += 1
            continue
        counts.updated += 1
        if check:
            continue
        db.add_all(PatternGroupSeed(group_id=row.id, type_slug=t, seed=s) for t, s in added.items())
        row.sources = sources_of(group)
        row.position = position
        row.updated_at = now
    await db.flush()
    return counts
