"""Submissions as the inbox hands them over, checked again here, and as the dashboard reads them."""

import unicodedata
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, TypeAdapter

from combo_api.combos.models import Status
from combo_api.submissions.inbox import CollectError
from combo_api.submissions.models import BODY_MAX, CONTACT_MAX, Submission

PIXELS_MAX = 100_000
SCALE_MAX = 10
BROWSER_MAX = 400


def printable(value: str) -> str:
    """Text the database takes: no control characters but tabs and line breaks."""
    if any(c not in "\n\t" and unicodedata.category(c) == "Cc" for c in value):
        raise ValueError("control characters")
    return value


Plain = AfterValidator(printable)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Size(Strict):
    width: Annotated[int, Field(strict=True, ge=0, le=PIXELS_MAX)]
    height: Annotated[int, Field(strict=True, ge=0, le=PIXELS_MAX)]
    # Screen pixels per page pixel.
    scale: Annotated[float, Field(strict=True, ge=0, le=SCALE_MAX)] | None = None


Description = Annotated[str, Field(min_length=1, max_length=BODY_MAX), Plain]
Contact = Annotated[str, Field(min_length=1, max_length=CONTACT_MAX), Plain]
# A slug's form, as the inbox checks it. The catalog may not have it.
SentSlug = Annotated[str, Field(pattern=r"^[a-z0-9][a-z0-9-]{0,63}$")]


class BugBody(Strict):
    description: Description
    contact: Contact | None
    browser: Annotated[str, Field(max_length=BROWSER_MAX), Plain]
    screen: Size | None
    window: Size | None

    def details(self) -> dict[str, Any]:
        return self.model_dump(include={"browser", "screen", "window"})


class SentFinish(Strict):
    type: SentSlug
    finish: SentSlug


class ComboBody(Strict):
    gloves: SentFinish
    knife: SentFinish
    description: Description | None
    contact: Contact | None

    def details(self) -> dict[str, Any]:
        return self.model_dump(include={"gloves", "knife"})


class WaitingItem(Strict):
    """One item of the inbox's list."""

    seq: int
    id: UUID
    received_at: AwareDatetime


class WaitingBug(WaitingItem):
    kind: Literal["bug"]
    body: BugBody


class WaitingCombo(WaitingItem):
    kind: Literal["combo"]
    body: ComboBody


Waiting = WaitingBug | WaitingCombo
WAITING: TypeAdapter[Waiting] = TypeAdapter(Annotated[Waiting, Field(discriminator="kind")])

ReportStatus = Literal["new", "in_progress", "done"]


class ReportOut(BaseModel):
    id: UUID
    description: str
    contact: str | None
    browser: str
    screen: Size | None
    window: Size | None
    received_at: AwareDatetime
    status: ReportStatus


def report_status(row: Submission) -> ReportStatus:
    if row.done_at is not None:
        return "done"
    return "new" if row.started_at is None else "in_progress"


def report_out(row: Submission) -> ReportOut:
    return ReportOut(
        id=row.id,
        description=row.body,
        contact=row.contact,
        browser=row.details["browser"],
        screen=row.details["screen"],
        window=row.details["window"],
        received_at=row.received_at,
        status=report_status(row),
    )


class ReportPage(BaseModel):
    reports: list[ReportOut]
    # Whether there are older ones: ask again with `before` as the last one's id.
    more: bool


class ReportChange(Strict):
    status: ReportStatus


class SuggestedItem(BaseModel):
    """A finish of the catalog, as a suggestion shows it."""

    type_name: str
    display_name: str
    # Our copy of the picture, and the game's, to show if ours fails to load.
    image_url: str
    fallback_image_url: str
    # Whether it's still in the game.
    active: bool


class SuggestedFinish(BaseModel):
    """What a visitor chose, by its slugs as they were sent."""

    type_slug: str
    finish_slug: str
    # Null while the catalog has no such finish among the gloves, or the knives.
    item: SuggestedItem | None


class OwnCombo(BaseModel):
    """The owner's combo of a suggested pair."""

    id: str
    status: Status
    rating: float


class SuggestionMessage(BaseModel):
    id: UUID
    description: str | None
    contact: str | None
    received_at: AwareDatetime
    # Null while it's new.
    resolved_at: AwareDatetime | None


class NewestMessage(BaseModel):
    id: UUID
    received_at: AwareDatetime


class SuggestedPair(BaseModel):
    """Everything sent about one pair."""

    gloves: SuggestedFinish
    knife: SuggestedFinish
    combo: OwnCombo | None
    # Of all its messages, also those left out below.
    count: int
    newest: NewestMessage
    # At most 50: new ones first, then the newest.
    messages: list[SuggestionMessage]


class SuggestionPage(BaseModel):
    pairs: list[SuggestedPair]
    # Whether there are older ones: ask again with `before` as the last one's newest id.
    more: bool


class ResolveRequest(Strict):
    ids: Annotated[list[UUID], Field(min_length=1, max_length=50)]
    # False marks them new again.
    resolved: Annotated[bool, Field(strict=True)]


class Resolved(BaseModel):
    changed: int


class ReportCounts(BaseModel):
    new: int
    in_progress: int


class SuggestionCounts(BaseModel):
    # Pairs, not messages.
    new: int


class SubmissionSummary(BaseModel):
    reports: ReportCounts
    suggestions: SuggestionCounts
    # Whether the API has an inbox to collect from.
    collecting: bool
    last_collected_at: AwareDatetime | None
    # Why the last try failed; null when it worked.
    last_error: CollectError | None
    # Submissions left in the inbox because they could not be read.
    unreadable: int
