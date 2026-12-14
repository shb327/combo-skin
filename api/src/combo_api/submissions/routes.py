"""Admin endpoints for all submissions: how many are new, and collecting them. Every route
depends on `require_admin`."""

from fastapi import APIRouter, Request, status
from sqlalchemy import distinct, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from combo_api.admins.deps import ADMIN_RESPONSES, AdminDep, Session, error_response, refuse
from combo_api.submissions import collector, reports, suggestions
from combo_api.submissions.models import Collection, Submission
from combo_api.submissions.schemas import ReportCounts, SubmissionSummary, SuggestionCounts

router = APIRouter(prefix="/admin/submissions", tags=["admin"], responses=ADMIN_RESPONSES)


async def summarise(request: Request, db: AsyncSession) -> SubmissionSummary:
    report = Submission.kind == reports.KIND
    new = func.count().filter(report, reports.HAS_STATUS["new"])
    started = func.count().filter(report, reports.HAS_STATUS["in_progress"])
    pairs = func.count(distinct(Submission.details)).filter(
        Submission.kind == suggestions.KIND, Submission.done_at.is_(None)
    )
    counts = (await db.execute(select(new, started, pairs).select_from(Submission))).one()
    last = await db.get(Collection, 1, populate_existing=True)
    return SubmissionSummary(
        reports=ReportCounts(new=counts[0], in_progress=counts[1]),
        suggestions=SuggestionCounts(new=counts[2]),
        collecting=request.app.state.inbox is not None,
        last_collected_at=last.last_collected_at if last else None,
        last_error=last.last_error if last else None,
        unreadable=last.unreadable if last else 0,
    )


@router.get("/summary")
async def submission_summary(current: AdminDep, db: Session, request: Request) -> SubmissionSummary:
    """How many reports and suggested pairs are new, and how collecting them goes."""
    return await summarise(request, db)


@router.post("/collect", responses={status.HTTP_409_CONFLICT: error_response("`collecting_off`")})
async def collect_submissions(
    current: AdminDep, db: Session, request: Request
) -> SubmissionSummary:
    """Collect from the inbox now. A failure is in the summary, as for a round of the API's
    own."""
    if request.app.state.inbox is None:
        raise refuse(status.HTTP_409_CONFLICT, "collecting_off")
    await collector.collect(request.app.state.engine, request.app.state.inbox)
    return await summarise(request, db)
