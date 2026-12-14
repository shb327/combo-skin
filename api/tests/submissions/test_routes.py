"""Spec 038, criteria 24 and 25 (the API's side), and 27: the admin routes for reports."""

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
from tests.submissions.support import FakeInbox, row, waiting_report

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
        "done_at": None,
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


async def test_done_and_new_again(admin_client: AsyncClient, db_session: AsyncSession) -> None:
    one = row()
    await add(db_session, one)
    headers = await logged_in(admin_client)
    url = f"/admin/reports/{one.id}"
    done = await admin_client.patch(url, json={"done": True}, headers=headers)
    assert done.status_code == 200
    at = done.json()["done_at"]
    assert at is not None
    # Done twice keeps the first date, so it's kept no longer.
    again = await admin_client.patch(url, json={"done": True}, headers=headers)
    assert again.json()["done_at"] == at
    new = await admin_client.patch(url, json={"done": False}, headers=headers)
    assert new.json()["done_at"] is None
    for body in ({}, {"done": "yes"}, {"done": True, "body": "x"}):
        assert (await admin_client.patch(url, json=body, headers=headers)).status_code == 422
    missing = f"/admin/reports/{uuid.uuid4()}"
    response = await admin_client.patch(missing, json={"done": True}, headers=headers)
    assert (response.status_code, response.json()) == (404, {"detail": "report_not_found"})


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
    await add(db_session, row(), row(), row(done_at=datetime.now(UTC)))
    headers = await logged_in(admin_client)
    response = await admin_client.get("/admin/reports/summary")
    assert response.status_code == 200
    assert response.json() == {
        "new": 2,
        "collecting": False,
        "last_collected_at": None,
        "last_error": None,
        "unreadable": 0,
    }
    off = await admin_client.post("/admin/reports/collect", headers=headers)
    assert (off.status_code, off.json()) == (409, {"detail": "collecting_off"})


async def test_collect_now(app: FastAPI, admin_client: AsyncClient, committed: AsyncEngine) -> None:
    inbox = FakeInbox(waiting_report(), waiting_report(kind="combo"))
    app.state.inbox = inbox
    headers = await logged_in(admin_client)
    response = await admin_client.post("/admin/reports/collect", headers=headers)
    assert response.status_code == 200
    summary = response.json()
    assert summary["last_collected_at"] is not None
    assert {**summary, "last_collected_at": None} == {
        "new": 1,
        "collecting": True,
        "last_collected_at": None,
        "last_error": None,
        "unreadable": 1,
    }
    assert len((await listed(admin_client))["reports"]) == 1
