# 037: Change the Karambit's Gold Gem seed

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** api (the pattern groups and their import)
**Branch:** 037-karambit-gold-gem

## Summary

Gold Gem's example seed for the Karambit becomes 939 instead of 896: the owner compared both in the 3D viewer and prefers 939. Imported seeds are frozen today, and combos copy them, so this adds a general rule: the import accepts a changed example seed and, in the same transaction, moves the combos that use it. Only the combos whose picture changes become due for a new screenshot.

## Goals and non-goals

**Goals**

- `groups.json` gives Gold Gem's Karambit seed 939. The other 19 knives and the source stay.
- The import accepts a changed example seed, moves every combo that links the group for that item type and still has the old seed, and prints what it changed and which combos it moved.
- An edit form opened before the import cannot put the old seed back without the owner seeing it.
- The moved combos, and no others, become due for a new screenshot.

**Non-goals**

- Changing a group's slug, name, kind or finish, or removing one seed of a group that stays. Those are still refused.
- Combos that have the old number but do not link the group, such as gloves with seed 896. The import never touches them.
- Editing descriptions. A combo whose text names the old seed is the owner's to change.
- Raising `RENDER_REVISION`, or any change to how screenshots are queued or drawn.
- A change in what the website, the dashboard or `deploy/` does. One comment in the dashboard is corrected (Design, Pages open during the import).
- Running the import on the owner's stack, retaking screenshots there, or publishing. All three come after the merge.
- Editing specs 032 and 035, which stay as they were written.

## Context

- `api/src/combo_api/patterns/groups.json`: 13 knife groups. `gold-gem` has a seed for all 20 knives, `"karambit": 896` among them, and one source.
- `api/src/combo_api/patterns/importer.py`: `frozen_changes` lists a changed name, kind, finish or seed and a removed seed, and the import refuses the file. It adds missing seeds, updates sources and positions, and deletes a group that no combo links (spec 035). `Counts` has inserted, updated, unchanged and removed.
- `api/src/combo_api/patterns/__main__.py`: `import` and `import --check` print `summary(counts, check)`, one line. `--check` writes nothing.
- `compose.services.yaml`: the one-shot `patterns` service runs the import before the API starts, and a refused import keeps the API down. Its comment says the import refuses a file that changes a group already imported.
- `api/src/combo_api/combos/models.py`: each side of a combo has `<side>_seeds` (sorted, no duplicates) and `<side>_pattern_group_id`. `version`, `updated_at` and `updated_by` describe the last change. `updated_by` is a required reference to an admin.
- `api/src/combo_api/combos/rules.py`: an item may link a group only if it is of the group's kind and finish and the group has a seed for its type. Its seeds need not include the example, so a linked combo may hold seeds the owner chose.
- `api/src/combo_api/combos/admin_routes.py`: an update locks the combo and answers 409 `version_conflict` when the version sent is not the stored one. `queries.lock` locks several combos in `id` order.
- `admin/src/pages/EditComboPage.tsx`: on that conflict the page shows the stored values beside the form's, the pattern seeds included, and asks for "Use theirs" or "Keep mine" before Save works again.
- `admin/src/combos/queries.ts`: `GET /admin/pattern-groups` is loaded once per page load and never refetched, and the comment there gives the reason: "Groups never change once imported (spec 020)". That stops being true. An add or batch form can also hold a picked group's seeds as a draft. So a dashboard page that was open during an import still offers the old seed for **new** combos until it is reloaded.
- `api/src/combo_api/screenshots/inputs.py`: a combo is due when its render inputs differ from those its screenshot was drawn from. They include each item's **lowest** seed, so a changed seed that is not the lowest changes no picture. Failed attempts count only for the same inputs. `upload.py` answers 409 `inputs_changed` to a worker whose combo changed while it was drawing.
- Tests: `api/tests/patterns/test_import.py` (`test_imported_groups_are_frozen` expects a changed seed to be refused; `GOLD_GEM` has 896), `api/tests/patterns/test_data.py` (the committed file), `api/tests/combos/test_pattern_groups.py` (its Gold Gem has 896), `api/tests/screenshots/test_queue.py` (what makes a combo due). No test or fake in `admin/` or `website/` has the seed.
- `website/src/data/pattern-guides.json` is written from the groups' sources only, so it does not change.
- `api/README.md`, "Imported groups are frozen", and its last line: changing a seed or a name needs its own spec.
- `docs/specs/020-pattern-groups.md`, Deviations, records 896 as the owner's choice.

## Requirements

- R1. `groups.json` differs from main's only in Gold Gem's `karambit`, 939 instead of 896.
- R2. The import accepts a file that changes an imported group's example seed for an item type. The database then holds the new seed, and the group counts as updated.
- R3. In the same transaction, a combo in any status moves when one of its items links that group, is of that item type, and has the old seed among its seeds. On that item the old seed is replaced by the new one; its other seeds stay, sorted and without duplicates. Its group link, float range, the other item, rating, description, agent, status and publish date do not change.
- R4. A linked combo whose seeds no longer include the old one is left exactly as it is. So is every combo that does not link the group, whatever its seeds.
- R5. A moved combo's `version` goes up by one and its `updated_at` is the import's time. Its `updated_by` stays. A combo moved on both its items goes up by one, not two.
- R6. Saving an edit form opened before the import answers 409 `version_conflict` and changes nothing.
- R7. `import` prints, under its summary line, one line per changed seed with the group, the item type, both seeds and the public ids of the combos moved. `import --check` prints the same and writes nothing.
- R8. A changed name, kind or finish, or a removed seed, is still refused. A refused file writes nothing: no seed changes and no combo moves, even when the same file also changes a seed.
- R9. Running the import again changes nothing and moves nothing.
- R10. After the import, the combos due for a screenshot are those that were due before and the moved combos whose lowest seed changed. No other finished combo becomes due.
- R11. `api/README.md` describes the rule, and spec 020 notes that this spec changed the seed.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| How the seed changes (owner's preference) | A general rule in the import (R2, R3). A later seed change is a pull request that edits one number | A one-off migration for 896: migrations run before the groups file is imported, so it would hold the same numbers twice, and the import would still refuse the new file without a new rule. A command the owner runs by hand: a stack that skipped it would not start. No reason was found to prefer a one-off |
| Which combos move (owner's choice) | Those that link the group on an item of that type and still have the old seed (R3). The link and the old seed together say the number came from the group | Every combo with the number: 896 is also an ordinary glove pattern. Every linked combo: it would overwrite seeds the owner chose |
| `version` | Up by one per moved combo. The content changed, and the version is what an open edit form is checked against, so its Save gets the conflict and the page shows 939 beside 896 (R6) | Leaving it: an open form would save 896 back with no warning |
| `updated_at` | The import's time, the same for all. The dashboard's "last change" order then lists the moved combos first, and they queue for a screenshot from that moment | Leaving it: the conflict would show an old time for a new change |
| `updated_by` | Unchanged. It must name an admin, and the import is not one. The import's output records the move | A nullable column or an "import" account: a migration, an API type and a dashboard change, or an account that exists only to be named. The back office has one admin |
| Locking | The combos to move are read `FOR UPDATE` in `id` order, as `queries.lock` does, with fresh values. An edit being saved at that moment finishes first and is judged by what it saved | No lock: an edit committed between the read and the write would be overwritten |
| Claimed or failed screenshots | Nothing to do. A worker drawing a moved combo is refused with `inputs_changed` and the combo is due again; failures of the old picture do not count for the new one (Context) | Closing claims or resetting attempts in the import: the queue already does it |
| Pages open during the import | An edit form is safe (R6). An add or batch page keeps offering the old seed for new combos until it is reloaded, so `api/README.md` says to reload open dashboard pages after an import that changes a seed, and the comment in `admin/src/combos/queries.ts` says the same (Q1) | Refetching the groups in the dashboard: more requests for an import that is run by hand, rarely, by the same person, and a batch that already picked the group would still hold the old seed. Refusing a new combo with the old seed: a combo may link a group with any seed (spec 020) |
| Guard against a mistyped seed | Review of the pull request, `import --check`, and the printed changes. `test_the_owners_own_picks` pins Gold Gem's Karambit at 939 | A flag to allow a change: the Compose service runs the plain import, so every stack would need the flag. Pinning every seed in a test: a second copy of the file |
| Going back | Importing a file with the old seed moves the combos back by the same rule, except that it also moves any the owner set to the new seed meanwhile. An image from before this spec refuses the older file over the newer database, so going back needs this import | Recording which combos were moved: a table for a step that may never happen |
| Output | One indented line per changed seed, under the unchanged summary line, in file order and then by type. Ids are sorted (API / data model) | Adding to the summary line: it would grow with every id |
| Code shape | `frozen_changes` no longer reports a changed seed. `Counts` gains the list of seed changes, each with the group, type, old seed, new seed and moved ids. With `check`, the same query finds the combos and nothing is written | A second pass over the database after the import: the old seeds would be gone |
| Tests of the rule | Made-up seeds where the rule is general. Main's real 896 stays in two tests: the one that checks this upgrade on the committed file, and the screenshot test | 896 in every test: it would read as the current seed |
| The credit and its `checked` date | Unchanged: the guide is still the source of the group | Removing or redating it: the guide was not read again |
| Where the stack check runs | A separate Compose project in its own worktree, with its own ports, image tag and `api/.env` from `api/.env.example` | The owner's stack: theirs, and it runs the import after the merge |

## API / data model

No migration, route or schema change. `api/openapi.json` is unchanged.

Import output with a changed seed:

```text
Pattern groups: 0 inserted, 1 updated, 12 unchanged, 0 removed
  gold-gem: karambit's seed changed from 896 to 939, 2 combos moved: 3f9k2m7q1x4c, 8h2n5r6t0w1z
```

With one combo the line says `1 combo moved: <id>`, and with none `no combos moved`. `--check` ends the first line with ` (check only: nothing written)`, as today, and the lines under it are the same.

## Security

- S1. No new route, dependency or permission. The import stays a command run on the stack.
- S2. The import changes only the seeds, `version` and `updated_at` of the combos R3 names. It never creates, deletes, publishes or unpublishes one.
- S3. The output names combos by public id only, never by internal id or admin.
- S4. The stack check uses no `.env` value other than the copied example, reads no credential of the owner's, and uploads and deploys nothing.

## Acceptance criteria

1. Test (`test_data.py`): Gold Gem's Karambit seed is 939. `git diff main -- api/src/combo_api/patterns/groups.json` shows that one line changed.
2. Test (`test_data.py`): the committed file with Karambit 896, imported first, then the committed file gives 0 inserted, 1 updated, 12 unchanged, 0 removed, and one seed change with no combos. The database holds the committed seeds. A second run gives 0 updated and no seed change.
3. Test (`test_import.py`): after an import that changes a knife's seed, a draft, a published and an unpublished combo that link the group on that knife with the old seed have the new one. Their `version` is one higher, `updated_at` is later, and every other column is unchanged. The same test passes for a glove group, with a glove's seed.
4. Test (`test_import.py`): of a moved item's seeds, the others stay: `[5, old, 700]` becomes 5, 700 and the new seed in ascending order, and `[old, new]` becomes `[new]`.
5. Test (`test_import.py`): these combos keep every column: linked without the old seed; the old seed without a link; the old seed linked to another group; the old seed linked to the same group on another knife type; the old seed on the gloves only.
6. Test (`test_import.py`): a combo whose gloves and knife both move has `version` one higher.
7. Test: an edit sent with the version read before the import gets 409 `version_conflict`, and the combo keeps the new seed. `admin/src/pages/EditComboPage.test.tsx` already checks that the page then shows both sets of values and waits for a choice.
8. Test (`test_import.py`): `check=True` returns the same counts, seed changes and ids as the import that follows, and changes no group, seed or combo.
9. Test (`test_import.py`): a changed name, kind or finish and a removed seed are still refused. A file that changes one seed and also a name is refused naming only the name, with no seed or combo changed.
10. Test: `summary()` prints the lines in API / data model for several combos, one and none, with and without `--check`.
11. Test (`tests/screenshots/`): with finished combos that link Gold Gem at 896, link it with a lower seed beside 896, hold 896 without the link, hold 896 on the gloves, and link it on another knife, the import to 939 makes only the first due. A claim gives that combo with knife seed 939, and after its upload nothing is due.
12. Test (`tests/screenshots/`): a worker holding a claim on a combo when the import moves it gets 409 `inputs_changed` on upload, and its next claim has the new seed.
13. Test: an import waits for an edit that holds the combo's row, then moves or leaves the combo by the seeds that edit saved.
14. `grep -rnwI 896 api admin/src website/src --exclude-dir=.venv --include='*.py' --include='*.json' --include='*.ts' --include='*.tsx'` lists only `api/tests/patterns/test_data.py` and `api/tests/screenshots/test_queue.py`.
15. `api/README.md` describes the seed rule, its output, what stays refused, that only combos whose picture changes are retaken, and reloading open dashboard pages. It says a changed name still needs its own spec. The comments in `compose.services.yaml` and `admin/src/combos/queries.ts` and the docstring of `importer.py` match. Spec 020 has the note and no other change.
16. Manual, on a separate stack: import main's groups; create combos that link Gold Gem at 896 and combos that hold 896 without the link; give each a screenshot through the worker API; import the branch's groups. `--check` and then the import name exactly the linked combos, only those are in state `waiting`, and the API starts on the branch's image.
17. In `api/`: `ruff format --check .`, `ruff check .`, `mypy`, `pytest`, `python -m combo_api.openapi --check`, `python -m combo_api.catalog export-website --check` and `python -m combo_api.patterns export-website --check` exit 0. `git diff main` shows nothing in `website/` or `deploy/` and only that comment in `admin/`, and `RENDER_REVISION` is unchanged.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1, 2 | `api/tests/patterns/test_data.py`, and the diff |
| 3–6, 8, 9 | `api/tests/patterns/test_import.py` |
| 7 | An API test beside the import tests, and the existing dashboard test |
| 10 | `summary()` in `api/tests/patterns/test_import.py` |
| 11, 12 | `api/tests/screenshots/test_queue.py` |
| 13 | A test with two database connections, as in `api/tests/combos/test_races.py` |
| 14, 15 | The grep, and reading the files |
| 16 | Manual, on the separate stack, recorded in Implementation notes |
| 17 | The commands below |

From `api/`, with the separate stack's `db` and `storage` running:

```bash
uv run ruff format --check .
uv run ruff check .
uv run mypy
uv run pytest
uv run python -m combo_api.openapi --check
uv run python -m combo_api.catalog export-website --check
uv run python -m combo_api.patterns export-website --check
```

`admin/` changes by one comment and `website/` not at all, so their lint, tests and builds run in CI with the pull request.

## Open questions

None. On 12 December the owner approved the draft with the recommended answer to Q1: a dashboard page left open during the import is reloaded by hand, so the dashboard's comment is corrected and its behaviour does not change. It is in Design.

## Implementation notes

| Criterion | Covered by |
| --- | --- |
| 1 | `api/tests/patterns/test_data.py:113` `test_the_owners_own_picks`; the diff of `groups.json` is that one line |
| 2 | `test_data.py:247` `test_gold_gem_karambit_changes_on_mains_groups` |
| 3 | `api/tests/patterns/test_import.py:211` `test_a_changed_seed_moves_the_combos_that_use_it` (knife and glove cases) |
| 4 | `test_import.py:264` `test_the_other_seeds_of_a_moved_combo_stay` |
| 5 | `test_import.py:276` `test_other_combos_are_left_as_they_are` |
| 6 | `test_import.py:306` `test_a_combo_moved_on_both_items_is_one_change` |
| 7 | `test_import.py:333` `test_an_edit_from_before_the_import_is_refused`; `admin/src/pages/EditComboPage.test.tsx:55`, unchanged |
| 8 | `test_import.py:360` `test_check_names_the_moves_and_writes_nothing` |
| 9 | `test_import.py:77` `test_imported_groups_are_frozen` (name, kind, finish, removed seed), `:378` `test_a_refused_file_moves_nothing` |
| 10 | `test_import.py:438` `test_the_summary_names_removals_and_moves` |
| 11 | `api/tests/screenshots/test_queue.py:611` `test_a_changed_example_seed_makes_only_the_moved_combos_due` |
| 12 | `test_queue.py:656` `test_a_worker_drawing_a_moved_combo_starts_again` |
| 13 | `api/tests/combos/test_races.py:274` `test_a_seed_change_waits_for_an_edit_being_saved` |
| 14 | The grep lists only `test_data.py` and `test_queue.py` |
| 15 | `api/README.md`, "Imported groups are frozen" and "Changing an example seed"; the three comments; the note in spec 020, Deviations |
| 16 | Manual, 2026-12-12, below |
| 17 | The commands below |

**Notes.**

- **A fault the stack check found.** The first run of criterion 16 failed: started on the branch's image, the import stopped with `NoReferencedTableError` and the API did not start. Saving a combo needs the `admins` table, which combos refer to, and `python -m combo_api.patterns` did not load it. The test suite loads the whole app, so it passed, and `--check` saves nothing, so it passed too. `importer.py` now imports that model, and `test_import.py:442` `test_the_command_alone_knows_every_table_it_writes` checks the command in its own process. No requirement or design changed.
- **No lock with `--check`.** The check reads the combos without `FOR UPDATE`, since it saves nothing.

**Stack check (criterion 16), 2026-12-12.** A separate Compose project with its own ports, images and `api/.env` from `api/.env.example`, started from main's code: 13 groups imported. Through the API, a test admin made 11 combos and a test worker gave each a screenshot, so all 11 were `done`. Then, with this branch's image:

- `import --check` printed `0 inserted, 1 updated, 12 unchanged, 0 removed (check only: nothing written)` and `gold-gem: karambit's seed changed from 896 to 939, 5 combos moved`, with their ids. No combo changed.
- `docker compose up -d --wait` printed the same five ids from `patterns`, and the API came up healthy.

| Combo | Knife seeds | Version | Screenshot |
| --- | --- | --- | --- |
| Linked, published (two) | 896 → 939 | 1 → 2 | due, retaken with 939 |
| Linked, draft | 896 → 939 | 1 → 2 | due, retaken with 939 |
| Linked, unpublished, with 900 too | 896, 900 → 900, 939 | 1 → 2 | due, retaken with 900, its lowest |
| Linked, with 5 too | 5, 896 → 5, 939 | 1 → 2 | still done: drawn with 5 |
| Linked, the owner's own seed 731 | unchanged | 1 | still done |
| 896 without the link | unchanged | 1 | still done |
| 896 on both items without the link | unchanged | 1 | still done |
| 896 on the gloves, another knife | unchanged | 1 | still done |
| Gold Gem on the M9 Bayonet | unchanged | 1 | still done |
| Blue Gem | unchanged | 1 | still done |

- An edit of the draft sent with the version read before the import got 409 `version_conflict`.
- After the four retakes every combo was `done`. `GET /admin/pattern-groups` gave 939 for the Karambit, and a second import printed `13 unchanged`.

**Commands (criterion 17), 2026-12-12.** In `api/`: `ruff format --check .` (145 files already formatted), `ruff check .` (all checks passed), `mypy` (no issues in 135 source files), `pytest` (607 passed), `openapi --check`, `catalog export-website --check` and `patterns export-website --check` exit 0. Nothing changed in `website/` or `deploy/`, only the comment in `admin/`, and `RENDER_REVISION` is unchanged. They ran in an existing virtual environment that matches the lockfile, not a fresh `uv sync`.

**After the merge.** Rebuilding the owner's stack runs the import there, which moves the linked combos. Reload open dashboard pages afterwards, and publish once the moved combos have their new screenshots.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
