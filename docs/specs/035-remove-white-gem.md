# 035: Remove the White Gem pattern group

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** repo (the API's pattern groups and import, with the website's generated credits)
**Branch:** 035-remove-white-gem

## Summary

White Gem (`white-gem`, on Urban Masked) gives example seeds for six knives, but in game only the Stiletto at seed 402 really looks white. For the other five the name is sellers' hype, and the site should not back it. This removes the group from the groups file, the database, the dashboard and the website's Credits. Imported groups are frozen today, so the import refuses a file that leaves one out. This spec adds a general rule: the import may drop a group that no combo uses, and still refuses, naming the combos, while any combo uses it.

## Goals and non-goals

**Goals**

- `groups.json` has no White Gem, and its only guide leaves the Credits page.
- The import removes a group that the file leaves out and no combo links, with its seeds. It refuses, naming each combo, a removal while any combo of any status links the group on either side.
- After the import, neither the dashboard's "Add special pattern" nor any website page (combo pages, playground, Credits) shows White Gem.

**Non-goals**

- Renaming a group, or changing or removing one seed of a group that stays. Those stay frozen (spec 020).
- Any change to combos. The owner already deleted the six combos that linked White Gem. A white Stiletto combo gets seed 402 entered by hand, with "White Gem" in its description; that is content, not code.
- Running the import on the owner's stack, or publishing. Both are the owner's, after the merge.
- Editing older specs. 020 and 032 mention White Gem and stay as they were written.

## Context

- `api/src/combo_api/patterns/groups.json`: 14 knife groups. `white-gem` ("White Gem", finish `urban-masked`) is the last, with seeds for classic, flip, karambit, m9-bayonet, skeleton and stiletto, and one source, a community guide to Urban Masked. No other group cites that guide.
- `api/src/combo_api/patterns/importer.py`: `import_groups` checks the file against the catalog and the imported groups, then inserts groups, adds seeds for uncovered types, and updates sources and positions. `frozen_changes` returns `"<slug>: removed from the file"` for any imported group the file leaves out, so today the import refuses the file. `Counts` has inserted, updated and unchanged.
- `api/src/combo_api/patterns/__main__.py`: `import [--check]` prints the counts; `--check` rolls back. `export-website [--check]` writes or checks `website/src/data/pattern-guides.json`.
- `api/src/combo_api/patterns/models.py` and migration `0008`: `pattern_group_seeds.group_id` cascades on delete. `combos.knife_pattern_group_id` and `combos.glove_pattern_group_id` reference `pattern_groups.id` with `ON DELETE RESTRICT`. Combo statuses are draft, published and unpublished, and all are rows in `combos`. Nothing else references `pattern_groups`.
- `compose.services.yaml`: the one-shot `patterns` service runs the import after `catalog`, and the API starts only when it succeeds. Rebuilding a stack after the merge runs the new import there. A refused import keeps that stack's API down.
- `.github/workflows/api.yml`: CI runs `export-website --check`, then on a fresh Compose stack the import and `import --check`. A fresh database has nothing to remove.
- `api/README.md`, Pattern groups, "Imported groups are frozen": says the import refuses a file that leaves a group out.
- `api/tests/patterns/test_data.py`: `EXPECTED` pins the 14 groups in order, including `white-gem`. `test_blaze_pattern_imports_over_the_first_13` imports the file without Blaze Pattern, then the whole file, and expects `(1, 10, 3)`; one of the ten moved groups is White Gem. The module docstring says "the owner's 14 groups". No other test or fake in `api/`, `admin/` or `website/` names White Gem or `white-gem`. `website/src/test/window.ts` uses the Urban Masked finish for a plain M9 Bayonet, with no group, and stays.
- `api/tests/patterns/test_import.py`: `test_imported_groups_are_frozen` expects `"removed"` when the file leaves out an imported group that no combo uses. That case becomes allowed.
- `website/src/data/pattern-guides.json`: 20 guides, the last being that Urban Masked guide, used for White Gem only. `website/src/legal/credits.ts` lists them. The Credits page has no version history in `updated.json`, so no date or hash changes.
- The dashboard's "Add special pattern" (`admin/src/combos/patterns.ts`) lists what `GET /admin/pattern-groups` returns from the database. The website shows a group only through a combo's `pattern_group`. The playground has no named patterns (spec 032, Deviations, 7). Neither needs a code change.
- `deploy/`: `combo_publish publish --dry-run` exports the published combos from the local API and builds `origin/main`'s website. It needs a settings file (`--settings`, default the gitignored `deploy/publish.toml`). With an image token service that has no Keychain item, it says the bucket was not checked and reads no credential. A dry run never deploys or uploads.

## Requirements

- R1. `groups.json` has 13 groups: main's 14 without `white-gem`, in the same order and with every other slug, name, kind, finish, seed and source unchanged.
- R2. The import allows a file that leaves out an imported group when no combo, in any status, links it as its knife's or its gloves' group. That group and its seeds are deleted in the same transaction as the rest of the import, all or nothing.
- R3. The import refuses a file that leaves out a group any combo links. The refusal names the group and every such combo by public id and status, for example `white-gem: removed from the file, but 2 combos use it: 3f9k2m7q1x4c (published), 8h2n5r6t0w1z (draft)`. Nothing is written, and every other problem is listed with it, as today.
- R4. `import` and `import --check` print a removed count and the removed slugs, e.g. `Pattern groups: 0 inserted, 0 updated, 13 unchanged, 1 removed (white-gem)`. `--check` writes nothing.
- R5. Every other frozen rule stays: a changed name, kind, finish or seed, or a removed seed, is still refused.
- R6. Importing this branch's file into a database that holds main's 14 groups and no combo linking White Gem removes White Gem and its six seeds and leaves the other 13 groups and their seeds as they were. A second run changes nothing.
- R7. `pattern-guides.json`, regenerated by `export-website`, has 19 guides and no Urban Masked guide. The Credits page lists 19 guides and no White Gem.
- R8. No test or fake in `api/`, `admin/` or `website/` names White Gem or `white-gem`, except the one test that checks R6 on main's own entry (Design).
- R9. `api/README.md`, where it explains frozen groups, describes the removal rule.
- R10. After the import, `GET /admin/pattern-groups` has no `white-gem`, so the dashboard's "Add special pattern" never offers it.
- R11. `combo_publish publish --dry-run` against a stack with this import completes, and no data file it writes, nor the branch's built website, contains "White Gem" or `white-gem`.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| How a group is removed (owner's preference) | A general rule in the import: a group the file leaves out is deleted when no combo links it, and refused while any does (R2, R3). Removing it is then a pull request that deletes the entry, like adding one | A one-off migration deleting `white-gem`: data in a schema migration runs on every database, including fresh CI ones that never had the group. On a database where a combo still links it, the migration fails on the foreign key with a raw error instead of naming the combos. And the import would still need a rule, or `groups.json` would keep an entry nobody wants. A one-off flag such as `--remove white-gem`: a manual step each stack has to remember. The Compose `patterns` service runs only the plain import, so a stack would refuse to start until someone runs the flag |
| What "used" means | Any `combos` row, in any status, whose `knife_pattern_group_id` or `glove_pattern_group_id` is the group | Only published combos: a draft or unpublished combo linking a deleted group would break on the foreign key, and its seeds would lose their name |
| A combo that links the group (owner's choice, Q2) | The import refuses until the owner deletes or changes that combo, and never edits combos itself (R3) | Unlinking such combos and keeping their seeds: it would change published combos without a new screenshot or review |
| Naming the combos | Public id and status, sorted by public id, all of them | Combo names: longer, and the public id is what the dashboard's URLs use. A count only: the owner would have to find them |
| Deleting the seeds | Delete the `pattern_groups` row. `pattern_group_seeds` cascades (migration `0008`) | Deleting seeds first by hand: the cascade already does it, in the same statement |
| A combo linked during the import | The import checks usage and deletes in its one transaction. `ON DELETE RESTRICT` on `combos` stays the backstop: if a combo links the group between the check and the delete, the delete fails, the import rolls back, and a rerun names the combo | Locking the group rows first: one admin, a one-shot import, and the foreign key already prevents a dangling link |
| Guarding against an entry deleted by mistake (owner's choice, Q1) | No opt-in. `test_data.py`'s `EXPECTED` pins every slug in order, so a pull request that drops an entry fails CI unless it also changes the test. The import prints the removed slugs (R4) | An opt-in list of removed slugs in the file, or a flag: extra machinery for a step that review and the test already catch |
| Reusing a removed slug later | Allowed, as a new group: nothing references the old one | Keeping a list of retired slugs: no combo can hold the old meaning, so there is nothing to protect |
| Scope of the rule | Whole groups only. Removing one seed, or renaming, stays frozen (R5) | Also allowing an unused seed to be removed: no need today, and a seed is copied into combos, not linked, so "unused" can't be checked the same way |
| Order of checks | Removal checks join the frozen checks in `frozen_changes`, so one refusal lists every problem | A separate pass: two runs to see all problems |
| Counts | `Counts.removed` and the removed slugs, printed after unchanged (R4) | Folding removals into updated: the output would hide a deletion |
| Positions | Unchanged: White Gem is last, so the other 13 keep their places. In general, groups after a removed one move up and the import updates their positions, as it already does for any reorder | Renumbering only on request: positions already follow the file |
| The test that names White Gem | One test in `test_data.py` builds main's file (the committed 13 plus main's White Gem entry, written in the test) and imports the committed file over it: 1 removed, 13 unchanged, seeds of the 13 as before (R6). It is the only place the slug stays, because it checks exactly this upgrade | No such test, and the stack check only: CI would not repeat it |
| `test_blaze_pattern_imports_over_the_first_13` | Kept for spec 027 with the file it now has: 12 groups before Blaze, then the 13, expecting `(1, 9, 3)`, and renamed to say "the other 12" | Deleting it: it still checks that an added group moves the ones after it |
| `test_imported_groups_are_frozen` | Its "removed" case becomes a refusal only when a combo links the group, with a knife case and a glove case. A new test removes an unused group | Keeping the old case: it would test the rule this spec replaces |
| Glove groups | Covered by the same rule, tested with a combo linking a glove group made in the test, as the file has none | Testing knives only: the owner asked for both sides |
| Where the stack check runs | A separate Compose project, `combo-skin-035`, with its own ports, image tag and `api/.env` from `api/.env.example`, in its own worktree. It imports main's file, then the branch's | The owner's stack: theirs, and it runs the import after the merge |
| Publish dry run | Against the separate stack, with a settings file outside the repository that points at its API and image ports, its own state folder, and Keychain service names with no item, so nothing is read from the Keychain and no Cloudflare call is made. It builds `origin/main`'s website, so the branch's own built website is checked with `npm run build` and a search of `dist/` | The owner's `deploy/publish.toml` and state folder: theirs, and the state folder holds the publish lock |
| `compose.services.yaml` comment on `patterns` | Reworded: it refuses a file that changes a group already imported or removes one a combo uses | Leaving it: it would be half true |

## API / data model

No migration, route or schema change. `api/openapi.json` is unchanged.

`groups.json` loses one entry (the last). `pattern-guides.json` loses one guide (the last).

Import output:

```text
Pattern groups: 0 inserted, 0 updated, 13 unchanged, 1 removed (white-gem)
```

With nothing removed, the line ends `, 0 removed`. A refusal adds one line per used group:

```text
The groups file was refused; nothing was written:
  white-gem: removed from the file, but 1 combo uses it: 3f9k2m7q1x4c (draft)
```

## Security

- S1. No new route, dependency or permission. The import stays a command run on the stack, with no HTTP surface.
- S2. The import deletes only `pattern_groups` rows that the file leaves out and no combo links, and their seeds. It never deletes or changes a combo.
- S3. Public routes keep showing only a group's slug and name.
- S4. The stack check and the dry run read no `.env` value other than the copied example, no publish settings or state of the owner's, and no Keychain item, and they upload and deploy nothing.

## Acceptance criteria

1. Test (`test_data.py`): the file's groups, in order, are main's 14 without `white-gem`, and the committed file is valid against the committed catalog.
2. Test (`test_data.py`): main's file, rebuilt in the test, imported first, then the committed file gives 0 inserted, 0 updated, 13 unchanged, 1 removed (`white-gem`). Afterwards the database holds the 13 groups with their seeds as before and no `white-gem` group or seed. A second run gives 0 inserted, 0 updated, 0 removed.
3. Test (`test_import.py`): importing a file without a group that was imported and that no combo links removes it and its seeds, counts 1 removed, and leaves the other groups untouched. With `check=True`, it counts 1 removed and writes nothing.
4. Test (`test_import.py`): with a combo linking the left-out group as its knife's group, and in a second case as its gloves' group, the import raises `PatternError` naming the group, the combo's public id and its status. The group, its seeds and the combo are unchanged.
5. Test (`test_import.py`): a refused removal is listed together with another frozen change in the same file, and nothing is written.
6. Test: the cases of `test_imported_groups_are_frozen` other than "removed" still refuse (R5).
7. Test (`tests/patterns/`): `python -m combo_api.patterns import` and `import --check` print the removed count and slugs as in API / data model.
8. `uv run python -m combo_api.patterns export-website --check` exits 0, and `pattern-guides.json` has 19 guides, none about Urban Masked and none naming White Gem. `website/src/pages/legal/LegalPages.test.tsx` still passes: it checks that the Credits page lists every guide in the file, so with criterion 9 the page has no White Gem.
9. `grep -rIil 'white.gem' api admin website --exclude-dir=node_modules --exclude-dir=.venv --exclude-dir=dist` lists only `api/tests/patterns/test_data.py`.
10. `api/README.md`'s "Imported groups are frozen" describes removing an unused group, the refusal naming combos, and the printed removals.
11. Manual, on the `combo-skin-035` stack: with main's `groups.json` imported, a combo created through the dashboard API with `pattern_group: "white-gem"` makes the branch's `import --check` refuse it, naming that combo. After the combo is deleted, `import --check` prints 1 removed and `import` removes it. `GET /admin/pattern-groups` then has 13 groups and no `white-gem`, and the stack's API starts after `docker compose up` with the branch's image.
12. Manual, on the same stack with at least one published combo: `combo_publish --settings <settings outside the repo> publish --dry-run` exits 0, and a search of the data it exported finds no "White Gem" or `white-gem`. On the branch, `npm run build` in `website/` exits 0 and a search of `website/dist` finds neither.
13. In `api/`: `ruff format --check .`, `ruff check .`, `mypy`, `pytest`, `python -m combo_api.openapi --check`, `python -m combo_api.catalog export-website --check` and `python -m combo_api.patterns export-website --check` exit 0. In `admin/` and `website/`: `npm run lint`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1, 2 | `api/tests/patterns/test_data.py` |
| 3–6 | `api/tests/patterns/test_import.py` |
| 7 | A test of `combo_api.patterns.__main__` in `api/tests/patterns/` |
| 8 | The command, and `website/src/pages/legal/LegalPages.test.tsx` |
| 9 | The grep |
| 10 | Reading `api/README.md` |
| 11, 12 | Manual, on the separate stack, recorded in Implementation notes |
| 13 | The commands below |

From `api/`, with the `combo-skin-035` stack's `db` and `storage` running:

```bash
uv run ruff format --check .
uv run ruff check .
uv run mypy
uv run pytest
uv run python -m combo_api.openapi --check
uv run python -m combo_api.catalog export-website --check
uv run python -m combo_api.patterns export-website --check
```

From `admin/` and from `website/`:

```bash
npm run lint
npm test
npm run build
```

## Open questions

None. On 10 December the owner approved the draft with the recommended answers: Q1, no opt-in for removals; Q2, a combo that links a group blocks its removal. Both are in Design.

## Implementation notes

| Criterion | Covered by |
| --- | --- |
| 1 | `api/tests/patterns/test_data.py:43` `test_the_file_holds_the_owners_groups` (`EXPECTED` without `white-gem`), `:49` `test_the_file_is_valid_against_the_catalog` |
| 2 | `test_data.py:230` `test_white_gem_leaves_mains_groups` |
| 3 | `api/tests/patterns/test_import.py:123` `test_an_unused_group_left_out_is_removed`, `:137` `test_check_counts_a_removal_and_writes_nothing` |
| 4 | `test_import.py:161` `test_a_used_group_left_out_is_refused` (knife and glove cases) |
| 5 | `test_import.py:184` `test_a_refused_removal_is_listed_with_other_changes` |
| 6 | `test_import.py:91` `test_imported_groups_are_frozen` (name, kind, finish, changed seed, removed seed) |
| 7 | `test_import.py:230` `test_the_summary_names_removals`, on `summary()` in `combo_api/patterns/__main__.py`, which `import` prints |
| 8 | `export-website --check` exits 0; `pattern-guides.json` has 19 guides; `website/src/pages/legal/LegalPages.test.tsx:83` checks the Credits page lists exactly the file's guides |
| 9 | The grep lists only `api/tests/patterns/test_data.py` |
| 10 | `api/README.md`, Pattern groups: "Imported groups are frozen" and "Removing a group" |
| 11 | Manual, 2026-12-10, below |
| 12 | Manual, 2026-12-10, below |
| 13 | The commands below |

**Notes.**

- `test_white_gem_leaves_mains_groups` rebuilds main's White Gem entry with its seeds but no sources. Sources play no part in removing a group, and leaving them out keeps the guide's author and link out of new code.
- Criterion 7 is checked on `summary()`, the line `import` prints, rather than by running the command, which uses the stack's own database instead of the test database.
- `test_blaze_pattern_imports_over_the_first_13` is now `test_blaze_pattern_imports_over_the_other_12` and expects `(1, 9, 3)` (Design).
- `compose.services.yaml`'s comment on `patterns` says the import also refuses leaving out a group a combo uses.

**Stack check (criterion 11), 2026-12-10.** A separate Compose project with its own ports, image and `api/.env` from `api/.env.example`, started from main's code: the import inserted main's 14 groups (164 seeds). Through the dashboard API, a test admin created and published a Stiletto Urban Masked combo with seed 402 linking `white-gem`, and a Karambit Case Hardened combo linking `blue-gem`. With this branch's image:

- `import --check`: refused, `white-gem: removed from the file, but 1 combo uses it: <its id> (published)`, exit 1.
- After unpublishing and deleting that combo: `import --check` printed `0 inserted, 0 updated, 13 unchanged, 1 removed (white-gem) (check only: nothing written)`; `import` printed the same without the suffix; a second run printed `0 removed`. The database then held 13 groups, no `white-gem`, and 158 seeds.
- `docker compose up -d --wait` on the branch's image: `patterns` printed `13 unchanged, 0 removed`, the API came up healthy, and `GET /admin/pattern-groups` returned 13 groups without `white-gem`.

**Publish dry run (criterion 12), 2026-12-10.** `combo_publish --settings <a file outside the repository> publish --dry-run`, pointed at the separate stack's API and image bucket, with its own state folder and Keychain service names that have no item: exit 0, `Combos: 1 published`, 671 data files, `bucket not checked (no image token yet)`, `Dry run: nothing was uploaded or deployed.` The public routes it exports from (`/combo-counts` and the combos of each finish with combos, and of Stiletto Urban Masked) contain no "White Gem" or `white-gem`; the Blue Gem combo still shows `{"slug": "blue-gem", "name": "Blue Gem"}`. The branch's `website/dist` and `admin/dist` contain neither.

**Commands (criterion 13), 2026-12-10.**

- `api/`: `ruff format --check .` (145 files already formatted), `ruff check .` (all checks passed), `mypy` (no issues in 135 source files), `pytest` (590 passed), `openapi --check`, `catalog export-website --check` and `patterns export-website --check` exit 0.
- `admin/`: `npm run lint` clean, `npm test` 436 passed (29 files), `npm run build` built.
- `website/`: `npm run lint` clean, `npm test` 550 passed (34 files), `npm run build` built.

**After the merge.** Rebuilding the owner's stack runs the new import through the `patterns` service, which removes White Gem there as long as no combo links it. The live site keeps the six deleted combos until the next publish.

**After the audit, 2026-12-10.** Both follow-ups fixed in c980fc4: `stored` and `count` moved to `tests/patterns/support.py` and are shared by `test_import.py` and `test_data.py`, and `test_white_gem_leaves_mains_groups` also checks that 13 groups remain and no `white-gem` row is left.

## Audit

**Date:** 2026-12-10 · **Branch:** 035-remove-white-gem · **Commit:** d32a246
**Verdict:** Pass with follow-ups

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | The file holds main's 14 groups without `white-gem`, valid against the catalog | Pass | `api/tests/patterns/test_data.py:43`, `:49`; `uv run pytest` |
| 2 | Main's file, then the committed file: 13 unchanged, 1 removed, seeds of the 13 kept; second run changes nothing | Pass | `test_data.py:230` `test_white_gem_leaves_mains_groups`; `uv run pytest` (see follow-up 1) |
| 3 | An unused group left out is removed with its seeds; `check=True` counts it and writes nothing | Pass | `api/tests/patterns/test_import.py:123`, `:137` |
| 4 | A knife or glove combo linking the group: refused, naming group, public id and status; nothing changes | Pass | `test_import.py:161`, both cases, exact message; groups, seeds and the combo's link checked afterwards |
| 5 | A refused removal is listed with another frozen change; nothing written | Pass | `test_import.py:184`, both problems in order |
| 6 | The other frozen cases still refuse | Pass | `test_import.py:91`, name, kind, finish, changed seed, removed seed |
| 7 | `import` and `import --check` print the removed count and slugs | Pass | `test_import.py:230` on `summary()`, which `run_import` returns; the command's own output on the separate stack (criterion 11) |
| 8 | `export-website --check` exits 0; 19 guides, none about Urban Masked or naming White Gem; Credits lists the file's guides | Pass | Command exit 0; guide count and contents checked; `website/src/pages/legal/LegalPages.test.tsx:79` |
| 9 | Only `api/tests/patterns/test_data.py` names White Gem in `api/`, `admin/`, `website/` | Pass | The criterion's grep lists exactly that file |
| 10 | `api/README.md` describes removal, the refusal naming combos, and the printed removals | Pass | Pattern groups: the allowed list and "Removing a group" |
| 11 | Separate stack: refusal while a combo links White Gem, removal after it is deleted, 13 groups after restart | Pass | Re-run for this audit from main's own `groups.json` (14 groups) with a draft combo linking `white-gem`: `import --check` refused naming it `(draft)`, exit 1; after deleting it, `--check` and `import` printed `13 unchanged, 1 removed (white-gem)`, a rerun `0 removed`; database 13 groups, no `white-gem` row, 158 seeds; `docker compose up -d --wait` healthy, `patterns` `0 removed`, `GET /admin/pattern-groups` 13 groups without `white-gem` |
| 12 | Publish dry run exits 0; no White Gem in exported data or the branch's built sites | Pass | `combo_publish --settings <file outside the repository> publish --dry-run` exit 0, `Dry run: nothing was uploaded or deployed.`; the public routes it exports have no White Gem; fresh `admin/dist` and `website/dist` have none |
| 13 | Lint, tests and builds in `api/`, `admin/`, `website/` | Pass | Below |

| Check | Command | Result |
| --- | --- | --- |
| Lint | `api/`: `uv run ruff format --check .`, `uv run ruff check .`, `uv run mypy`; `admin/`, `website/`: `npm run lint` | Pass (all exit 0) |
| Tests | `api/`: `uv run pytest` (590 passed); `admin/`: `npm test` (436 passed); `website/`: `npm test` (550 passed) | Pass |
| Build | `admin/`, `website/`: `npm run build`; `api/`: `openapi --check`, `catalog export-website --check`, `patterns export-website --check` | Pass (all exit 0) |
| Secret scan | `gitleaks git --log-opts="main..035-remove-white-gem"`; `gitleaks dir` on the branch's tracked files (`git archive HEAD`) | Pass, no leaks |
| Public exposure | Manual review of `git diff main...035-remove-white-gem` and `git log main..035-remove-white-gem`; `.claude/` and `CLAUDE.md` ignored, no private file tracked | Pass |
| Design conformance | Manual review against Design and API / data model | Pass; the two differences (no sources in the test's copy of White Gem, criterion 7 on `summary()`) are recorded in Implementation notes |

The JavaScript checks ran on `node_modules` matching the unchanged lockfiles rather than a fresh `npm ci`, as the owner asks before any install.

**Findings**
- (follow-up, fixed in c980fc4) `test_white_gem_leaves_mains_groups` checks that White Gem's seeds are gone but not its `pattern_groups` row. The generic test (`test_import.py:123`) counts rows, and the stack check found no row, so this is a gap in the test only.
- (follow-up, fixed in c980fc4) `seeds_by_group` in `test_data.py` repeats `stored` in `test_import.py`; one shared helper in `tests/patterns/support.py` would do.
