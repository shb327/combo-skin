"""Usage tables: daily totals, what is known of each day, and how collecting goes. All kept for
good: a total says nothing about any person."""

from datetime import date, datetime

from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column

from combo_api.db import Base


class UsageCount(Base):
    """How often something happened on a day (UTC)."""

    __tablename__ = "usage_counts"
    __table_args__ = (CheckConstraint("n > 0", name="n"),)

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    event: Mapped[str] = mapped_column(Text, primary_key=True)
    # A finish, a combo, a map or an agent; empty for an event without one. Not a foreign key:
    # a deleted combo keeps its totals.
    target: Mapped[str] = mapped_column(Text, primary_key=True)
    n: Mapped[int] = mapped_column(BigInteger)


class UsageDay(Base):
    __tablename__ = "usage_days"

    day: Mapped[date] = mapped_column(Date, primary_key=True)
    # The Worker stopped counting during the day, at its limit.
    is_full: Mapped[bool]
    # Saved after the day was over, so its totals no longer change.
    is_final: Mapped[bool]
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class UsageCollection(Base):
    """One row, written after each try."""

    __tablename__ = "usage_collection"
    __table_args__ = (CheckConstraint("id = 1", name="one_row"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    last_tried_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    last_collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
