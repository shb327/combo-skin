"""Requests to the inbox Worker: what waits there, submissions and usage counts, and removing what
was saved. The token goes to the inbox's own origin and nowhere else."""

import json
import urllib.error
import urllib.request
from datetime import date
from typing import Any, Literal, Protocol
from urllib.parse import urlencode

import anyio

ROUTE = "/api/submissions"
COUNTS = "/api/counts"
TIMEOUT = 10
MAX_BYTES = 4 * 1024 * 1024
# Cloudflare refuses Python's own name.
CLIENT = "combo-skin-api"

CollectError = Literal["unreachable", "refused", "bad_answer", "not_saved"]


class InboxError(Exception):
    """Why collecting stopped. Holds the code, and the status the inbox refused with, never what
    was sent or answered."""

    def __init__(self, code: CollectError, status: int | None = None) -> None:
        super().__init__(code)
        self.code: CollectError = code
        self.status = status


class Inbox(Protocol):
    async def waiting(self, after: int) -> dict[str, Any]:
        """The oldest submissions after a place in the list, as the inbox answered."""
        ...

    async def remove(self, ids: list[str]) -> None: ...


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    """A redirect could take the token to another host: refuse it."""

    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        raise InboxError("bad_answer")


class HttpInbox:
    def __init__(self, url: str, token: str) -> None:
        self._url = url
        self._token = token
        self._opener = urllib.request.build_opener(_NoRedirects())

    def __repr__(self) -> str:
        return "HttpInbox(<hidden>)"

    async def waiting(self, after: int) -> dict[str, Any]:
        return await anyio.to_thread.run_sync(self._send, f"{ROUTE}?after={after}", None)

    async def remove(self, ids: list[str]) -> None:
        body = json.dumps({"ids": ids}).encode()
        await anyio.to_thread.run_sync(self._send, f"{ROUTE}/remove", body)

    async def days(self) -> dict[str, Any]:
        return await anyio.to_thread.run_sync(self._send, COUNTS, None)

    async def totals_of(self, day: date, after: tuple[str, str] | None) -> dict[str, Any]:
        query = "" if after is None else "?" + urlencode({"after": ",".join(after)})
        return await anyio.to_thread.run_sync(self._send, f"{COUNTS}/{day}{query}", None)

    async def remove_day(self, day: date) -> None:
        body = json.dumps({"day": day.isoformat()}).encode()
        await anyio.to_thread.run_sync(self._send, f"{COUNTS}/remove", body)

    def _send(self, path: str, body: bytes | None) -> dict[str, Any]:
        request = urllib.request.Request(  # noqa: S310  (the settings allow http(s) only)
            f"{self._url}{path}",
            data=body,
            headers={
                "Authorization": f"Bearer {self._token}",
                "Content-Type": "application/json",
                "User-Agent": CLIENT,
            },
        )
        try:
            with self._opener.open(request, timeout=TIMEOUT) as response:
                kind = (response.headers.get("Content-Type") or "").split(";")[0].strip()
                content = response.read(MAX_BYTES + 1)
        except urllib.error.HTTPError as error:
            with error:
                refused = error.code in (401, 403)
            raise InboxError("refused" if refused else "unreachable", error.code) from None
        except OSError, ValueError:
            # `from None`, here and above: the request, with the token, is in the original.
            raise InboxError("unreachable") from None
        if kind != "application/json" or len(content) > MAX_BYTES:
            raise InboxError("bad_answer")
        try:
            found = json.loads(content)
        except ValueError:
            raise InboxError("bad_answer") from None
        if not isinstance(found, dict):
            raise InboxError("bad_answer")
        return found
