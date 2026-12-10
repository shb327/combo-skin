"""Small group files for import tests, and what the database holds after one. Seeds and sources
here are made up."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.patterns.data import GroupsFile
from combo_api.patterns.models import PatternGroup, PatternGroupSeed

SOURCE = {
    "title": "A guide",
    "author": "Someone",
    "url": "https://example.com/guide",
    "checked": "2026-11-17",
}


def group(slug: str = "blue-gem", **fields: Any) -> dict[str, Any]:
    return {
        "slug": slug,
        "name": "Blue Gem",
        "kind": "knife",
        "finish": "case-hardened",
        "seeds": {"karambit": 387, "m9-bayonet": 601},
        "sources": [SOURCE],
        **fields,
    }


def groups_file(*groups: dict[str, Any]) -> GroupsFile:
    return GroupsFile.model_validate({"groups": list(groups) or [group()]})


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
