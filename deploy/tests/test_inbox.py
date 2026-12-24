"""Spec 038, criteria 29 and 30: the `inbox` command, and the stop of a publish and a merge
deploy while the inbox Worker doesn't answer."""

import json
import re
import shutil
from pathlib import Path
from typing import Any

import pytest

from combo_publish.http import HttpError, Response
from combo_publish.inbox import FORMS, InboxSettings, load
from combo_publish.settings import SettingsError
from tests.support import ACCOUNT, INBOX_TOKEN, INBOX_URL, World, combo, json_response

INBOX = Path(__file__).parents[1] / "inbox"
DATABASE = "01234567-89ab-cdef-0123-456789abcdef"
SETTINGS = f"""\
account_id = "{ACCOUNT}"
worker_name = "inbox-test"
database_name = "inbox-db-test"
database_id = "{DATABASE}"
site_origin = "https://combo.skin"
"""
COUNTS_URL = "https://combo.skin/api/counts"


@pytest.fixture
def ready(world: World) -> World:
    """A checkout with the Worker in it, and its settings."""
    shutil.copytree(
        INBOX,
        world.repo / "deploy" / "inbox",
        ignore=shutil.ignore_patterns(".wrangler", ".dev.vars"),
    )
    (world.root / "inbox.toml").write_text(SETTINGS)
    return world


def deploys(world: World) -> list[Any]:
    return world.calls("inbox")


# Criterion 29


def test_it_makes_the_tables_then_deploys_on_the_site_s_route(ready: World) -> None:
    result = ready.run("inbox")
    assert result.code == 0, result.err
    tables, worker = deploys(ready)
    assert tables["argv"][:4] == ["d1", "migrations", "apply", "DB"]
    assert "--remote" in tables["argv"]
    assert worker["argv"][0] == "deploy"
    assert "--dry-run" not in worker["argv"]
    for call in (tables, worker):
        assert call["files"] == [
            "migrations/0001_submissions.sql",
            "migrations/0002_limits_by_kind.sql",
            "migrations/0003_counts.sql",
            "src/counts.js",
            "src/http.js",
            "src/kinds.js",
            "src/store.js",
            "src/visitor.js",
            "src/worker.js",
            "wrangler.json",
        ]
        config = call["config"]
        assert config["name"] == "inbox-test"
        assert config["routes"] == [{"pattern": "combo.skin/api/*", "zone_name": "combo.skin"}]
        assert config["vars"] == {"SITE_ORIGIN": "https://combo.skin"}
        assert config["workers_dev"] is False
        assert config["preview_urls"] is False
        assert config["observability"] == {"enabled": False}
        assert config["triggers"]["crons"]
        [database] = config["d1_databases"]
        assert database["database_id"] == DATABASE
        assert database["database_name"] == "inbox-db-test"
        assert database["migrations_dir"] == "migrations"
    assert "The inbox answers at https://combo.skin/api/" in result.out


def test_only_wrangler_gets_the_token_and_only_in_its_environment(ready: World) -> None:
    result = ready.run("inbox")
    calls = ready.calls("wrangler")
    assert len(calls) == 2
    for call in calls:
        assert call["env"]["CLOUDFLARE_API_TOKEN"] == INBOX_TOKEN
        assert call["env"]["CLOUDFLARE_ACCOUNT_ID"] == ACCOUNT
        assert "wrangler-home" in call["env"]["HOME"]
        assert INBOX_TOKEN not in json.dumps(call["argv"])
    assert INBOX_TOKEN not in result.out + result.err
    assert INBOX_TOKEN not in json.dumps(deploys(ready))
    assert all(INBOX_TOKEN not in json.dumps(sent) for _, sent in ready.http.requests)


def test_a_dry_run_changes_nothing_and_reads_no_token(ready: World) -> None:
    del ready.keychain.values["combo-skin-inbox"]
    result = ready.run("inbox", "--dry-run")
    assert result.code == 0, result.err
    [call] = deploys(ready)
    assert call["argv"][:2] == ["deploy", "--dry-run"]
    assert "CLOUDFLARE_API_TOKEN" not in ready.calls("wrangler")[0]["env"]
    assert "combo.skin/api/*" in result.out
    assert "0001_submissions.sql" in result.out
    assert "nothing was changed" in result.out
    assert ready.http.requests == []


def test_a_missing_credential_or_settings_file_is_named(ready: World) -> None:
    del ready.keychain.values["combo-skin-inbox"]
    result = ready.run("inbox")
    assert result.code == 1
    assert "security add-generic-password -U -s combo-skin-inbox -a combo-skin -w" in result.err
    (ready.root / "inbox.toml").unlink()
    result = ready.run("inbox")
    assert result.code == 1
    assert "inbox.example.toml" in result.err
    assert deploys(ready) == []


@pytest.mark.parametrize(
    ("old", "new", "said"),
    [
        (f'account_id = "{ACCOUNT}"\n', "", "Missing settings: account_id"),
        ('worker_name = "inbox-test"', 'worker_name = "Inbox Test"', "worker_name"),
        (DATABASE, "00000000-0000-0000-0000-000000000000", "database_id"),
        (DATABASE, "x", "database_id"),
        ("https://combo.skin", "http://combo.skin", "site_origin"),
        ("https://combo.skin", "https://combo.skin:8443", "site_origin"),
        ("account_id", "acount_id", "Unknown settings: acount_id"),
    ],
)
def test_a_bad_setting_is_named(tmp_path: Path, old: str, new: str, said: str) -> None:
    path = tmp_path / "inbox.toml"
    path.write_text(SETTINGS.replace(old, new))
    with pytest.raises(SettingsError, match=said):
        load(path)


def test_the_example_lists_every_setting(tmp_path: Path) -> None:
    example = (INBOX.parent / "inbox.example.toml").read_text()
    for name in InboxSettings.__dataclass_fields__:
        assert f"{name} = " in example, name
    path = tmp_path / "inbox.toml"
    path.write_text(example.replace("00000000-0000-0000-0000-000000000000", DATABASE))
    load(path)


@pytest.mark.parametrize("step", ["d1", "deploy"])
def test_a_failing_wrangler_stops_it(ready: World, step: str) -> None:
    ready.config["fail"] = [step]
    ready.write_config()
    result = ready.run("inbox")
    assert result.code == 1
    assert "Wrangler failed!" in result.err
    assert len(deploys(ready)) == (1 if step == "d1" else 2)


def test_before_its_secret_is_set_it_says_what_is_next(ready: World) -> None:
    ready.http.override[INBOX_URL] = json_response({"error": "unavailable"}, 503)
    result = ready.run("inbox")
    assert result.code == 0, result.err
    assert "COLLECT_TOKEN" in result.out
    result = ready.run("inbox", "--check")
    assert result.code == 1
    assert "COLLECT_TOKEN" in result.err


def test_the_check_asks_the_site_s_own_address(ready: World) -> None:
    result = ready.run("inbox", "--check")
    assert result.code == 0, result.err
    assert deploys(ready) == []
    asked = dict(ready.http.requests)
    forms = [f"POST {INBOX_URL}/{kind}" for kind in ("bug", "combo")]
    assert set(asked) == {INBOX_URL, *forms, COUNTS_URL, "https://combo.skin/"}
    for form in forms:
        assert asked[form]["Origin"] == "https://combo.skin"
    assert "authorization" not in {name.lower() for sent in asked.values() for name in sent}
    assert "takes bug reports and combos" in result.out


@pytest.mark.parametrize(
    ("url", "answer", "said"),
    [
        # Pages answered: the route isn't in front of it.
        (INBOX_URL, Response(200, b"<html>", {"content-type": "text/html"}), "isn't the inbox"),
        (f"{INBOX_URL}/bug", Response(405, b"", {}), "isn't the inbox"),
        (f"{INBOX_URL}/bug", json_response({"error": "origin_not_allowed"}, 403), "site_origin"),
        ("https://combo.skin/", Response(500, b"", {}), "home page"),
    ],
)
def test_the_check_stops_at_anything_else(
    ready: World, url: str, answer: Response, said: str
) -> None:
    ready.http.override[url] = answer
    result = ready.run("inbox", "--check")
    assert result.code == 1
    assert said in result.err


# Spec 039, criterion 31: every form of the site has its kind at the Worker.

# What the Worker of spec 038 says about a combo.
UNKNOWN = json_response({"error": "not_found"}, 404)


@pytest.mark.parametrize(("kind", "named"), [("bug", "bug reports"), ("combo", "combos")])
@pytest.mark.parametrize(
    "command", [("publish",), ("deploy-code", "build", "--out", "{out}"), ("inbox", "--check")]
)
def test_a_form_the_inbox_does_not_take_stops_a_deploy(
    ready: World, command: tuple[str, ...], kind: str, named: str
) -> None:
    ready.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    assert ready.run("publish").code == 0
    deployments = len(list((ready.root / "deployments").iterdir()))
    ready.http.override[f"{INBOX_URL}/{kind}"] = UNKNOWN
    out = ready.root / "out"
    result = ready.run(*[part.format(out=out) for part in command])
    assert result.code == 1
    assert f"doesn't take {named}" in result.err
    assert len(list((ready.root / "deployments").iterdir())) == deployments
    assert not out.exists()


def test_after_a_deploy_it_waits_for_the_new_worker(ready: World) -> None:
    """Cloudflare can answer with the old one for a moment."""
    answers = [UNKNOWN, UNKNOWN]

    def late() -> Response:
        return answers.pop() if answers else json_response({"error": "invalid_json"}, 400)

    ready.http.override[f"{INBOX_URL}/combo"] = late
    result = ready.run("inbox")
    assert result.code == 0, result.err
    assert answers == []
    assert "takes bug reports and combos" in result.out


def test_the_check_and_the_worker_know_every_form_of_the_site() -> None:
    client = (INBOX.parents[1] / "website" / "src" / "api" / "client.ts").read_text()
    [union] = re.findall(r"^export type FormKind = (.+)$", client, re.MULTILINE)
    site = set(re.findall(r"'([a-z]+)'", union))
    worker = set(re.findall(r"\['([a-z]+)', \w+\]", (INBOX / "src" / "kinds.js").read_text()))
    assert site
    assert site <= set(FORMS)
    assert set(FORMS) == worker


# Spec 041, criterion 23: the counts never stop anything.

COUNTS = "It counts how the site is used."
NO_COUNTS = "It doesn't count how the site is used yet."


def no_answer() -> Response:
    raise HttpError("No answer")


def test_the_check_says_whether_it_counts(ready: World) -> None:
    result = ready.run("inbox", "--check")
    assert COUNTS in result.out
    for answer in (UNKNOWN, json_response({"error": "unavailable"}, 503), no_answer):
        ready.http.override[COUNTS_URL] = answer
        result = ready.run("inbox", "--check")
        assert result.code == 0, result.err
        assert NO_COUNTS in result.out
        assert COUNTS not in result.out


def test_a_deploy_waits_for_the_worker_that_counts(ready: World) -> None:
    answers = [UNKNOWN, UNKNOWN]

    def late() -> Response:
        return answers.pop() if answers else json_response({"error": "not_authenticated"}, 401)

    ready.http.override[COUNTS_URL] = late
    result = ready.run("inbox")
    assert result.code == 0, result.err
    assert COUNTS in result.out


def test_a_publish_and_a_merge_deploy_go_on_without_the_counts(ready: World) -> None:
    ready.http.override[COUNTS_URL] = UNKNOWN
    ready.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    result = ready.run("publish")
    assert result.code == 0, result.err
    result = ready.run("deploy-code", "build", "--out", str(ready.root / "out"))
    assert result.code == 0, result.err
    assert COUNTS_URL not in dict(ready.http.requests)


# Criterion 30

NOT_THERE = [
    Response(200, b"<!doctype html>", {"content-type": "text/html"}),
    Response(404, b"", {}),
    json_response({"error": "unavailable"}, 503),
    json_response({"message": "Unauthorized"}, 401),
]


@pytest.mark.parametrize("answer", NOT_THERE)
def test_a_publish_stops_before_it_deploys(world: World, answer: Response) -> None:
    world.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    world.http.override[INBOX_URL] = answer
    result = world.run("publish")
    assert result.code == 1
    assert "The site's forms have nowhere to send to" in result.err
    assert not list((world.root / "deployments").iterdir())
    assert world.public.puts == []


def test_a_merge_deploy_stops_before_it_builds(world: World) -> None:
    world.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    assert world.run("publish").code == 0
    builds = len(world.calls("npm"))
    world.http.override[INBOX_URL] = NOT_THERE[0]
    out = world.root / "out"
    result = world.run("deploy-code", "build", "--out", str(out))
    assert result.code == 1
    assert "Failed: The site's forms have nowhere to send to" in result.err
    assert len(world.calls("npm")) == builds
    assert not out.exists()


def test_no_answer_is_tried_again_first(world: World) -> None:
    world.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    tries = 0

    def flaky() -> Response:
        nonlocal tries
        tries += 1
        if tries < 3:
            raise HttpError("No answer")
        return json_response({"error": "not_authenticated"}, 401)

    world.http.override[INBOX_URL] = flaky
    assert world.run("publish").code == 0
    assert tries == 3


def test_a_preview_goes_out_without_the_inbox(world: World) -> None:
    # It's on a pages.dev address, where the forms never work.
    world.add(combo("a", ("specialist", "mogul"), ("karambit", "fade")))
    world.http.override[INBOX_URL] = NOT_THERE[0]
    assert world.run("publish", "--preview").code == 0
