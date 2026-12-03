"""The website's copies of the pattern groups, generated from the groups file: the guides for its
Credits page (spec 023), and each knife's named seeds for the playground (spec 032)."""

import json
from typing import Any

from combo_api.db import API_DIR
from combo_api.patterns.data import GroupsFile

WEBSITE_DATA = API_DIR.parent / "website" / "src" / "data"
WEBSITE_EXPORT = WEBSITE_DATA / "pattern-guides.json"
SEEDS_EXPORT = WEBSITE_DATA / "pattern-seeds.json"


def render(groups: GroupsFile) -> str:
    """Every distinct guide, by URL, in the order it first appears, with the names of the groups
    it informs. Groups without sources are the owner's picks and add nothing."""
    guides: dict[str, dict[str, Any]] = {}
    for group in groups.groups:
        for source in group.sources:
            guide = guides.setdefault(
                source.url,
                {"title": source.title, "author": source.author, "url": source.url, "groups": []},
            )
            if group.name not in guide["groups"]:
                guide["groups"].append(group.name)
    return json.dumps({"guides": list(guides.values())}, indent=2, ensure_ascii=False) + "\n"


def render_seeds(groups: GroupsFile) -> str:
    """For each knife finish with groups, each knife type's `[group name, example seed]`, in the
    file's order. Glove groups are left out: the playground names knife patterns only."""
    knives: dict[str, dict[str, list[list[str | int]]]] = {}
    for group in groups.groups:
        if group.kind != "knife":
            continue
        types = knives.setdefault(group.finish, {})
        for knife, seed in group.seeds.items():
            types.setdefault(knife, []).append([group.name, seed])
    return json.dumps({"knives": knives}, indent=2, ensure_ascii=False) + "\n"
