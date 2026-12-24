# 042: Pictures in the search

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 042-search-pictures

## Summary

The site's search lists plain names with the combo count after them, and long ones wrap. Each result becomes a row with the item's picture, its name on one line and its combos under it. The agent pictures in the 3D window get slightly bigger, and the agents' names fit on one line.

## Goals and non-goals

**Goals**

- A result can be recognised by its picture.
- Names stay on one line and every row is the same height.
- The agents in the 3D window's list are easier to tell apart.

**Non-goals**

- Matching, ranking, the number of results, keyboard use, opening and closing, and where a result leads.
- The closed search button, the playground's glove and knife pickers, and any other page, section or layout.
- New pictures or new data.

## Context

- `website/src/components/Search.tsx`: the desktop dropdown (from 768 px wide, `w-72`, 288 px) and the phone overlay list the same six results at most. A row is the full name and `ResultCount`, which shows nothing while the counts load, after a failure, and for none (spec 019, R11). Both lists are in the page while the search is open; CSS hides one.
- `website/src/data/knives.ts`, `gloves.ts`: `getAllKnives` and `getAllGloves` already give each finish's `image` and `imageKey`, 512 × 384 px pictures of about 100 KB.
- `website/src/components/CatalogImage.tsx`: shows our copy, then the game's picture if that fails.
- `website/src/components/comboText.ts`: `comboCount` gives "15 combos", "1 combo" and "No combos yet".
- `website/src/viewer/ViewerControls.tsx`: `AgentPicker`, used by the combo window and the playground. Pictures are 32 px in the list and 24 px on the button, which is 36 px tall on a larger screen and 44 px on a phone.
- The catalog has 670 finishes. At the results' 14 px the longest name, "Shadow Daggers | Gamma Doppler (Emerald)", is 322 px wide.
- Spec 041, merged before this, counts searches in `Search.tsx`.

## Requirements

**The site's search**

- R1. A result shows the item's picture on the left and two lines on the right: its full name, then its number of combos, dimmer, in `comboCount`'s wording.
- R2. A finish without combos says "No combos yet". While the counts load, and if they fail, the second line is empty. Every row has the same height in all four cases, and nothing moves when the counts arrive.
- R3. Pictures use `CatalogImage` with its fallback and load lazily. Only the results shown load theirs; the hidden one of the two lists loads none. If both pictures fail, the row keeps its height and its text its place.
- R4. From 768 px wide, every name in the catalog fits on its line uncut, and the search stays inside the page.
- R5. Below 768 px, a name too long for its line is cut with an ellipsis in the type, so the finish stays readable: "Shadow… | Gamma Doppler (Phase 2)". It never takes a second line.
- R6. On a screen too low for six rows, such as a phone held sideways, the desktop's results scroll inside their box.
- R7. A result's accessible name is still the full name and its combos. The picture adds nothing to it.

**The agent list**

- R8. Agent pictures are 40 px in the list, on every screen. On the button they are 28 px on a larger screen, and stay 24 px on a phone. The button keeps its height and its width limit.
- R9. The playground's agent list is the same.
- R10. Every agent's name is on one line, without its unit ("| NSWC SEAL"), in the list and on the button, on every screen. Agents that would then have the same name keep theirs: 'Two Times' McCoy and Dragomir, two of each.
- R11. The first entry is the viewer's default, named like the others, without "Default".
- R12. The search still finds an agent by its unit, and the accessible names keep it.

## Design

The designs are drawn from the site itself with the real catalog.

![The search on desktop: now, a short query, the longest names, and finishes without combos](../design/search-pictures/search-desktop.png)

![The search on a phone: now, a short query, and two ways to cut a long name](../design/search-pictures/search-phone.png)

![The agent list on desktop, now and proposed](../design/search-pictures/agents-desktop.png)

![The agent list on a phone, now and proposed](../design/search-pictures/agents-phone.png)

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Row | Picture 48 × 40 px, 12 px gap, two 20 px lines, 8 px above and below: 56 px. Today's colours, text and hover | A 40 px square: the pictures are 4:3 and would draw smaller. A 64 px picture: taller rows for little more detail |
| Width on desktop | 432 px (`w-108`) while the search is open, for the field and its results. It is the longest name, the picture and the padding, with 18 px to spare | Only the results at 432 px under the 288 px field: the field wouldn't move on opening, but the box sticks out to its left ([both](../design/search-pictures/search-width-choice.png)). Widening the closed button: it changes the top bar on every page |
| No combos | "No combos yet", as the finish cards say on a phone | An empty line, as today: it would look like counts that failed |
| Counts loading or failed | An empty second line of the same height | "Loading": it would flash on nearly every first opening. Centring the name: it would jump when the counts arrive |
| Names on a phone | 14 px, as on desktop and on the phone's finish cards. At 390 px wide, 37 of 670 names are cut | Today's 16 px: 113 names are cut. The field keeps 16 px, or iOS zooms in |
| Where a name is cut | In the type | At the end: the five Gamma Doppler results of a knife would read the same |
| Low screens | The results' box is at most as tall as the space under the top bar, and scrolls | Fewer results: changes what the search finds |
| Agent pictures | 40 px in the list: rows grow from 44 to 52 px. 28 px on a larger screen's button, which is 36 px tall | 48 px: rows of 60 px show too few agents. 28 px on a phone's button: the name loses another letter or two |
| Agent names | No unit, except for the two pairs with the same name | The whole name: 11 of 63 wrap even without "Default". No units at all: the pairs would read the same. The whole name cut with an ellipsis: half a unit says little |
| The default agent | First in the list, above the teams, with the check mark while it is drawn | "Default (…)": it made the name wrap, and the check mark already shows what is drawn |

Spec 018's R10 and spec 040's R5 get notes about the agents' names. Spec 019's R11 ("nothing for none") gets a note: "Changed by spec 042: a finish without combos says 'No combos yet'."

`website/README.md` says what the search and the agent list show.

## API / data model

None.

## Security

- S1. Pictures load only through `copyUrl` and `pictureUrl`, so only from our image bucket or the game's image host, and without a referrer.
- S2. The Content Security Policy is unchanged.

## Acceptance criteria

1. Each result has the item's picture, its full name and its combos: "3 combos", "1 combo" or "No combos yet".
2. While counts load and after they fail, no result mentions combos, and the second line is still there. In a browser, rows are 56 px tall in all four cases.
3. A result's picture is our copy, falls back to the game's, is lazy, sends no referrer and has an empty `alt`. The button's accessible name is the full name and the combos.
4. In a browser, opening the search and typing requests only the pictures of the results shown, each once.
5. In a browser at 768, 1280, 1440 and 1920 px wide, each of the 670 names fits uncut on one line in the desktop's results, and the page doesn't scroll sideways.
6. In a browser at 390 and 320 px wide, no name takes a second line. At 390 px every finish is uncut.
7. At 844 × 390 px every result can be reached by scrolling the results.
8. Matching, order, the limit of six, Tab and Enter, Escape, a press outside, "Cancel" and each result's page are as before: the existing search tests pass, with changes only where they read a row's text.
9. Agent pictures are 40 px in the list, an agent without one keeps the same space, and the button's are 28 px on a larger screen and 24 px on a phone. In a browser the button is still 36 px and 44 px tall.
10. In a browser, the agent list shows the new sizes in a combo's 3D window and in the playground, and can still be searched and used by keyboard. No console errors.
11. Specs 018, 019 and 040 carry their notes, and `website/README.md` says what the code does.
12. Every command in the Test plan exits 0, no file in `website/src/data/` changes, and the secret scan finds nothing.
13. In the list, only the two pairs show a unit, and no two entries read the same. The first is "Lt. Commander Ricksaw". The button shows the same name. In a browser at 1440 and 390 px wide, all 63 names take one line, in the 3D window and in the playground.
14. Typing a unit finds its agents, and the accessible names have the unit.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 3 | Vitest: `website/src/components/Search.test.tsx`; row heights in Chrome |
| 4 to 7 | A script in Chrome that measures the page, with screenshots at each size |
| 8 | Vitest: `website/src/components/Search.test.tsx`; by keyboard in Chrome |
| 9 | Vitest: `website/src/viewer/ViewerControls.test.tsx`; button heights in Chrome |
| 10 | By hand in Chrome with the hosted viewer, with screenshots |
| 11 | Read against Design |
| 12 | The commands below |
| 13, 14 | Vitest: `website/src/viewer/ViewerControls.test.tsx`, `agents.test.ts`; line counts in Chrome |

- `website/`: `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build` (which typechecks)

## Open questions

None. On 2026-12-24 the owner approved the draft with its recommendations: on desktop the field and its results widen together, and on a phone a long name is cut in the type. After seeing the build, the owner asked for the agents' names on one line, without "Default" and without units except for the pairs that share a name (R10 to R12).

## Implementation notes

No deviations from the requirements. One addition: a finish wider than the whole line, which happens on the narrowest phones, is cut with an ellipsis too, instead of running past the row's edge.

| Criterion | Covered by |
| --- | --- |
| 1 | `Search.test.tsx`: "shows each result’s published combos on its second line, and says so for none", "has the item’s picture…" |
| 2 | `Search.test.tsx`: "keeps an empty second line while counts load and when they fail"; row heights measured in Chrome |
| 3 | `Search.test.tsx`: "has the item’s picture: our copy, then the game’s, loaded lazily and without a referrer", "is named by the item and its combos" |
| 4 to 7 | Measured in Chrome on the production build |
| 8 | `Search.test.tsx`: "opening the search", "opens the item’s combos from the keyboard"; `website/src/usage/pages.test.tsx`: "the search"; by keyboard in Chrome |
| 9 | `ViewerControls.test.tsx`: "shows the pictures at 40 px in the list, and at 28 px on the button of a larger screen", "keeps the picture’s space for a default the website has no picture of"; heights in Chrome |
| 10 | By hand in Chrome with the hosted viewer, at 1440 and 390 px wide |
| 11 | Read against Design |
| 12 | The Test plan's commands |
| 13 | `ViewerControls.test.tsx`: "leaves the unit out of the names, except where two agents share one"; `agents.test.ts`; Chrome |
| 14 | `ViewerControls.test.tsx`: "still finds an agent by its unit, and names it in full to screen readers" |

- R10 to R12, criteria 13 and 14 and their design rows were added on 2026-12-24, after the first audit. They replace the names spec 040 kept.
- Names cut in the type: 37 of 670 at 390 px wide, 69 at 375 px and 104 at 360 px, with every finish whole. At 320 px, 309 names are cut, and the 40 longest finishes, such as "Gamma Doppler (Phase 2)", lose their last characters.
- Opening the search loads the six default results' pictures, about 100 KB each, as every change of the results loads the new ones. Smaller copies would be a change to the catalog tooling.

## Audit

**Date:** 2026-12-24 · **Branch:** 042-search-pictures · **Commit:** 07951bd (first audited at 970008f, then again after R10 to R12)
**Verdict:** Pass with follow-ups

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Picture, full name and combos in each result | Pass | `Search.test.tsx:50`, `:86`, `npm test` |
| 2 | An empty second line while loading and after a failure; rows 56 px in all four cases | Pass | `Search.test.tsx:60`; Chrome: every row 56 px with counts, without combos, loading and failed, and with both pictures failing |
| 3 | Our copy, the game's as fallback, lazy, no referrer, empty `alt`; the accessible name | Pass | `Search.test.tsx:86`, `:98`; Chrome: six pictures from the fallback with our copies blocked, and the name "M9 Bayonet \| Vanilla 23 combos" |
| 4 | Only the pictures shown are requested, each once | Pass | Chrome, desktop and phone: six on opening, then only new results' pictures, none twice |
| 5 | All 670 names uncut on one line at 768, 1280, 1440 and 1920 px, no sideways scroll | Pass | Chrome: 670 measured at each width, none cut |
| 6 | No second line at 390 and 320 px; every finish uncut at 390 px | Pass | Chrome: every name line 20 px tall; at 390 px 37 names cut, no finish |
| 7 | Every result reachable at 844 × 390 px | Pass | Chrome: the last result ends inside the screen once scrolled, at 844 × 320 px too |
| 8 | The search behaves as before | Pass | `Search.test.tsx`, `website/src/usage/pages.test.tsx`; Chrome: Tab, Enter and Escape |
| 9 | Agent picture sizes; button heights | Pass | `ViewerControls.test.tsx:312`, `:321`; Chrome: 40 px in the list, 28 px in a 36 px button, 24 px in a 44 px one on a phone |
| 10 | The agent list in the 3D window and the playground | Pass | Chrome at 1440 and 390 px: listed, searched and chosen by keyboard in both, no console errors |
| 11 | The earlier specs' notes and the README | Pass | Specs 018 (R10), 019 (R11) and 040 (R5); `website/README.md`, Search, and Map and agent |
| 12 | The commands, no data change, the secret scan | Pass | The table below; `git diff` has no file in `website/src/data/` |
| 13 | One line for every agent, units only for the two pairs | Pass | `ViewerControls.test.tsx`, "leaves the unit out…"; Chrome at 1440 and 390 px, 3D window and playground: 63 names, all different, none on two lines |
| 14 | Found by unit, named in full | Pass | `ViewerControls.test.tsx`, "still finds an agent by its unit…"; Chrome: "professionals strapped" and Enter chose Bloody Darryl The Strapped |

| Check | Command | Result |
| --- | --- | --- |
| Generated types | `npm run api:types:check` | Pass |
| Lint | `npm run lint` | Pass |
| Tests | `npm test`: 735 passed | Pass |
| Build | `npm run build` | Pass |
| Secret scan | gitleaks, on the branch's commits and its files | Pass |
| Public exposure | manual review | Pass |
| Design conformance | manual review | Pass |

**Findings**
- (follow-up) At 320 px wide, the 40 longest finishes lose their last characters, so a knife's Gamma Doppler phases read alike there. From 360 px every finish is whole.
- (follow-up) "chooses gloves and a knife in the window" in `SubmitCombo.test.tsx`, which this branch doesn't touch, failed once while seven browsers ran beside the tests. The whole suite passed when run on its own.
- (follow-up) The checks used a copy of the packages already installed from the same lockfile, not a fresh `npm ci`.
