"""Submission tables: what was collected, the ids of what was deleted, and how collecting goes."""

from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, Index, Integer, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from combo_api.db import Base

BODY_MAX = 4000
CONTACT_MAX = 200


class Submission(Base):
    """One thing a visitor sent, new while neither `started_at` nor `done_at` is set. Only a bug
    report is ever started, and a combo is done when it's resolved."""

    __tablename__ = "submissions"
    __table_args__ = (
        CheckConstraint("kind IN ('bug', 'combo')", name="kind"),
        Index("ix_submissions_received_at_id", "received_at", "id"),
    )

    # Made by the form: the same report sent or collected twice has the same one.
    id: Mapped[UUID] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(Text)
    # The description; empty for a combo without one.
    body: Mapped[str] = mapped_column(Text)
    contact: Mapped[str | None] = mapped_column(Text)
    # The rest of its kind's fields: for a bug, the browser and the sizes. For a combo, the pair
    # as sent and nothing else, so messages about one pair have equal details.
    details: Mapped[dict[str, Any]] = mapped_column(JSONB)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RemovedSubmission(Base):
    """A deleted submission's id alone, kept until the inbox can't offer it again."""

    __tablename__ = "removed_submissions"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    removed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Collection(Base):
    """One row, written after each try."""

    __tablename__ = "submission_collection"
    __table_args__ = (CheckConstraint("id = 1", name="one_row"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    last_tried_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
    unreadable: Mapped[int] = mapped_column(server_default=text("0"), default=0)
