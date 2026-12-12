"""Importing groups: inserts and additions; frozen once imported, except that a group no combo
uses may be left out and is then removed (spec 035), and that a changed example seed moves the
combos that use it (spec 037)."""

import subprocess
import sys
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.combos.models import Combo
from combo_api.patterns.__main__ import summary
from combo_api.patterns.data import PatternError
from combo_api.patterns.importer import Counts, SeedChange, import_groups
from combo_api.patterns.models import PatternGroup, PatternGroupSeed
from tests.combos.support import create, logged_in
from tests.patterns.support import SOURCE, count, group, groups_file, stored

GOLD_GEM = group("gold-gem", name="Gold Gem", seeds={"karambit": 939, "m9-bayonet": 739})
# A glove group: the committed file has none.
KIMONO = group(
    "kimono-pick",
    name="Kimono Pick",
    kind="glove",
    finish="crimson-kimono",
    seeds={"specialist": 5},
)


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
                "knife_conditions": {"seeds": [939], "pattern_group": "gold-gem"},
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
    knife = {"seeds": [939], "pattern_group": "gold-gem"}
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


CASE_HARDENED = ("karambit", "case-hardened")


def gem(*seeds: int, linked: str | None = "blue-gem") -> dict[str, Any]:
    return {"seeds": list(seeds), **({"pattern_group": linked} if linked else {})}


async def combos(db: AsyncSession) -> dict[str, dict[str, Any]]:
    """Every column of every combo, as the database has them, by public id."""
    rows = await db.execute(select(Combo.__table__))
    return {row["public_id"]: dict(row) for row in rows.mappings()}


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
@pytest.mark.parametrize("side", ["knife", "glove"])
async def test_a_changed_seed_moves_the_combos_that_use_it(
    catalog: AsyncSession, admin_client: AsyncClient, side: str
) -> None:
    """In every status: the seed, the version and the time of the change, and nothing else."""
    await import_groups(catalog, groups_file(group(), KIMONO))
    headers = await logged_in(admin_client)
    bodies: list[dict[str, Any]]
    if side == "knife":
        gloves = [("specialist", "mogul"), ("driver", "diamondback"), ("hydra", "mangrove")]
        bodies = [
            {"glove": g, "knife": CASE_HARDENED, "knife_conditions": gem(387)} for g in gloves
        ]
        changed = groups_file(group(seeds={"karambit": 388, "m9-bayonet": 601}), KIMONO)
        change = ("blue-gem", "karambit", 387, 388)
    else:
        knives = [("karambit", "fade"), ("butterfly", "fade"), ("flip", "fade")]
        bodies = [{"knife": k, "glove_conditions": gem(5, linked="kimono-pick")} for k in knives]
        changed = groups_file(group(), {**KIMONO, "seeds": {"specialist": 6}})
        change = ("kimono-pick", "specialist", 5, 6)
    ids = [(await create(admin_client, headers, **body))["id"] for body in bodies]
    for path, chosen in (("publish", ids[1:]), ("unpublish", ids[2:])):
        response = await admin_client.post(
            f"/admin/combos/{path}", json={"ids": chosen}, headers=headers
        )
        assert response.status_code == 200, response.text
    before = await combos(catalog)
    assert [before[i]["status"] for i in ids] == ["draft", "published", "unpublished"]

    counts = await import_groups(catalog, changed)
    assert (counts.inserted, counts.updated, counts.unchanged) == (0, 1, 1)
    assert counts.seed_changes == [SeedChange(*change, moved=sorted(ids))]
    assert (await stored(catalog))[change[0]][change[1]] == change[3]
    after = await combos(catalog)
    for public_id in ids:
        assert after[public_id]["updated_at"] > before[public_id]["updated_at"]
        assert after[public_id] == {
            **before[public_id],
            f"{side}_seeds": [change[3]],
            "version": before[public_id]["version"] + 1,
            "updated_at": after[public_id]["updated_at"],
        }

    again = await import_groups(catalog, changed)
    assert (again.updated, again.unchanged, again.seed_changes) == (0, 2, [])
    assert await combos(catalog) == after


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
@pytest.mark.parametrize(
    ("seeds", "moved"),
    [([5, 387, 700], [5, 400, 700]), ([387, 390], [390, 400]), ([387, 400], [400])],
)
async def test_the_other_seeds_of_a_moved_combo_stay(
    catalog: AsyncSession, admin_client: AsyncClient, seeds: list[int], moved: list[int]
) -> None:
    await import_groups(catalog, groups_file(group()))
    headers = await logged_in(admin_client)
    created = await create(admin_client, headers, knife=CASE_HARDENED, knife_conditions=gem(*seeds))
    await import_groups(catalog, groups_file(group(seeds={"karambit": 400, "m9-bayonet": 601})))
    assert (await combos(catalog))[created["id"]]["knife_seeds"] == moved


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_other_combos_are_left_as_they_are(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    await import_groups(catalog, groups_file(group(), GOLD_GEM, KIMONO))
    headers = await logged_in(admin_client)
    bodies: list[dict[str, Any]] = [
        # Linked, with seeds of the owner's own.
        {"glove": ("specialist", "mogul"), "knife_conditions": gem(619)},
        # The old seed, with no link.
        {"glove": ("driver", "diamondback"), "knife_conditions": gem(387, linked=None)},
        # The old seed, linked to another group.
        {"glove": ("hydra", "mangrove"), "knife_conditions": gem(387, linked="gold-gem")},
        # The old seed and the link, on a knife whose seed stays.
        {"knife": ("m9-bayonet", "case-hardened"), "knife_conditions": gem(387)},
        # The old seed on the gloves only: without a link, and linked to a glove group.
        {"glove": ("hydra", "case-hardened"), "glove_conditions": gem(387, linked=None)},
        {"glove_conditions": gem(387, linked="kimono-pick")},
    ]
    for body in bodies:
        await create(admin_client, headers, **{"knife": CASE_HARDENED, **body})
    before = await combos(catalog)
    assert len(before) == len(bodies)
    changed = group(seeds={"karambit": 388, "m9-bayonet": 601})
    counts = await import_groups(catalog, groups_file(changed, GOLD_GEM, KIMONO))
    assert counts.seed_changes == [SeedChange("blue-gem", "karambit", 387, 388, moved=[])]
    assert await combos(catalog) == before


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_a_combo_moved_on_both_items_is_one_change(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    await import_groups(catalog, groups_file(group(), KIMONO))
    headers = await logged_in(admin_client)
    created = await create(
        admin_client,
        headers,
        knife=CASE_HARDENED,
        knife_conditions=gem(387),
        glove_conditions=gem(5, linked="kimono-pick"),
    )
    changed = groups_file(
        group(seeds={"karambit": 388, "m9-bayonet": 602}), {**KIMONO, "seeds": {"specialist": 6}}
    )
    counts = await import_groups(catalog, changed)
    assert counts.seed_changes == [
        SeedChange("blue-gem", "karambit", 387, 388, moved=[created["id"]]),
        SeedChange("blue-gem", "m9-bayonet", 601, 602, moved=[]),
        SeedChange("kimono-pick", "specialist", 5, 6, moved=[created["id"]]),
    ]
    row = (await combos(catalog))[created["id"]]
    assert (row["knife_seeds"], row["glove_seeds"], row["version"]) == ([388], [6], 2)


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_an_edit_from_before_the_import_is_refused(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    """A form opened before the import cannot put the old seed back (the dashboard then shows
    both sets of values)."""
    await import_groups(catalog, groups_file(group()))
    headers = await logged_in(admin_client)
    opened = await create(admin_client, headers, knife=CASE_HARDENED, knife_conditions=gem(387))
    await import_groups(catalog, groups_file(group(seeds={"karambit": 388, "m9-bayonet": 601})))
    edit = {
        "version": opened["version"],
        "rating": 9.0,
        "description": None,
        "glove": {},
        "knife": gem(387),
        "screenshot_agent": None,
    }
    path = f"/admin/combos/{opened['id']}"
    response = await admin_client.put(path, json=edit, headers=headers)
    assert response.status_code == 409
    assert response.json() == {"detail": "version_conflict"}
    now = (await admin_client.get(path)).json()
    assert (now["knife"]["seeds"], now["rating"]) == ([388], opened["rating"])


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_check_names_the_moves_and_writes_nothing(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    await import_groups(catalog, groups_file(group()))
    headers = await logged_in(admin_client)
    created = await create(admin_client, headers, knife=CASE_HARDENED, knife_conditions=gem(387))
    groups, before = await stored(catalog), await combos(catalog)
    changed = groups_file(group(seeds={"karambit": 388, "m9-bayonet": 601}))
    checked = await import_groups(catalog, changed, check=True)
    assert checked.seed_changes == [
        SeedChange("blue-gem", "karambit", 387, 388, moved=[created["id"]])
    ]
    assert (await stored(catalog), await combos(catalog)) == (groups, before)
    assert await import_groups(catalog, changed) == checked


@pytest.mark.anyio
@pytest.mark.usefixtures("admin")
async def test_a_refused_file_moves_nothing(
    catalog: AsyncSession, admin_client: AsyncClient
) -> None:
    """A changed seed is not itself a reason to refuse, but goes with the rest of the file."""
    await import_groups(catalog, groups_file(group()))
    headers = await logged_in(admin_client)
    await create(admin_client, headers, knife=CASE_HARDENED, knife_conditions=gem(387))
    groups, before = await stored(catalog), await combos(catalog)
    changed = group(name="Blue Gems", seeds={"karambit": 388, "m9-bayonet": 601})
    with pytest.raises(PatternError) as refused:
        await import_groups(catalog, groups_file(changed))
    assert refused.value.problems == ["blue-gem: name changed from 'Blue Gem' to 'Blue Gems'"]
    assert (await stored(catalog), await combos(catalog)) == (groups, before)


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
        (
            Counts(
                updated=1,
                unchanged=12,
                seed_changes=[SeedChange("g", "karambit", 1, 2, ["x", "y"])],
            ),
            False,
            "Pattern groups: 0 inserted, 1 updated, 12 unchanged, 0 removed\n"
            "  g: karambit's seed changed from 1 to 2, 2 combos moved: x, y",
        ),
        (
            Counts(
                updated=1,
                seed_changes=[
                    SeedChange("g", "karambit", 1, 2, ["x"]),
                    SeedChange("g", "kukri", 3, 4, []),
                ],
            ),
            True,
            "Pattern groups: 0 inserted, 1 updated, 0 unchanged, 0 removed "
            "(check only: nothing written)\n"
            "  g: karambit's seed changed from 1 to 2, 1 combo moved: x\n"
            "  g: kukri's seed changed from 3 to 4, no combos moved",
        ),
    ],
)
def test_the_summary_names_removals_and_moves(counts: Counts, check: bool, line: str) -> None:
    assert summary(counts, check) == line


def test_the_command_alone_knows_every_table_it_writes() -> None:
    """Saving a moved combo needs every table combos refer to. The other tests load the whole
    app; `python -m combo_api.patterns` loads only itself."""
    script = (
        "import combo_api.patterns.__main__\n"
        "from combo_api.db import Base\n"
        "assert 'combos' in {table.name for table in Base.metadata.sorted_tables}\n"
    )
    result = subprocess.run(  # noqa: S603
        [sys.executable, "-c", script], capture_output=True, text=True, check=False
    )
    assert result.returncode == 0, result.stderr
