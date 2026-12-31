"""A macOS notification, for the backup job that runs with nobody watching."""

from combo_publish.app import Deps
from combo_publish.proc import ToolError
from combo_publish.proc import run as run_tool

# The text and title are arguments, never part of the script.
SCRIPT = (
    "on run argv",
    "display notification (item 1 of argv) with title (item 2 of argv)",
    "end run",
)
LONGEST = 200


def notify(deps: Deps, title: str, text: str) -> None:
    """Shows it, with every credential taken out. One that can't be shown is only logged: it
    never changes what the job does."""
    lines = [part for line in SCRIPT for part in ("-e", line)]
    shown = deps.console.redact(text)[:LONGEST]
    try:
        run_tool([deps.tools.osascript, *lines, shown, title], what="osascript")
    except ToolError as error:
        deps.console.error(f"Warning: the notification was not shown: {error}")
