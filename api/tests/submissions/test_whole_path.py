"""Spec 038, criterion 18, and spec 039, criterion 15: a report and a combo posted to the real
Worker, in wrangler's local mode, are in PostgreSQL after one collection and gone from the Worker.
Spec 041, criterion 27: so are usage counts. No account and no network.

Needs the pinned wrangler (`npm ci` in deploy/): skipped without it, but in the `inbox` workflow,
which sets INBOX_REQUIRED.
"""

import json
import os
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy.ext.asyncio import AsyncEngine

from combo_api.submissions import collector
from combo_api.submissions.inbox import HttpInbox
from combo_api.usage import collector as usage
from tests.submissions.support import TOKEN, stored
from tests.support import API_DIR
from tests.usage.support import clean, days, saved

DEPLOY = API_DIR.parent / "deploy"
WRANGLER = DEPLOY / "node_modules" / ".bin" / "wrangler"
CONFIG = DEPLOY / "inbox" / "wrangler.json"
SITE = "https://site.example"
START_SECONDS = 60

pytestmark = [
    pytest.mark.anyio,
    pytest.mark.skipif(
        not WRANGLER.exists() and "INBOX_REQUIRED" not in os.environ,
        reason="needs npm ci in deploy/",
    ),
]


@dataclass
class Worker:
    url: str
    output: Path

    def post(self, sent: dict[str, Any], kind: str = "bug") -> tuple[int, dict[str, Any]]:
        return self._post(f"submissions/{kind}", sent)

    def count(self, *events: list[str]) -> int:
        return self._post("counts", {"events": events})[0]

    def _post(self, route: str, sent: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        request = urllib.request.Request(  # noqa: S310
            f"{self.url}/api/{route}",
            data=json.dumps(sent).encode(),
            headers={
                "Origin": SITE,
                "Content-Type": "application/json",
                "User-Agent": "MARK-BROWSER/1.0",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as answer:  # noqa: S310
                return answer.status, json.loads(answer.read() or b"{}")
        except urllib.error.HTTPError as error:
            with error:
                return error.code, json.load(error)


def free_port() -> int:
    with socket.socket() as found:
        found.bind(("127.0.0.1", 0))
        port: int = found.getsockname()[1]
        return port


@pytest.fixture(scope="module")
def worker(tmp_path_factory: pytest.TempPathFactory) -> Iterator[Worker]:
    folder = tmp_path_factory.mktemp("inbox")
    output = folder / "output.txt"
    # A home of its own: no login and no settings of this machine's wrangler.
    env = {
        "PATH": os.environ["PATH"],
        "HOME": str(folder),
        "WRANGLER_SEND_METRICS": "false",
        # Without it, wrangler asks Cloudflare for this machine's connection and keeps the answer.
        "CLOUDFLARE_CF_FETCH_ENABLED": "false",
    }
    common = ["--config", str(CONFIG), "--persist-to", str(folder / "state")]
    subprocess.run(  # noqa: S603
        [str(WRANGLER), "d1", "migrations", "apply", "DB", "--local", *common],
        cwd=folder,
        env=env,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=True,
    )
    port = free_port()
    with output.open("wb") as log:
        process = subprocess.Popen(  # noqa: S603
            [
                str(WRANGLER),
                "dev",
                *common,
                *("--ip", "127.0.0.1", "--port", str(port), "--log-level", "debug"),
                *("--var", f"SITE_ORIGIN:{SITE}", "--var", f"COLLECT_TOKEN:{TOKEN}"),
            ],
            cwd=folder,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=log,
            stderr=subprocess.STDOUT,
        )
        try:
            made = Worker(f"http://127.0.0.1:{port}", output)
            deadline = time.monotonic() + START_SECONDS
            while True:
                try:
                    made.post({})
                    break
                except OSError:
                    if process.poll() is not None or time.monotonic() > deadline:
                        pytest.fail(f"wrangler dev did not start:\n{output.read_text()[-2000:]}")
                    time.sleep(0.2)
            yield made
        finally:
            process.terminate()
            process.wait(10)


async def test_a_report_travels_from_the_worker_to_postgresql(
    committed: AsyncEngine, worker: Worker
) -> None:
    text = "MARK-TEXT 😀\n<b>two</b>\t'; DROP TABLE submissions; --"
    report = {
        "id": str(uuid.uuid4()),
        "description": text,
        "contact": "MARK-CONTACT",
        "screen": {"width": 1440, "height": 900, "scale": 2},
        "window": {"width": 1440, "height": 789},
        "topic": "",
    }
    plain = {"id": str(uuid.uuid4()), "description": "Short"}
    assert worker.post(report) == (201, {"status": "stored"})
    assert worker.post(plain) == (201, {"status": "stored"})
    assert worker.post({**plain, "description": ""})[0] == 422

    inbox = HttpInbox(worker.url, TOKEN)
    assert (await inbox.waiting(0))["waiting"] == 2
    await collector.collect(committed, inbox)

    by_id = {str(row.id): row for row in await stored(committed)}
    assert set(by_id) == {report["id"], plain["id"]}
    saved = by_id[str(report["id"])]
    assert (saved.body, saved.contact) == (text, "MARK-CONTACT")
    assert saved.details["browser"] == "MARK-BROWSER/1.0"
    assert saved.details["screen"] == report["screen"]
    assert by_id[str(plain["id"])].contact is None
    assert (await inbox.waiting(0)) == {"items": [], "waiting": 0}

    # Criterion 28: the Worker's own output.
    written = worker.output.read_text()
    assert written
    assert "MARK" not in written


async def test_a_combo_travels_beside_a_report(committed: AsyncEngine, worker: Worker) -> None:
    text = "MARK-TEXT 😀\n<b>two</b>\t'; DROP TABLE submissions; --"
    combo = {
        "id": str(uuid.uuid4()),
        "gloves": {"type": "mark-slug", "finish": "vice"},
        "knife": {"type": "butterfly", "finish": "doppler-phase-2"},
        "description": text,
        "contact": "MARK-CONTACT",
        "topic": "",
    }
    pair = {name: combo[name] for name in ("gloves", "knife")}
    alone = {"id": str(uuid.uuid4()), **pair}
    report = {"id": str(uuid.uuid4()), "description": "Short"}
    assert worker.post(combo, "combo") == (201, {"status": "stored"})
    assert worker.post(report) == (201, {"status": "stored"})
    assert worker.post(alone, "combo") == (201, {"status": "stored"})
    assert worker.post({**alone, "knife": "MARK-TEXT"}, "combo")[0] == 422

    inbox = HttpInbox(worker.url, TOKEN)
    await collector.collect(committed, inbox)
    by_id = {str(row.id): row for row in await stored(committed)}
    assert set(by_id) == {combo["id"], alone["id"], report["id"]}
    saved = by_id[str(combo["id"])]
    assert (saved.kind, saved.body, saved.contact) == ("combo", text, "MARK-CONTACT")
    assert saved.details == pair
    assert (by_id[str(alone["id"])].body, by_id[str(alone["id"])].contact) == ("", None)
    assert by_id[str(report["id"])].kind == "bug"
    assert (await inbox.waiting(0)) == {"items": [], "waiting": 0}

    # Criterion 30: the Worker's own output.
    written = worker.output.read_text()
    assert written
    assert "mark" not in written.lower()


async def test_a_wrong_token_collects_nothing(committed: AsyncEngine, worker: Worker) -> None:
    assert worker.post({"id": str(uuid.uuid4()), "description": "Waits"})[0] == 201
    await collector.collect(committed, HttpInbox(worker.url, TOKEN[::-1]))
    assert await stored(committed) == []
    await collector.collect(committed, HttpInbox(worker.url, TOKEN))
    assert len(await stored(committed)) == 1


async def test_counts_travel_from_the_worker_to_postgresql(
    committed: AsyncEngine, worker: Worker, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def found(db: Any) -> usage.Known:
        return usage.Known(finishes={"glove/sport/vice"}, combos={"0a1b2c3d4e5f"}, agents=set())

    monkeypatch.setattr(usage, "known", found)
    await clean(committed)
    try:
        view = ["item_view", "glove/sport/vice"]
        assert worker.count(view, ["combo_view", "0a1b2c3d4e5f"], ["search"]) == 204
        assert worker.count(view, ["item_view", "glove/mark/mark"]) == 204
        assert worker.count(["item_view", "MARK"]) == 422
        inbox = HttpInbox(worker.url, TOKEN)
        # Twice: saving the totals again changes nothing.
        for _ in range(2):
            await usage.collect(committed, inbox)
        [totals] = (await saved(committed)).values()
        assert totals == {
            ("item_view", "glove/sport/vice"): 2,
            ("combo_view", "0a1b2c3d4e5f"): 1,
            ("search", ""): 1,
        }
        # Today isn't over, so it stays in the Worker.
        assert list((await days(committed)).values()) == [(False, False)]
        assert len((await inbox.days())["days"]) == 1
    finally:
        await clean(committed)
    assert "mark" not in worker.output.read_text().lower()
