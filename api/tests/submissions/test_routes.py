"""Spec 038, criteria 24 and 25 (the API's side), and 27, and spec 039, criteria 25 to 27 and 29:
the admin routes for reports, and the state of collecting."""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from fastapi import FastAPI
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from combo_api.submissions.models import RemovedSubmission, Submission
from tests.combos.support import logged_in
from tests.submissions.support import (
    GLOVES,
    KNIFE,
    FakeInbox,
    row,
    suggestion,
    waiting_combo,
    waiting_report,
)

pytestmark = [pytest.mark.anyio, pytest.mark.usefixtures("committed", "admin")]


async def add(db: AsyncSession, *rows: Submission) -> None:
    db.add_all(rows)
    await db.commit()


async def listed(client: AsyncClient, **params: Any) -> dict[str, Any]:
    response = await client.get("/admin/reports", params=params)
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    found: dict[str, Any] = response.json()
    return found


async def test_the_list(admin_client: AsyncClient, db_session: AsyncSession) -> None:
    now = datetime.now(UTC)
    full = row(
        body="<b>one</b>\ntwo",
        contact="someone on Discord",
        details={
            "browser": "TestBrowser/1.0",
            "screen": {"width": 1440, "height": 900, "scale": 2},
            "window": {"width": 1440, "height": 789, "scale": None},
        },
        received_at=now - timedelta(hours=2),
    )
    newer = row(received_at=now - timedelta(hours=1))
    done = row(received_at=now - timedelta(hours=3), done_at=now)
    await add(db_session, full, newer, done)
    await logged_in(admin_client)

    found = await listed(admin_client)
    assert [one["id"] for one in found["reports"]] == [str(newer.id), str(full.id)]
    assert found["more"] is False
    assert found["reports"][1] == {
        "id": str(full.id),
        "description": "<b>one</b>\ntwo",
        "contact": "someone on Discord",
        "browser": "TestBrowser/1.0",
        "screen": {"width": 1440, "height": 900, "scale": 2},
        "window": {"width": 1440, "height": 789, "scale": None},
        "received_at": full.received_at.isoformat().replace("+00:00", "Z"),
        "status": "new",
    }
    assert [one["id"] for one in (await listed(admin_client, status="done"))["reports"]] == [
        str(done.id)
    ]
    assert len((await listed(admin_client, status="all"))["reports"]) == 3
    assert (await admin_client.get("/admin/reports?status=old")).status_code == 422


async def test_the_list_goes_on_after_50(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    # All at the same moment: the id decides.
    at = datetime.now(UTC) - timedelta(hours=1)
    await add(db_session, *[row(received_at=at) for _ in range(60)])
    await logged_in(admin_client)
    first = await listed(admin_client)
    assert (len(first["reports"]), first["more"]) == (50, True)
    rest = await listed(admin_client, before=first["reports"][-1]["id"])
    assert (len(rest["reports"]), rest["more"]) == (10, False)
    assert len({one["id"] for one in first["reports"] + rest["reports"]}) == 60
    missing = await admin_client.get("/admin/reports", params={"before": str(uuid.uuid4())})
    assert (missing.status_code, missing.json()) == (404, {"detail": "report_not_found"})


async def test_a_report_goes_through_its_statuses(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    one = row()
    await add(db_session, one)
    headers = await logged_in(admin_client)
    url = f"/admin/reports/{one.id}"

    async def mark(status: str) -> tuple[datetime | None, datetime | None]:
        response = await admin_client.patch(url, json={"status": status}, headers=headers)
        assert response.status_code == 200, response.text
        assert response.json()["status"] == status
        for name in ("new", "in_progress", "done"):
            found = (await listed(admin_client, status=name))["reports"]
            assert len(found) == (1 if name == status else 0), name
        await db_session.refresh(one)
        return one.started_at, one.done_at

    started, done = await mark("in_progress")
    assert started is not None
    assert done is None
    # The status it has already keeps its date, so a done report is kept no longer.
    assert await mark("in_progress") == (started, None)
    _, done = await mark("done")
    assert done is not None
    assert await mark("done") == (started, done)
    assert await mark("new") == (None, None)
    _, done = await mark("done")
    assert done is not None
    started, done = await mark("in_progress")
    assert started is not None
    assert done is None

    for body in ({}, {"status": "old"}, {"done": True}, {"status": "done", "body": "x"}):
        assert (await admin_client.patch(url, json=body, headers=headers)).status_code == 422
    missing = f"/admin/reports/{uuid.uuid4()}"
    response = await admin_client.patch(missing, json={"status": "done"}, headers=headers)
    assert (response.status_code, response.json()) == (404, {"detail": "report_not_found"})


async def test_a_suggestion_is_no_report(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    one = suggestion()
    await add(db_session, one)
    headers = await logged_in(admin_client)
    assert (await listed(admin_client, status="all"))["reports"] == []
    url = f"/admin/reports/{one.id}"
    missing = (404, {"detail": "report_not_found"})
    changed = await admin_client.patch(url, json={"status": "done"}, headers=headers)
    assert (changed.status_code, changed.json()) == missing
    gone = await admin_client.delete(url, headers=headers)
    assert (gone.status_code, gone.json()) == missing
    after = await admin_client.get("/admin/reports", params={"before": str(one.id)})
    assert (after.status_code, after.json()) == missing
    assert len((await db_session.scalars(select(Submission))).all()) == 1


async def test_delete_keeps_the_id_only(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    one = row()
    await add(db_session, one)
    headers = await logged_in(admin_client)
    gone = await admin_client.delete(f"/admin/reports/{one.id}", headers=headers)
    assert (gone.status_code, gone.content) == (204, b"")
    assert (await db_session.scalars(select(Submission))).all() == []
    [kept] = (await db_session.scalars(select(RemovedSubmission))).all()
    assert kept.id == one.id
    again = await admin_client.delete(f"/admin/reports/{one.id}", headers=headers)
    assert again.status_code == 404


async def test_the_summary_without_collecting(
    admin_client: AsyncClient, db_session: AsyncSession
) -> None:
    now = datetime.now(UTC)
    await add(
        db_session,
        *(row(), row(), row(started_at=now), row(done_at=now), row(started_at=now, done_at=now)),
        # Two new pairs: one sent twice, one resolved once and sent again.
        *(suggestion(), suggestion()),
        *(suggestion(knife=GLOVES, done_at=now), suggestion(knife=GLOVES)),
        suggestion(gloves=KNIFE, done_at=now),
    )
    headers = await logged_in(admin_client)
    response = await admin_client.get("/admin/submissions/summary")
    assert response.status_code == 200
    assert response.json() == {
        "reports": {"new": 2, "in_progress": 1},
        "suggestions": {"new": 2},
        "collecting": False,
        "last_collected_at": None,
        "last_error": None,
        "unreadable": 0,
    }
    off = await admin_client.post("/admin/submissions/collect", headers=headers)
    assert (off.status_code, off.json()) == (409, {"detail": "collecting_off"})


async def test_collect_now(app: FastAPI, admin_client: AsyncClient, committed: AsyncEngine) -> None:
    inbox = FakeInbox(waiting_report(), waiting_combo(), waiting_report(kind="combo"))
    app.state.inbox = inbox
    headers = await logged_in(admin_client)
    response = await admin_client.post("/admin/submissions/collect", headers=headers)
    assert response.status_code == 200
    summary = response.json()
    assert summary["last_collected_at"] is not None
    assert {**summary, "last_collected_at": None} == {
        "reports": {"new": 1, "in_progress": 0},
        "suggestions": {"new": 1},
        "collecting": True,
        "last_collected_at": None,
        "last_error": None,
        "unreadable": 1,
    }
    assert len((await listed(admin_client))["reports"]) == 1
