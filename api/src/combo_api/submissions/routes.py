"""Admin endpoints for bug reports. Every route depends on `require_admin`."""

import logging
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Query, Request, status
from sqlalchemy import func, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.admins import clock
from combo_api.admins.deps import ADMIN_RESPONSES, AdminDep, Session, error_response, refuse
from combo_api.submissions import collector
from combo_api.submissions.models import Collection, Submission
from combo_api.submissions.schemas import (
    ReportDone,
    ReportOut,
    ReportPage,
    ReportSummary,
    report_out,
)

logger = logging.getLogger("combo_api.submissions")
router = APIRouter(prefix="/admin/reports", tags=["admin"], responses=ADMIN_RESPONSES)

PAGE = 50
KIND = "bug"
NOT_FOUND: dict[int | str, dict[str, Any]] = {
    status.HTTP_404_NOT_FOUND: error_response("`report_not_found`")
}


async def find(db: AsyncSession, report_id: UUID) -> Submission:
    row = await db.get(Submission, report_id, with_for_update=True)
    if row is None or row.kind != KIND:
        raise refuse(status.HTTP_404_NOT_FOUND, "report_not_found")
    return row


async def summarise(request: Request, db: AsyncSession) -> ReportSummary:
    new = await db.scalar(
        select(func.count())
        .select_from(Submission)
        .where(Submission.kind == KIND, Submission.done_at.is_(None))
    )
    last = await db.get(Collection, 1, populate_existing=True)
    return ReportSummary(
        new=new or 0,
        collecting=request.app.state.inbox is not None,
        last_collected_at=last.last_collected_at if last else None,
        last_error=last.last_error if last else None,
        unreadable=last.unreadable if last else 0,
    )


@router.get("", responses=NOT_FOUND)
async def list_reports(
    current: AdminDep,
    db: Session,
    status: Annotated[Literal["new", "done", "all"], Query()] = "new",
    before: Annotated[UUID | None, Query()] = None,
) -> ReportPage:
    """Bug reports, newest first, 50 at a time."""
    query = select(Submission).where(Submission.kind == KIND)
    if status != "all":
        done = Submission.done_at
        query = query.where(done.is_(None) if status == "new" else done.is_not(None))
    if before is not None:
        last = await db.get(Submission, before)
        if last is None:
            raise refuse(404, "report_not_found")
        query = query.where(
            tuple_(Submission.received_at, Submission.id) < tuple_(last.received_at, last.id)
        )
    query = query.order_by(Submission.received_at.desc(), Submission.id.desc()).limit(PAGE + 1)
    rows = list(await db.scalars(query))
    return ReportPage(reports=[report_out(row) for row in rows[:PAGE]], more=len(rows) > PAGE)


@router.get("/summary")
async def report_summary(current: AdminDep, db: Session, request: Request) -> ReportSummary:
    """How many reports are new, and how collecting them goes."""
    return await summarise(request, db)


@router.post("/collect", responses={status.HTTP_409_CONFLICT: error_response("`collecting_off`")})
async def collect_reports(current: AdminDep, db: Session, request: Request) -> ReportSummary:
    """Collect from the inbox now. A failure is in the summary, as for a round of the API's
    own."""
    if request.app.state.inbox is None:
        raise refuse(status.HTTP_409_CONFLICT, "collecting_off")
    await collector.collect(request.app.state.engine, request.app.state.inbox)
    return await summarise(request, db)


@router.patch("/{report_id}", responses=NOT_FOUND)
async def update_report(
    report_id: UUID, change: ReportDone, current: AdminDep, db: Session
) -> ReportOut:
    """Mark a report done, or new again. Done twice keeps the first date."""
    row = await find(db, report_id)
    if not change.done:
        row.done_at = None
    elif row.done_at is None:
        row.done_at = clock.now()
    await db.commit()
    logger.info("report changed admin=%s id=%s done=%s", current.username, row.id, change.done)
    return report_out(row)


@router.delete("/{report_id}", status_code=status.HTTP_204_NO_CONTENT, responses=NOT_FOUND)
async def remove_report(report_id: UUID, current: AdminDep, db: Session) -> None:
    """Delete a report. Its id alone is kept, so collecting can't bring it back."""
    if not await collector.forget(db, report_id):
        raise refuse(status.HTTP_404_NOT_FOUND, "report_not_found")
    await db.commit()
    logger.info("report deleted admin=%s id=%s", current.username, report_id)
