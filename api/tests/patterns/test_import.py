"""Importing groups: inserts and additions; frozen once imported, except that a group no combo
uses may be left out and is then removed (spec 035)."""

from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.combos.models import Combo
from combo_api.patterns.__main__ import summary
from combo_api.patterns.data import PatternError
from combo_api.patterns.importer import Counts, import_groups
from combo_api.patterns.models import PatternGroup, PatternGroupSeed
from tests.combos.support import create, logged_in
from tests.patterns.support import SOURCE, group, groups_file

GOLD_GEM = group("gold-gem", name="Gold Gem", seeds={"karambit": 896, "m9-bayonet": 739})
# A glove group: the committed file has none.
KIMONO = group(
    "kimono-pick",
    name="Kimono Pick",
    kind="glove",
    finish="crimson-kimono",
    seeds={"specialist": 5},
)


async def stored(db: AsyncSession) -> dict[str, dict[str, int]]:
    rows = await db.execute(
        select(PatternGroup.slug, PatternGroupSeed.type_slug, PatternGroupSeed.seed).join(
            PatternGroupSeed
        )
    )
    found: dict[str, dict[str, int]] = {}
    for slug, type_slug, seed in rows:
        found.setdefault(slug, {})[type_slug] = seed
    return found


async def count(db: AsyncSession) -> int:
    return await db.scalar(select(func.count()).select_from(PatternGroup)) or 0


@pytest.mark.anyio
async def test_import_inserts_and_is_safe_to_run_again(catalog: AsyncSession) -> None:
    counts = await import_groups(catalog, groups_file())
    assert (counts.inserted, counts.updated, counts.unchanged) == (1, 0, 0)
    assert await stored(catalog) == {"blue-gem": {"karambit": 387, "m9-bayonet": 601}}
    row = await catalog.scalar(select(PatternGroup))
    assert row is not None
    first = row.updated_at
    again = await import_groups(catalog, groups_file())
    assert (again.inserted, again.updated, again.unchanged) == (0, 0, 1)
    await catalog.refresh(row)
    assert row.updated_at == first


@pytest.mark.anyio
async def test_additions_are_imported(catalog: AsyncSession) -> None:
    await import_groups(catalog, groups_file())
    row = await catalog.scalar(select(PatternGroup))
    assert row is not None
    first = row.updated_at
    seeds = {"karambit": 387, "m9-bayonet": 601, "bayonet": 555}
    changed = {**SOURCE, "url": "https://example.com/moved", "checked": "2026-12-01"}
    counts = await import_groups(
        catalog,
        groups_file(group(seeds=seeds, sources=[changed]), group("gold-gem", name="Gold Gem")),
    )
    assert (counts.inserted, counts.updated) == (1, 1)
    assert (await stored(catalog))["blue-gem"] == seeds
    await catalog.refresh(row)
    assert row.sources == [changed]
    assert row.updated_at > first
    assert await count(catalog) == 2


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("changed", "frozen"),
    [
        (group(name="Blue Gems"), "name"),
        (group(kind="glove", seeds={"hydra": 387}), "kind"),
        (group(finish="fade", seeds={"karambit": 387, "m9-bayonet": 601}), "finish"),
        (group(seeds={"karambit": 388, "m9-bayonet": 601}), "karambit's seed"),
        (group(seeds={"karambit": 387}), "m9-bayonet's seed"),
    ],
)
async def test_imported_groups_are_frozen(
    catalog: AsyncSession, changed: dict[str, Any], frozen: str
) -> None:
    await import_groups(catalog, groups_file())
    before = await stored(catalog)
    with pytest.raises(PatternError) as refused:
        await import_groups(catalog, groups_file(changed))
    assert "blue-gem" in str(refused.value)
    assert frozen in str(refused.value)
    assert await stored(catalog) == before
    assert await count(catalog) == 1


@pytest.mark.anyio
async def test_a_refused_file_writes_nothing(catalog: AsyncSession) -> None:
    with pytest.raises(PatternError):
        await import_groups(catalog, groups_file(group(), group("bad", finish="no-such")))
    assert await count(catalog) == 0


@pytest.mark.anyio
async def test_check_writes_nothing(catalog: AsyncSession) -> None:
    counts = await import_groups(catalog, groups_file(), check=True)
    assert counts.inserted == 1
    assert await count(catalog) == 0


async def seed_count(db: AsyncSession) -> int:
    return await db.scalar(select(func.count()).select_from(PatternGroupSeed)) or 0


@pytest.mark.anyio
async def test_an_unused_group_left_out_is_removed(catalog: AsyncSession) -> None:
    await import_groups(catalog, groups_file(group(), GOLD_GEM))
    blue_gem = (await stored(catalog))["blue-gem"]
    counts = await import_groups(catalog, groups_file(group()))
    assert (counts.inserted, counts.updated, counts.unchanged) == (0, 0, 1)
    assert counts.removed == ["gold-gem"]
    assert await stored(catalog) == {"blue-gem": blue_gem}
    assert await count(catalog) == 1
    assert await seed_count(catalog) == len(blue_gem)
    again = await import_groups(catalog, groups_file(group()))
    assert (again.inserted, again.updated, again.removed) == (0, 0, [])


@pytest.mark.anyio
async def test_check_counts_a_removal_and_writes_nothing(catalog: AsyncSession) -> None:
    await import_groups(catalog, groups_file(group(), GOLD_GEM))
    before = await stored(catalog)
    counts = await import_groups(catalog, groups_file(group()), check=True)
    assert counts.removed == ["gold-gem"]
    assert await stored(catalog) == before
    assert await count(catalog) == 2


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
@pytest.mark.parametrize(
    ("side", "body"),
    [
        (
            "knife",
            {
                "knife": ("karambit", "case-hardened"),
                "knife_conditions": {"seeds": [896], "pattern_group": "gold-gem"},
            },
        ),
        ("glove", {"glove_conditions": {"seeds": [5], "pattern_group": "kimono-pick"}}),
    ],
)
async def test_a_used_group_left_out_is_refused(
    catalog: AsyncSession, admin_client: AsyncClient, side: str, body: dict[str, Any]
) -> None:
    """Knife or gloves, the refusal names each combo that uses the group, with its status."""
    await import_groups(catalog, groups_file(group(), GOLD_GEM, KIMONO))
    used = {"knife": "gold-gem", "glove": "kimono-pick"}[side]
    kept = [g for g in (GOLD_GEM, KIMONO) if g["slug"] != used]
    headers = await logged_in(admin_client)
    created = await create(admin_client, headers, **body)
    before = await stored(catalog)
    with pytest.raises(PatternError) as refused:
        await import_groups(catalog, groups_file(group(), *kept))
    assert str(refused.value) == (
        f"{used}: removed from the file, but 1 combo uses it: {created['id']} (draft)"
    )
    assert await stored(catalog) == before
    combo = await catalog.scalar(select(Combo).where(Combo.public_id == created["id"]))
    assert combo is not None
    assert getattr(combo, f"{side}_pattern_group_id") is not None


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_a_refused_removal_is_listed_with_other_changes(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    await import_groups(catalog, groups_file(group(), GOLD_GEM))
    headers = await logged_in(admin_client)
    knife = {"seeds": [896], "pattern_group": "gold-gem"}
    ids = sorted(
        [
            (await create(admin_client, headers, **body))["id"]
            for body in (
                {"knife": ("karambit", "case-hardened"), "knife_conditions": knife},
                {"knife": ("m9-bayonet", "case-hardened"), "knife_conditions": knife},
            )
        ]
    )
    before = await stored(catalog)
    with pytest.raises(PatternError) as refused:
        await import_groups(catalog, groups_file(group(name="Blue Gems")))
    assert refused.value.problems == [
        "blue-gem: name changed from 'Blue Gem' to 'Blue Gems'",
        f"gold-gem: removed from the file, but 2 combos use it: {ids[0]} (draft), {ids[1]} (draft)",
    ]
    assert await stored(catalog) == before


@pytest.mark.parametrize(
    ("counts", "check", "line"),
    [
        (
            Counts(unchanged=13, removed=["gold-gem"]),
            False,
            "Pattern groups: 0 inserted, 0 updated, 13 unchanged, 1 removed (gold-gem)",
        ),
        (
            Counts(unchanged=11, removed=["a", "b"]),
            True,
            "Pattern groups: 0 inserted, 0 updated, 11 unchanged, 2 removed (a, b) "
            "(check only: nothing written)",
        ),
        (
            Counts(inserted=1, updated=2, unchanged=3),
            False,
            "Pattern groups: 1 inserted, 2 updated, 3 unchanged, 0 removed",
        ),
    ],
)
def test_the_summary_names_removals(counts: Counts, check: bool, line: str) -> None:
    assert summary(counts, check) == line
