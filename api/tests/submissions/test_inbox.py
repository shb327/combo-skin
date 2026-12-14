"""Spec 038, criterion 22: the requests to the inbox, against a real local server."""

import json
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

import pytest

from combo_api.submissions import inbox
from combo_api.submissions.inbox import HttpInbox, InboxError
from tests.submissions.support import TOKEN

pytestmark = pytest.mark.anyio


class Server:
    """Answers every request with `answer`, and remembers them."""

    def __init__(self) -> None:
        self.answer: tuple[int, dict[str, str], bytes] = (200, {}, b"")
        self.requests: list[tuple[str, str, dict[str, str], bytes]] = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def _any(self) -> None:
                body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
                outer.requests.append((self.command, self.path, dict(self.headers), body))
                status, headers, content = outer.answer
                self.send_response(status)
                for name, value in headers.items():
                    self.send_header(name, value)
                self.send_header("Content-Length", str(len(content)))
                self.end_headers()
                self.wfile.write(content)

            do_GET = do_POST = _any

            def log_message(self, *args: Any) -> None:
                pass

        self.http = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.http.server_port}"
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def says(self, body: Any, status: int = 200) -> None:
        self.answer = (status, {"Content-Type": "application/json"}, json.dumps(body).encode())


@pytest.fixture
def server() -> Iterator[Server]:
    made = Server()
    yield made
    made.http.shutdown()
    made.http.server_close()


async def test_it_lists_and_removes_with_the_token(server: Server) -> None:
    client = HttpInbox(server.url, TOKEN)
    server.says({"items": [], "waiting": 0})
    assert await client.waiting(7) == {"items": [], "waiting": 0}
    server.says({"removed": 1})
    await client.remove(["one"])
    (method, path, headers, _), (method2, path2, headers2, body2) = server.requests
    assert (method, path) == ("GET", "/api/submissions?after=7")
    assert (method2, path2) == ("POST", "/api/submissions/remove")
    assert json.loads(body2) == {"ids": ["one"]}
    for sent in (headers, headers2):
        assert sent["Authorization"] == f"Bearer {TOKEN}"
        assert "Origin" not in sent
        # Cloudflare refuses Python's own name.
        assert "urllib" not in sent["User-Agent"].lower()


async def fails(server: Server, code: str) -> None:
    client = HttpInbox(server.url, TOKEN)
    for call in (client.waiting(0), client.remove(["one"])):
        with pytest.raises(InboxError) as error:
            await call
        assert error.value.code == code
        assert TOKEN not in str(error.value)


@pytest.mark.parametrize("status", [401, 403])
async def test_a_refused_token_is_named(server: Server, status: int) -> None:
    server.says({"error": "not_authenticated"}, status)
    await fails(server, "refused")


@pytest.mark.parametrize("status", [500, 502, 503, 404, 405])
async def test_a_failing_inbox_did_not_answer(server: Server, status: int) -> None:
    server.says({"error": "unavailable"}, status)
    await fails(server, "unreachable")


@pytest.mark.parametrize(
    "answer",
    [
        (200, {"Content-Type": "text/html"}, b"<!doctype html>"),
        (200, {"Content-Type": "application/json"}, b"{"),
        (200, {"Content-Type": "application/json"}, b"[]"),
        (200, {"Content-Type": "application/json"}, b'"\xff"'),
    ],
)
async def test_anything_but_json_is_a_bad_answer(
    server: Server, answer: tuple[int, dict[str, str], bytes]
) -> None:
    server.answer = answer
    await fails(server, "bad_answer")


async def test_a_redirect_is_not_followed(server: Server) -> None:
    target = Server()
    try:
        server.answer = (302, {"Location": f"{target.url}/api/submissions"}, b"")
        await fails(server, "bad_answer")
        assert target.requests == []
    finally:
        target.http.shutdown()
        target.http.server_close()


async def test_a_long_answer_is_cut_off(server: Server, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(inbox, "MAX_BYTES", 100)
    server.says({"items": [], "waiting": 0, "more": "x" * 100})
    await fails(server, "bad_answer")


async def test_no_answer_is_unreachable(monkeypatch: pytest.MonkeyPatch) -> None:
    made = Server()
    made.http.shutdown()
    made.http.server_close()
    await fails(made, "unreachable")
