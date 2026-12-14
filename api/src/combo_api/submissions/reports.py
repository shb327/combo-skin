"""Admin endpoints for bug reports. Every route depends on `require_admin`."""

import logging
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Query, status
from sqlalchemy import and_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.admins import clock
from combo_api.admins.deps import ADMIN_RESPONSES, AdminDep, Session, error_response, refuse
from combo_api.submissions import collector
from combo_api.submissions.models import Submission
from combo_api.submissions.schemas import ReportChange, ReportOut, ReportPage, report_out

logger = logging.getLogger("combo_api.submissions")
router = APIRouter(prefix="/admin/reports", tags=["admin"], responses=ADMIN_RESPONSES)

PAGE = 50
KIND = "bug"
# Which rows have each status, as `schemas.report_status` reads them.
HAS_STATUS = {
    "new": and_(Submission.started_at.is_(None), Submission.done_at.is_(None)),
    "in_progress": and_(Submission.started_at.is_not(None), Submission.done_at.is_(None)),
    "done": Submission.done_at.is_not(None),
}
NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: error_response("`report_not_found`")
}


async def find(db: AsyncSession, report_id: UUID) -> Submission:
    row = await db.get(Submission, report_id, with_for_update=True)
    if row is None or row.kind != KIND:
        raise refuse(status.HTTP_404_NOT_FOUND, "report_not_found")
    return row


@router.get("", responses=NOT_FOUND)
async def list_reports(
    current: AdminDep,
    db: Session,
    status: Annotated[Literal["new", "in_progress", "done", "all"], Query()] = "new",
    before: Annotated[UUID | None, Query()] = None,
) -> ReportPage:
    """Bug reports, newest first, 50 at a time."""
    query = select(Submission).where(Submission.kind == KIND)
    if status != "all":
        query = query.where(HAS_STATUS[status])
    if before is not None:
        last = await db.get(Submission, before)
        if last is None or last.kind != KIND:
            raise refuse(404, "report_not_found")
        query = query.where(
            tuple_(Submission.received_at, Submission.id) < tuple_(last.received_at, last.id)
        )
    query = query.order_by(Submission.received_at.desc(), Submission.id.desc()).limit(PAGE + 1)
    rows = list(await db.scalars(query))
    return ReportPage(reports=[report_out(row) for row in rows[:PAGE]], more=len(rows) > PAGE)


@router.patch("/{report_id}", responses=NOT_FOUND)
async def update_report(
    report_id: UUID, change: ReportChange, current: AdminDep, db: Session
) -> ReportOut:
    """Mark a report new, in progress or done. The status it has already keeps its date."""
    row = await find(db, report_id)
    if change.status == "done":
        row.done_at = row.done_at or clock.now()
    else:
        row.done_at = None
        row.started_at = None if change.status == "new" else row.started_at or clock.now()
    await db.commit()
    logger.info("report changed admin=%s id=%s status=%s", current.username, row.id, change.status)
    return report_out(row)


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT, responses=NOT_FOUND)
async def remove_report(report_id: UUID, current: AdminDep, db: Session) -> None:
    """Delete a report. Its id alone is kept, so collecting can't bring it back."""
    if not await collector.forget(db, KIND, report_id):
        raise refuse(status.HTTP_404_NOT_FOUND, "report_not_found")
    await db.commit()
    logger.info("report deleted admin=%s id=%s", current.username, report_id)
