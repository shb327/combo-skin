"""The Stats page's numbers."""

from datetime import date
from typing import Literal

from pydantic import AwareDatetime, BaseModel

from combo_api.screenshots.schemas import Screenshot
from combo_api.usage.collector import UsageError


class Numbers(BaseModel):
    item_views: int = 0
    combo_views: int = 0
    views_3d: int = 0
    playground_opens: int = 0
    searches: int = 0


class StatsDay(Numbers):
    day: date
    # The Worker reached its limit and stopped counting during the day.
    full: bool
    # Its numbers still grow.
    unfinished: bool


class ItemName(BaseModel):
    type_name: str
    display_name: str


class ShownFinish(ItemName):
    kind: Literal["glove", "knife"]
    type_slug: str
    finish_slug: str
    # Our copy of the picture, and the game's, to show if ours fails to load.
    image_url: str
    fallback_image_url: str


class PopularFinish(ShownFinish):
    views: int
    # The 3D views of all its combos.
    views_3d: int


class PopularCombo(BaseModel):
    id: str
    glove: ItemName
    knife: ItemName
    screenshot: Screenshot | None
    views: int
    views_3d: int


class PopularFinishes(BaseModel):
    by_views: list[PopularFinish]
    by_3d_views: list[PopularFinish]


class PopularCombos(BaseModel):
    by_views: list[PopularCombo]
    by_3d_views: list[PopularCombo]


class PickedFinish(ShownFinish):
    picks: int


class PickedMap(BaseModel):
    id: str
    picks: int


class PickedAgent(BaseModel):
    def_index: int
    name: str
    picks: int


class Popular(BaseModel):
    combos: PopularCombos
    gloves: PopularFinishes
    knives: PopularFinishes


class Stats(Popular):
    totals: Numbers
    # Every day of the range, in order. For all time, from the first one counted.
    days: list[StatsDay]
    # The first day ever counted.
    counted_from: date | None
    playground: list[PickedFinish]
    maps: list[PickedMap]
    agents: list[PickedAgent]
    # Whether the API has an inbox to collect from.
    collecting: bool
    last_collected_at: AwareDatetime | None
    # Why the last try failed.
    last_error: UsageError | None


class Library(BaseModel):
    """What the website has now."""

    # Published ones.
    combos: int
    # Finishes still in the game.
    gloves: int
    knives: int


class StatsSummary(Popular):
    """The numbers of a report: a period of whole days, both ends included."""

    first: date
    last: date
    made_on: date
    counted_from: date | None
    totals: Numbers
    # The totals of as many days just before, if counting had begun by then.
    before: Numbers | None
    days: list[StatsDay]
    library: Library
