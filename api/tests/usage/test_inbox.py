"""Spec 041: the requests for the counts, against a real local server."""

import json
from datetime import date

import pytest

from combo_api.submissions.inbox import HttpInbox, InboxError
from tests.submissions.support import TOKEN
from tests.submissions.test_inbox import Server, server  # noqa: F401

pytestmark = pytest.mark.anyio

DAY = date(2026, 12, 23)


async def test_it_reads_and_removes_with_the_token(server: Server) -> None:  # noqa: F811
    client = HttpInbox(server.url, TOKEN)
    server.says({"days": []})
    assert await client.days() == {"days": []}
    await client.totals_of(DAY, None)
    await client.totals_of(DAY, ("item_view", "glove/sport/vice"))
    await client.remove_day(DAY)
    assert [(method, path) for method, path, _, _ in server.requests] == [
        ("GET", "/api/counts"),
        ("GET", "/api/counts/2026-12-23"),
        ("GET", "/api/counts/2026-12-23?after=item_view%2Cglove%2Fsport%2Fvice"),
        ("POST", "/api/counts/remove"),
    ]
    assert json.loads(server.requests[-1][3]) == {"day": "2026-12-23"}
    for _, _, headers, _ in server.requests:
        assert headers["Authorization"] == f"Bearer {TOKEN}"
        assert "Origin" not in headers


@pytest.mark.parametrize("status", [404, 409, 429, 503])
async def test_a_refusal_keeps_its_status(server: Server, status: int) -> None:  # noqa: F811
    server.says({"error": "x"}, status)
    with pytest.raises(InboxError) as error:
        await HttpInbox(server.url, TOKEN).days()
    assert (error.value.code, error.value.status) == ("unreachable", status)
