"""A submission as the inbox hands it over, checked again here, and as the dashboard reads it."""

import unicodedata
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field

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


class BugBody(Strict):
    description: Annotated[str, Field(min_length=1, max_length=BODY_MAX), Plain]
    contact: Annotated[str, Field(min_length=1, max_length=CONTACT_MAX), Plain] | None
    browser: Annotated[str, Field(max_length=BROWSER_MAX), Plain]
    screen: Size | None
    window: Size | None


class Waiting(Strict):
    """One item of the inbox's list."""

    seq: int
    id: UUID
    kind: Literal["bug"]
    received_at: AwareDatetime
    body: BugBody


class ReportOut(BaseModel):
    id: UUID
    description: str
    contact: str | None
    browser: str
    screen: Size | None
    window: Size | None
    received_at: AwareDatetime
    # Null while the report is new.
    done_at: AwareDatetime | None


def report_out(row: Submission) -> ReportOut:
    return ReportOut(
        id=row.id,
        description=row.body,
        contact=row.contact,
        browser=row.details["browser"],
        screen=row.details["screen"],
        window=row.details["window"],
        received_at=row.received_at,
        done_at=row.done_at,
    )


class ReportPage(BaseModel):
    reports: list[ReportOut]
    # Whether there are older ones: ask again with `before` as the last one's id.
    more: bool


class ReportDone(Strict):
    done: Annotated[bool, Field(strict=True)]


class ReportSummary(BaseModel):
    new: int
    # Whether the API has an inbox to collect from.
    collecting: bool
    last_collected_at: AwareDatetime | None
    # Why the last try failed; null when it worked.
    last_error: CollectError | None
    # Reports left in the inbox because they could not be read.
    unreadable: int
