# 040: View in 3D on the combo's own agent

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** repo (api, deploy, website)
**Branch:** 040-combo-agent-in-3d

## Summary

A combo's screenshot is drawn on the agent the owner chose for it, but "View in 3D" opens every combo on the viewer's default agent, Lt. Commander Ricksaw | NSWC SEAL. Each public combo will carry the agent its screenshot is drawn with, and its 3D window will open on that agent. This changes what specs 012, 016 and 018 decided about agents.

## Goals and non-goals

**Goals**

- The 3D window opens on the same agent as the combo's screenshot.
- A visitor can still pick another agent, for the window they are in.
- The website works on data published before this spec.

**Non-goals**

- The playground's pairs: they aren't combos, and still open on the viewer's default agent.
- Screenshots, the dashboard, prerendered pages, JSON-LD, the sitemap and the design, the agent menu's labels included.
- Agent names or pictures in the combo data: the website has them in `website/src/data/agents.json`.
- Publishing the default screenshot agent as a setting, or saying which combos use it.
- Any change to the viewer.

## Context

- `api/src/combo_api/combos/schemas.py`: `PublicCombo` has no agent. `AdminCombo.screenshot_agent` is the combo's own agent, null for the default screenshot agent.
- `api/src/combo_api/screenshots/inputs.py`: the agent a screenshot is drawn with is the combo's own, else `screenshot_settings.default_agent_def_index`. The migration seeds that row, so there is always one.
- `api/src/combo_api/combos/queries.py`: `public_out` builds a public combo. Its query already joins the combo's own agent.
- `api/tests/combos/test_agents.py`: `test_public_responses_have_no_agent` holds spec 012's R6 and S2.
- `deploy/src/combo_publish/schema.py`: an export with a field the public schema doesn't list, or without one it requires, stops the publish. `deploy/tests/test_schema.py` and `test_export.py` use `screenshot_agent` as the unlisted field.
- `deploy/src/combo_publish/deploy_code.py`: a merge deploy stops with "Needs a publish from the Mac" when the public schemas of the merged code and of the live data's export commit differ in any way, an optional field included.
- `website/src/viewer/params.ts`: `Choice` is the visitor's map and agent, null for the viewer's default. `fieldsUrl` and `fieldsLoad` send `agent` only when it isn't null.
- `website/src/viewer/state.ts`: the visit's `choice`, shared by every combo's window and the playground. The next window opens with the last map and agent drawn.
- `website/src/viewer/ViewerWindow.tsx`: `WindowBody` opens with that choice. On `unknown-agent` it loads the viewer's default with "That agent isn't available."
- `website/src/viewer/ViewerControls.tsx`, `agents.ts`: the agent menu. Its first entry is the viewer's default, "Default (Lt. Commander Ricksaw | NSWC SEAL)", with the value null.
- The viewer takes `agent` in its address and in `cs3d:load` since protocol version 1.

## Requirements

**The data**

- R1. Every public combo has `agent_def_index`: the game's definition index of the agent its screenshot is drawn with. That is the combo's own agent, retired or not, else the default screenshot agent.
- R2. It is the only thing about agents in a public response. No name, team, picture or agent object, and nothing that says whether the agent is the combo's own or the default.
- R3. A publish stops if a combo lacks `agent_def_index`, or has any agent field besides it.

**The window**

- R4. A combo's window opens on the combo's agent: from its card, from its address (`?3d=`), and whatever was picked in an earlier window.
- R5. The agent menu shows the agent drawn, on its button and with the check mark in its list. When the combo's agent is the viewer's default, that is the first entry. Labels, order and layout stay as they are. Changed by spec 042: the labels leave out "Default" and most units.
- R6. The visitor can pick any agent in the menu, the default included. The pick lasts until the window closes: it survives a change of map, and "Try again" after a failure once it has been drawn.
- R7. The map is still remembered for the visit, across windows and the playground.
- R8. The playground opens on the viewer's default agent. An agent picked there is remembered for the visit, for the playground only. Changed on 2026-12-28 (owner's choice): the pick lasts until the playground closes, over new pairs and a new attempt after a failure, and the next opening is on the default agent again.

**Refusals**

- R9. If the viewer refuses the combo's agent (`unknown-agent`), the window draws the viewer's default without a notice, and the menu shows that default. The window doesn't ask for the refused agent again by itself.
- R10. If the viewer refuses the visitor's pick, "That agent isn't available." shows as today, and the window goes back to the combo's agent, or to the viewer's default when the combo's agent is missing or was refused. In the playground it goes back to the default, as today.
- R11. Neither refusal hides the combo's "View in 3D".

**Old data**

- R12. A combo without `agent_def_index`, or with a value that isn't a positive whole number, opens on the viewer's default with no error or notice. No `agent` is sent.

**Documents**

- R13. Specs 012, 016 and 018 and the READMEs no longer contradict this (Design, Earlier specs).

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Which agent | The one the screenshot queue uses now: the combo's own, else the default. One SQL expression, shared by `screenshots/inputs.py` and the public query, so they can't drift apart. After an agent changes, the data is ahead of the picture until the new screenshot is done, as it already is for floats and seeds | The agent stored with the finished screenshot: exact in that short time, but unlike the float and seed beside it, and nothing for a combo without a screenshot |
| Field | `agent_def_index`, a required integer on the combo, named like the items' `def_index` | `screenshot_agent`: in the admin's responses it is an object, or null for the default. An optional or nullable field: the API always has a value, and a merge deploy would stop all the same |
| Reading old data | The website reads the field through one function, which gives null for a missing or malformed value; the generated type says it is always there | Trusting the type: data in a browser's cache, or live after a rollback, can be older than the code |
| What is sent | The combo's agent whenever it is known, also when it is the viewer's default | Leaving out 5404: the website would have to know the viewer's default before the viewer says it |
| Where the agent lives | The open window holds its agent (`ActiveView`), set when it opens and kept over a retry. The visit keeps the map, and the playground's agent. Changed on 2026-12-28 (R8): the playground's agent is cleared whenever a window opens | The visit's `choice` as now: one combo's agent would carry over to the next |
| After a refused pick | Back to the combo's agent, the one the screenshot shows | The viewer's default, as today: the window would leave the combo's look because of a pick that failed |
| The menu's labels | Unchanged. The first entry names the agent it draws, and the check mark shows which one is drawn | "Default" for the combo's agent, or a "This combo's agent" entry: a change to a finished design that the button and check mark make unnecessary |
| Combo's agent missing from `agents.json` (it has left the game) | Still sent, since the screenshot shows it. The menu's button says "Agent" with no name or picture and no entry is checked | The button's "Default" of today: it would name an agent that isn't drawn |

**Earlier specs.** Each line below stays readable as it was, and gets "Changed by spec 040:" with the new rule after it.

- Spec 012, R6 and S2 (no agent in a public response): a public combo carries `agent_def_index` and nothing else about agents. The default agent setting stays admin-only.
- Spec 016, R7, S4 and S5, and the Design rows "Agent" and "Address" (no agent in a public response or in the viewer's address).
- Spec 018, the goal that makes Ricksaw everyone's default, R10 and R12 (every window opens on the default agent or the visitor's last pick), R11 (a refused agent falls back to the default), R16 (an agent is sent only when picked), R19 (no agent in public responses), and the Design rows "What changes from spec 012", "Default agent" and "Remembering".

`api/README.md` and `website/README.md` are updated where they say the same.

**Release order**

1. Merge. The public schema changes, so the merge deploy stops with "Needs a publish from the Mac". That red run is expected: the live site keeps its code and data, and so does every later merge until the publish.
2. Update the main checkout and rebuild the local stack, so the running API has the field. There is no migration. A publish refuses to run against a stack that wasn't rebuilt.
3. Wait until the dashboard shows no waiting screenshots, so pictures and agents agree.
4. Publish. The new code and the data with agents go live together.

A rollback in the Pages dashboard returns code and data together.

## API / data model

`PublicCombo`, in `GET /gloves/{type}/{finish}/combos`, `GET /knives/{type}/{finish}/combos` and the published data files:

```json
{
  "id": "k3v9x0m2q7ab",
  "rating": 9.5,
  "description": null,
  "agent_def_index": 4613,
  "glove": {},
  "knife": {},
  "screenshot": null
}
```

`glove`, `knife` and `screenshot` are unchanged and shortened here. `agent_def_index` is an integer, required, never null. No other route and no table changes. `api/openapi.json` and both generated `schema.d.ts` files are regenerated.

The viewer's address and `cs3d:load` for a combo get `agent=<agent_def_index>`, in the place a picked agent has today.

## Security

- S1. `GET` and `PUT /admin/screenshot-settings` still require an authenticated admin, and no public response has the default agent as a setting.
- S2. No public response or published file says whether a combo uses its own agent or the default.
- S3. The published data still holds only fields of the public schema.
- S4. Only a positive whole number from the data is ever put in the viewer's address or messages.

## Acceptance criteria

**API**

1. Both combo lists give a combo with its own agent that agent's definition index, a retired one included, and a combo without one the default screenshot agent's. After the default changes, only combos without their own agent change.
2. For the same combo, `agent_def_index` equals the agent in the screenshot worker's job.
3. In both lists, `agent_def_index` is the only key or value about agents: no other key contains `agent`, and no agent's name, codename or picture appears. `GET /combo-counts` has none. The settings route still answers 401 without a session.
4. `PublicCombo` in `api/openapi.json` requires `agent_def_index` as a non-null integer.

**Publish**

5. An export writes each combo's `agent_def_index` to the data files unchanged.
6. A combo without `agent_def_index`, with a non-integer one, or with `screenshot_agent` on the combo or on an item stops the publish and names the field. Nothing is uploaded.
7. A merge deploy of code with the field, on live data exported without it, stops with "Needs a publish from the Mac" and names `PublicCombo`.

**Website**

8. The viewer's address and load fields for a combo with agent 4613 have `agent=4613`. For a combo whose value is missing, null, 0, negative, a fraction or a string they have no `agent`.
9. A window opens with its combo's agent in the iframe's address, from the card and from `?3d=`. The menu's button names that agent and its entry has the check mark. With agent 5404, the first entry has it.
10. After picking another agent and a map in one combo's window, the next combo's window opens on its own agent, with the picked map. Opening the first combo again also gives its own agent.
11. A drawn pick stays after a change of map, and after "Try again" following a failure.
12. `unknown-agent` for the combo's agent loads the same combo without `agent` and shows no notice. The menu shows the viewer's default, "Try again" after a later failure doesn't send the refused agent, and the card keeps its button.
13. `unknown-agent` for a pick shows "That agent isn't available." and loads the combo's agent, or none when that one is missing or was refused.
14. A combo without an agent opens on the viewer's default, also after a pick in another window.
15. The playground opens with no `agent` after windows of combos with agents. A pick made there stays for its next pairs and its next opening, and doesn't reach a combo's window. Changed on 2026-12-28 (R8): its next opening has no `agent` again.
16. With a combo's agent that `agents.json` lacks, the address has it, and the menu's button says "Agent" with no name and no entry is checked.
17. The prerendered pages, their JSON-LD and the sitemap are byte for byte the same for the same combos with and without `agent_def_index`.

**Whole**

18. In a real browser, on a local stack with the hosted viewer: a combo with its own agent and one without each open on the agent of their screenshot; a pick in the menu changes the arms; the next combo opens on its own agent. No console errors.
19. Specs 012, 016 and 018 carry the notes listed in Design, and the READMEs say what the code does.
20. Every command in the Test plan exits 0, and the secret scan finds nothing.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 3 | pytest: `api/tests/combos/test_agents.py`, replacing `test_public_responses_have_no_agent` |
| 4 | pytest: `api/tests/combos/test_schema.py` |
| 5, 6 | pytest: `deploy/tests/test_export.py`, `test_schema.py` |
| 7 | pytest: `deploy/tests/test_deploy_build.py` |
| 8 | Vitest: `website/src/viewer/params.test.ts` |
| 9 to 16 | Vitest: `website/src/viewer/ViewerWindow.test.tsx`, `ViewerControls.test.tsx`, `state.test.ts`, `website/src/pages/Playground.test.tsx` |
| 17 | Vitest: `website/src/meta/prerender.test.ts` |
| 18 | By hand, with screenshots |
| 19 | Read against the list in Design |
| 20 | The commands below |

- `api/`: `uv run ruff format --check .`, `uv run ruff check .`, `uv run mypy`, `uv run pytest`, `uv run python -m combo_api.openapi --check`, `uv run python -m combo_api.catalog export-website --check`, `uv run python -m combo_api.patterns export-website --check`
- `deploy/`: `uv run ruff format --check`, `uv run ruff check`, `uv run mypy`, `uv run pytest`
- `website/`: `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build` (which typechecks)
- `admin/` (generated types only): `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build`, `npm run check:bundle`

## Open questions

None. On 2026-12-24 the owner approved the draft with its three recommendations: a refused pick goes back to the combo's agent (R10), an agent picked in the playground stays in the playground (R8), and the menu's labels stay as they are (R5).

## Implementation notes

No deviations from the requirements or the design when it was built. On 2026-12-28 the owner changed R8: a picked agent still there after closing and reopening the playground looked like a bug, since its pair starts afresh. The `open` action in `state.ts` clears it; criterion 15's test now checks that, with one in `state.test.ts`. The publish package needed no code change: it already checks the data against the API's schema.

| Criterion | Covered by |
| --- | --- |
| 1 | `api/tests/combos/test_agents.py::test_public_combos_carry_the_agent_they_are_drawn_with` |
| 2 | `api/tests/screenshots/test_queue.py::test_public_combos_name_the_agent_of_their_job` |
| 3 | `api/tests/combos/test_agents.py::test_public_responses_have_only_the_agent_index`, `api/tests/combos/test_public.py` (the exact keys) |
| 4 | `api/tests/combos/test_schema.py::test_agent_operations_in_schema` |
| 5 | `deploy/tests/test_export.py::test_each_combo_keeps_the_index_of_its_agent` |
| 6 | `deploy/tests/test_export.py::test_a_combo_without_its_agent_stops_the_publish`, `::test_an_extra_field_stops_the_publish`; `deploy/tests/test_schema.py::test_a_combo_needs_the_index_of_its_agent`, `::test_fields_the_schema_does_not_list_are_refused` |
| 7 | `deploy/tests/test_deploy_build.py::test_data_published_without_agents_needs_a_publish_before_the_code_that_reads_them` |
| 8 | `website/src/viewer/params.test.ts`: "sends the combo’s agent, or none for a combo without one", and `comboAgent` |
| 9 to 11, 14, 16 | `website/src/viewer/ViewerControls.test.tsx`, "the combo’s agent"; 11 also in `state.test.ts` |
| 12, 13 | `website/src/viewer/ViewerControls.test.tsx`, "an agent the viewer refuses" |
| 15 | `website/src/pages/Playground.test.tsx`: "takes no agent from a combo’s window, and gives it none" |
| 17 | `website/src/meta/prerender.test.ts`: "writes the same files whether or not the combos have an agent" |
| 18 | By hand on 2026-12-24, in Chrome at 1440 by 900 with the hosted viewer and a local stack: three combos on one finish page, two with Bloody Darryl The Strapped and one without an agent. Also tried there: an agent the viewer doesn't have, and data without the field |
| 19 | Read against the list in Design |
| 20 | The Test plan's commands |

- The combos of criterion 18 had no screenshots of their own on the local stack, so two were compared with the live screenshots of the same pairs with Karambit | Case Hardened. Moto Gloves | Transport was on the same agent there, Lt. Commander Ricksaw. Broken Fang Gloves | Yellow-banded wasn't: the live combo is on Sir Bloody Skullhead Darryl, whose arms look much like Bloody Darryl The Strapped's, so that comparison didn't prove a match.
- After the publish of 2026-12-24, four combos on the live site's Karambit | Case Hardened page each opened on the agent in their data: Yellow-banded on Sir Bloody Skullhead Darryl, Driver Gloves | Imperial Plaid on Vypa Sista of the Revolution, Driver Gloves | Diamondback on Bloody Darryl The Strapped, and Transport on Lt. Commander Ricksaw.
- The viewer answers an index above 65535 with `bad-params`, not `unknown-agent`, so R9's fallback doesn't cover one. No agent in the game's data has such an index.

## Audit

**Date:** 2026-12-24 · **Branch:** 040-combo-agent-in-3d · **Commit:** c9f7a36
**Verdict:** Pass with follow-ups

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | The agent in both lists, own, retired and default | Pass | `test_agents.py::test_public_combos_carry_the_agent_they_are_drawn_with`, `uv run pytest` |
| 2 | Same agent as the worker's job | Pass | `test_queue.py::test_public_combos_name_the_agent_of_their_job` |
| 3 | Nothing else about agents is public | Pass | `test_agents.py::test_public_responses_have_only_the_agent_index` |
| 4 | Required, non-null integer in the schema | Pass | `test_schema.py::test_agent_operations_in_schema` |
| 5 | Exported unchanged | Pass | `test_export.py::test_each_combo_keeps_the_index_of_its_agent` |
| 6 | Missing, malformed or extra fields stop the publish | Pass | `test_export.py::test_a_combo_without_its_agent_stops_the_publish`, `::test_an_extra_field_stops_the_publish`, `test_schema.py::test_a_combo_needs_the_index_of_its_agent` |
| 7 | A merge deploy on old data stops | Pass | `test_deploy_build.py::test_data_published_without_agents_needs_a_publish_before_the_code_that_reads_them` |
| 8 | The agent in the address and load, or none | Pass | `params.test.ts`, `npm test` |
| 9 | Opens on the combo's agent, shown in the menu | Pass | `ViewerControls.test.tsx`, "the combo’s agent" |
| 10 | The next window opens on its own agent, the map stays | Pass | `ViewerControls.test.tsx`, "opens every window on its own combo’s agent…" |
| 11 | A drawn pick stays over a map change and a retry | Pass | The same test, and "keeps a drawn pick through Try again after a failure" |
| 12 | The combo's agent refused | Pass | `ViewerControls.test.tsx`, "draws the default for the combo’s own…"; also seen with the hosted viewer |
| 13 | A pick refused | Pass | `ViewerControls.test.tsx`, both "goes back to…" tests |
| 14 | A combo without an agent | Pass | `ViewerControls.test.tsx`, "opens a combo without one…"; also seen with the hosted viewer |
| 15 | The playground keeps its own agent | Pass | `Playground.test.tsx`, "takes no agent from a combo’s window, and gives it none" |
| 16 | An agent the website's list lacks | Pass | `ViewerControls.test.tsx`, "names nothing for one the website’s list lacks" |
| 17 | Prerendered pages unchanged | Pass | `prerender.test.ts`, "writes the same files whether or not the combos have an agent" |
| 18 | In a real browser | Pass | By hand, with screenshots; no console errors from the site |
| 19 | Documents | Pass | Read: 4 lines in spec 012, 7 in spec 016 and 11 in spec 018, and both READMEs |
| 20 | Commands and secret scan | Pass | Below |

| Check | Command | Result |
| --- | --- | --- |
| Lint | ruff, mypy and the three `--check` commands in `api/`; ruff and mypy in `deploy/`; `api:types:check` and `lint` in `website/` and `admin/` | Pass, all exit 0 |
| Tests | `pytest` in `api/` (718) and `deploy/` (316); `npm test` in `website/` and `admin/` | Pass, all exit 0 |
| Build | `npm run build` in `website/` and `admin/`, `check:bundle` in `admin/` | Pass, all exit 0 |
| Secret scan | gitleaks, the branch's commits and the folder | Pass, no leaks |
| Public exposure | manual review | Pass |
| Design conformance | manual review | Pass |

**Findings**

- (follow-up) The API suite was run in four parts, each with its own database, and dependencies came from existing copies that match the lockfiles, not from a clean install. CI does both the usual way.
- (follow-up) An agent index above 65535 gets `bad-params` from the viewer, so the window says the combo can't be shown instead of drawing the default. The highest index today is 5602; nothing to do unless that changes.
