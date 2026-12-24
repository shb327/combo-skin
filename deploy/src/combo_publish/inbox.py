"""`inbox`: deploys the Worker that takes what visitors send from the site's forms, and checks
that it answers at the site's address and knows every form (specs 038 and 039). A publish and a
merge deploy run the same check, so no form goes live without it. It also says whether the Worker
counts how the site is used (spec 041), which stops nothing: a lost count breaks no promise."""

import json
import re
import shutil
import tomllib
from collections.abc import Callable, Mapping
from dataclasses import dataclass, fields
from pathlib import Path
from urllib.parse import urlsplit

from combo_publish import wrangler
from combo_publish.app import CommandError, Deps
from combo_publish.http import Http, HttpError, Response
from combo_publish.proc import run as run_tool
from combo_publish.settings import NAME, SERVICE, SettingsError, https_origin

# The Worker's folder in the checkout the command runs from, and what of it is deployed.
FOLDER = Path("deploy") / "inbox"
CONFIG = "wrangler.json"
PARTS = ("src", "migrations")
ROUTE = "/api/submissions"
COUNTS = "/api/counts"
# The site's forms by their kind, and what the Worker takes from each.
FORMS = {"bug": "bug reports", "combo": "combos"}
UUID = re.compile(r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$")
UNSET = "00000000-0000-0000-0000-000000000000"
TRIES = 5
WAIT_S = 3.0
DEFAULTS = {"token_service": "combo-skin-inbox"}
NEXT = (
    "The inbox answers, but refuses everything: set its secret COLLECT_TOKEN, or its database "
    "failed (deploy/README.md, The inbox)"
)


@dataclass(frozen=True)
class InboxSettings:
    """`deploy/inbox.toml` (gitignored). None of it is a secret. It's not in publish.toml, whose
    settings every checkout on the Mac must know, the one that runs the backup included."""

    account_id: str
    worker_name: str
    database_name: str
    database_id: str
    site_origin: str
    token_service: str

    @property
    def zone(self) -> str:
        return urlsplit(self.site_origin).netloc


def parse(raw: Mapping[str, object]) -> InboxSettings:
    known = [field.name for field in fields(InboxSettings)]
    unknown = sorted(set(raw) - set(known))
    if unknown:
        raise SettingsError(f"Unknown settings: {', '.join(unknown)}")
    values = {**DEFAULTS, **raw}
    missing = [name for name in known if name not in values]
    if missing:
        raise SettingsError(f"Missing settings: {', '.join(missing)}")
    text: dict[str, str] = {}
    for name in known:
        value = values[name]
        if not isinstance(value, str) or not value:
            raise SettingsError(f"{name} must be a non-empty string")
        text[name] = value
    if not re.fullmatch(r"[0-9a-f]{32}", text["account_id"]):
        raise SettingsError("account_id must be the 32-character account id")
    for name in ("worker_name", "database_name"):
        if not NAME.fullmatch(text[name]):
            raise SettingsError(f"{name} must be lower-case letters, digits and hyphens")
    if not UUID.fullmatch(text["database_id"]) or text["database_id"] == UNSET:
        raise SettingsError("database_id must be the D1 database's id")
    if urlsplit(https_origin("site_origin", text["site_origin"])).port is not None:
        raise SettingsError("site_origin must have no port")
    if not SERVICE.fullmatch(text["token_service"]):
        raise SettingsError("token_service must be a Keychain service name")
    return InboxSettings(**text)


def load(path: Path) -> InboxSettings:
    if not path.is_file():
        raise SettingsError(
            f"No settings file at {path}: copy deploy/inbox.example.toml to it and fill it in"
        )
    try:
        raw = tomllib.loads(path.read_text())
    except tomllib.TOMLDecodeError as error:
        raise SettingsError(f"{path} is not valid TOML: {error}") from error
    return parse(raw)


def prepare(source: Path, folder: Path, settings: InboxSettings) -> Path:
    """The Worker's files in a folder of their own, with the real names in its configuration.
    Returns the configuration's path."""
    for part in PARTS:
        shutil.copytree(source / part, folder / part)
    config = json.loads((source / CONFIG).read_text())
    config["name"] = settings.worker_name
    config["routes"] = [{"pattern": f"{settings.zone}/api/*", "zone_name": settings.zone}]
    config["vars"] = {"SITE_ORIGIN": settings.site_origin}
    [database] = config["d1_databases"]
    database["database_name"] = settings.database_name
    database["database_id"] = settings.database_id
    path = folder / CONFIG
    path.write_text(json.dumps(config, indent=2))
    return path


def run(deps: Deps, *, dry_run: bool, check_only: bool) -> None:
    out = deps.console
    settings = load(deps.inbox_settings_path)
    if check_only:
        check(deps.http, settings.site_origin, deps.sleep)
        _check_home(deps.http, settings.site_origin)
        out.print(f"{_answers(settings.site_origin)} The home page loads.")
        out.print(_counts(deps.http, settings.site_origin, deps.sleep))
        return
    token = None if dry_run else deps.secret(settings.token_service)
    with deps.workdir() as work:
        folder = work / "inbox"
        config = prepare(deps.repo / FOLDER, folder, settings)
        environment = wrangler.env(settings, token, work)
        tables = sorted(path.name for path in (folder / "migrations").iterdir())
        out.print(f"Worker: {settings.worker_name}, on {settings.zone}/api/*")
        out.print(f"Database: {settings.database_name}, tables from {', '.join(tables)}")
        at = ["--config", str(config)]

        def call(what: str, *argv: str) -> None:
            run_tool([deps.tools.wrangler, *argv, *at], cwd=folder, env=environment, what=what)

        if dry_run:
            call("wrangler deploy --dry-run", "deploy", "--dry-run")
            out.print("Dry run: it builds, and nothing was changed.")
            return
        call("wrangler d1 migrations apply", "d1", "migrations", "apply", "DB", "--remote")
        call("wrangler deploy", "deploy")
    out.print("Deployed.")
    try:
        check(deps.http, settings.site_origin, deps.sleep)
    except NoToken:
        out.print(NEXT)
        return
    out.print(_answers(settings.site_origin))
    out.print(_counts(deps.http, settings.site_origin, deps.sleep))


def _answers(site_origin: str) -> str:
    return f"The inbox answers at {site_origin}/api/ and takes {' and '.join(FORMS.values())}."


def _counts(http: Http, site_origin: str, sleep: Callable[[float], None]) -> str:
    """Whether the Worker counts how the site is used."""
    for left in reversed(range(TRIES)):
        try:
            # Without the token, only a Worker that knows the route asks for it.
            if _error(http.get(f"{site_origin}{COUNTS}")) == "not_authenticated":
                return "It counts how the site is used."
        except HttpError:
            pass
        if left:
            sleep(WAIT_S)
    return "It doesn't count how the site is used yet."


class NoInbox(CommandError):
    """The site's address doesn't answer as the inbox does."""


class NoToken(NoInbox):
    """The inbox is there, without its secret."""


def _error(answer: Response) -> str | None:
    """The `error` of one of the inbox's own answers."""
    if answer.content_type != "application/json":
        return None
    try:
        body = json.loads(answer.body)
    except ValueError:
        return None
    error = body.get("error") if isinstance(body, dict) else None
    return error if isinstance(error, str) else None


def check(http: Http, site_origin: str, sleep: Callable[[float], None]) -> None:
    """Stops unless the inbox answers at the site's address and takes what every form sends."""
    problem = _problem(http, site_origin)
    for _ in range(TRIES - 1):
        if problem is None:
            return
        sleep(WAIT_S)
        problem = _problem(http, site_origin)
    if problem is not None:
        raise problem


def _problem(http: Http, site_origin: str) -> NoInbox | None:
    """What is wrong with the inbox, if anything. Asking stores nothing there."""
    url = f"{site_origin}{ROUTE}"
    # An empty body: a Worker that knows the form finds no JSON in it.
    headers = {
        "Origin": site_origin,
        "Content-Type": "application/json",
        "Content-Length": "0",
    }
    try:
        # Asked for what waits without the token, it says so, as nothing else there would.
        answer = http.get(url)
        said = _error(answer)
        if said == "unavailable":
            return NoToken(NEXT)
        if answer.status != 401 or said != "not_authenticated":
            return NoInbox(f"What answers {url} ({answer.status}) isn't the inbox")
        for kind, sent in FORMS.items():
            answer = http.send("POST", f"{url}/{kind}", headers)
            said = _error(answer)
            if said == "not_found":
                return NoInbox(f"The inbox at {url} doesn't take {sent}: deploy the Worker first")
            if said == "origin_not_allowed":
                return NoInbox(
                    "The inbox refuses the site's origin: check site_origin, and deploy it"
                )
            if said != "invalid_json":
                return NoInbox(f"What answers {url}/{kind} ({answer.status}) isn't the inbox")
    except HttpError as error:
        return NoInbox(str(error))
    return None


def require(http: Http, site_origin: str, sleep: Callable[[float], None]) -> None:
    """`check`, for a publish or a merge deploy."""
    try:
        check(http, site_origin, sleep)
    except NoInbox as error:
        raise CommandError(
            f"The site's forms have nowhere to send to, so nothing is deployed. {error}. "
            "See deploy/README.md, The inbox."
        ) from error


def _check_home(http: Http, site_origin: str) -> None:
    """The site is still there beside the inbox."""
    home = http.get(f"{site_origin}/")
    if home.status != 200 or home.content_type != "text/html":
        raise CommandError(f"The site's home page answers {home.status}")
