"""The committed groups file: the owner's 13 groups, valid against the committed catalog."""

import json
from typing import Any

import pytest
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.patterns.data import (
    GROUPS,
    GroupsFile,
    PatternError,
    catalog_from_snapshot,
    load_groups,
    validate,
)
from combo_api.patterns.importer import SeedChange, import_groups
from combo_api.patterns.models import PatternGroup, PatternGroupSeed
from tests.patterns.conftest import SNAPSHOT
from tests.patterns.support import SOURCE, count, group, groups_file, stored

# Design, The groups: slug, name and finish, in the file's order.
EXPECTED = [
    ("black-gem", "Black Gem", "scorched"),
    ("gold-gem", "Gold Gem", "case-hardened"),
    ("blue-gem", "Blue Gem", "case-hardened"),
    ("blaze-pattern", "Blaze Pattern", "case-hardened"),
    ("full-mesh", "Full Mesh", "safari-mesh"),
    ("full-green", "Full Green", "safari-mesh"),
    ("full-fade", "Full Fade", "fade"),
    ("mango-fade", "Mango Fade", "fade"),
    ("cyanbit", "Cyanbit", "gamma-doppler-phase-3"),
    ("full-cyan", "Full Cyan", "gamma-doppler-phase-4"),
    ("full-lime", "Full Lime", "gamma-doppler-phase-4"),
    ("fire-and-ice", "Fire & Ice", "marble-fade"),
    ("piss-and-ice", "Piss & Ice", "marble-fade"),
    ("diamond-gem", "Diamond Gem", "gamma-doppler-phase-1"),
]
CATALOG = catalog_from_snapshot(SNAPSHOT)


def test_the_file_holds_the_owners_groups() -> None:
    groups = load_groups().groups
    assert [(g.slug, g.name, g.finish) for g in groups] == EXPECTED
    assert {g.kind for g in groups} == {"knife"}


def test_the_file_is_valid_against_the_catalog() -> None:
    validate(load_groups(), CATALOG)


def test_every_source_is_complete() -> None:
    for g in load_groups().groups:
        for source in g.sources:
            assert source.title and source.author, g.slug
            assert source.url.startswith("https://"), g.slug


def test_the_file_is_formatted() -> None:
    """Two-space JSON with a final newline, so pull requests show only real changes."""
    text = GROUPS.read_text()
    assert text == json.dumps(json.loads(text), indent=2, ensure_ascii=False) + "\n"


def test_a_valid_file_passes() -> None:
    validate(groups_file(), CATALOG)


@pytest.mark.parametrize(
    ("fields", "message"),
    [
        ({"finish": "no-such-finish"}, "no active knife type has the finish no-such-finish"),
        ({"seeds": {"karambit": 387, "no-such-knife": 1}}, "no-such-knife"),
        ({"finish": "marble-fade", "seeds": {"kukri": 1}}, "kukri has no marble-fade"),
        ({"kind": "glove", "finish": "doppler-ruby"}, "no active glove type"),
    ],
)
def test_the_catalog_check_refuses(fields: dict[str, Any], message: str) -> None:
    with pytest.raises(PatternError) as refused:
        validate(groups_file(group(**fields)), CATALOG)
    assert message in str(refused.value)


def test_a_duplicate_slug_is_refused() -> None:
    with pytest.raises(PatternError, match="blue-gem appears twice"):
        validate(groups_file(group(), group(name="Other")), CATALOG)


@pytest.mark.parametrize(
    "fields",
    [
        {"kind": "sticker"},
        {"seeds": {"karambit": 1001}},
        {"seeds": {"karambit": -1}},
        {"seeds": {}},
        {"sources": [{**SOURCE, "url": "http://example.com/guide"}]},
        {"sources": [{**SOURCE, "title": ""}]},
        {"slug": "Blue Gem"},
        {"name": "x" * 41},
        {"extra": 1},
    ],
)
def test_the_file_format_refuses(fields: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        groups_file(group(**fields))


def test_a_group_without_sources_is_the_owners_pick() -> None:
    validate(groups_file(group(sources=[])), CATALOG)


def test_the_owners_own_picks() -> None:
    """Piss & Ice is the owner's: their seeds, and no sources. Gold Gem's Shadow Daggers and
    Kukri seeds are the owner's too, added after import, and its Karambit seed, changed by spec
    037. So are Mango Fade's seeds for every knife but the Butterfly; Karambit, Talon and Shadow
    Daggers stay out."""
    groups = {g.slug: g for g in load_groups().groups}
    piss_and_ice = groups["piss-and-ice"]
    assert piss_and_ice.seeds == {"karambit": 769, "bayonet": 609, "flip": 92, "gut": 722}
    assert piss_and_ice.sources == []
    gold_gem = groups["gold-gem"]
    assert gold_gem.seeds["shadow-daggers"] == 511
    assert gold_gem.seeds["kukri"] == 645
    assert gold_gem.seeds["karambit"] == 939
    assert len(gold_gem.seeds) == 20
    mango_fade = groups["mango-fade"]
    assert mango_fade.seeds == {
        "bayonet": 602,
        "bowie": 412,
        "butterfly": 541,
        "classic": 412,
        "falchion": 412,
        "flip": 673,
        "gut": 241,
        "huntsman": 412,
        "kukri": 412,
        "m9-bayonet": 412,
        "navaja": 359,
        "nomad": 412,
        "paracord": 412,
        "skeleton": 393,
        "stiletto": 332,
        "survival": 412,
        "ursus": 412,
    }
    assert len(mango_fade.seeds) == 17


def test_blaze_pattern_is_the_owners() -> None:
    """Spec 027: the owner's seed for each of the 20 knives, and no sources."""
    blaze = {g.slug: g for g in load_groups().groups}["blaze-pattern"]
    assert blaze.seeds == {
        "bayonet": 111,
        "bowie": 396,
        "butterfly": 396,
        "classic": 946,
        "falchion": 800,
        "flip": 9,
        "gut": 734,
        "huntsman": 98,
        "karambit": 822,
        "kukri": 800,
        "m9-bayonet": 354,
        "navaja": 396,
        "nomad": 140,
        "paracord": 946,
        "shadow-daggers": 50,
        "skeleton": 140,
        "stiletto": 643,
        "survival": 946,
        "talon": 559,
        "ursus": 800,
    }
    assert blaze.sources == []


def test_full_green_covers_every_knife() -> None:
    """The seeds whose blade the green patch covers most, measured from the game's pattern
    for all 1001 seeds and checked in the 3D viewer. No guide lists them, so no sources."""
    green = {g.slug: g for g in load_groups().groups}["full-green"]
    assert green.seeds == {
        "bayonet": 912,
        "bowie": 23,
        "butterfly": 602,
        "classic": 789,
        "falchion": 979,
        "flip": 297,
        "gut": 822,
        "huntsman": 99,
        "karambit": 638,
        "kukri": 479,
        "m9-bayonet": 975,
        "navaja": 611,
        "nomad": 611,
        "paracord": 133,
        "shadow-daggers": 998,
        "skeleton": 852,
        "stiletto": 611,
        "survival": 611,
        "talon": 514,
        "ursus": 789,
    }
    assert green.sources == []


@pytest.mark.anyio
async def test_the_committed_file_imports(catalog: AsyncSession) -> None:
    counts = await import_groups(catalog, load_groups())
    assert counts.inserted == len(load_groups().groups)
    again = await import_groups(catalog, load_groups())
    assert (again.inserted, again.updated) == (0, 0)


@pytest.mark.anyio
async def test_blaze_pattern_imports_over_the_others(catalog: AsyncSession) -> None:
    """Spec 027: a database holding the other groups takes the file with Blaze Pattern. The
    ten groups after it move down one place, and nothing frozen changes."""
    groups = load_groups()
    before = groups.model_copy(
        update={"groups": [g for g in groups.groups if g.slug != "blaze-pattern"]}
    )
    await import_groups(catalog, before)
    counts = await import_groups(catalog, groups)
    assert (counts.inserted, counts.updated, counts.unchanged) == (1, 10, 3)
    again = await import_groups(catalog, groups)
    assert (again.inserted, again.updated) == (0, 0)


# Main's last group before spec 035, as it was imported. Its source plays no part in removing it.
MAINS_WHITE_GEM = {
    "slug": "white-gem",
    "name": "White Gem",
    "kind": "knife",
    "finish": "urban-masked",
    "seeds": {
        "classic": 402,
        "flip": 346,
        "karambit": 967,
        "m9-bayonet": 620,
        "skeleton": 206,
        "stiletto": 402,
    },
    "sources": [],
}


@pytest.mark.anyio
async def test_white_gem_leaves_mains_groups(catalog: AsyncSession) -> None:
    """Spec 035: a database holding White Gem as well, and no combo using White Gem, takes the
    committed file. White Gem and its six seeds go; the others stay as they were."""
    groups = load_groups()
    mains = GroupsFile.model_validate(
        {"groups": [*(g.model_dump(mode="json") for g in groups.groups), MAINS_WHITE_GEM]}
    )
    await import_groups(catalog, mains)
    before = await stored(catalog)
    assert before["white-gem"] == MAINS_WHITE_GEM["seeds"]
    counts = await import_groups(catalog, groups)
    assert (counts.inserted, counts.updated, counts.unchanged) == (0, 0, 14)
    assert counts.removed == ["white-gem"]
    del before["white-gem"]
    assert await stored(catalog) == before
    assert await count(catalog) == 14
    assert (
        await catalog.scalar(select(PatternGroup).where(PatternGroup.slug == "white-gem")) is None
    )
    assert await catalog.scalar(select(func.count()).select_from(PatternGroupSeed)) == sum(
        len(seeds) for seeds in before.values()
    )
    again = await import_groups(catalog, groups)
    assert (again.inserted, again.updated, again.removed) == (0, 0, [])


@pytest.mark.anyio
async def test_gold_gem_karambit_changes_on_mains_groups(catalog: AsyncSession) -> None:
    """Spec 037: a database holding the groups with Gold Gem's Karambit at 896 takes the
    committed file. That one seed changes; the other groups and seeds stay."""
    groups = load_groups()
    before = groups.model_copy(deep=True)
    {g.slug: g for g in before.groups}["gold-gem"].seeds["karambit"] = 896
    await import_groups(catalog, before)
    counts = await import_groups(catalog, groups)
    assert (counts.inserted, counts.updated, counts.unchanged) == (0, 1, 13)
    assert counts.removed == []
    assert counts.seed_changes == [SeedChange("gold-gem", "karambit", 896, 939, moved=[])]
    assert await stored(catalog) == {g.slug: g.seeds for g in groups.groups}
    again = await import_groups(catalog, groups)
    assert (again.inserted, again.updated, again.seed_changes) == (0, 0, [])
