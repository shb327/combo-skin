# 032: Float and pattern in the playground

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website (with one export file from the API's pattern tooling)
**Branch:** 032-playground-float-and-pattern

## Summary

The home page's playground (spec 030) lets the visitor swap the gloves and the knife, but each item is drawn at a fixed float and seed: a library pair at its card's, any other pair at each finish's lowest float and seed 0. This spec adds, for each item, a small "wear and pattern" panel under the choices. It has the wear names and a float slider inside that finish's range, and the pattern seed with a "Random" button and the community's named patterns where the repository has them. A change redraws in the same view in about 0.4 s. It also removes the playground's library check and its "In the library" link: every pair opens at each finish's lowest float and seed 0, and the row above the view holds only Full screen and Close. The playground stays a quick extra for fun, not a trading tool.

## Goals and non-goals

**Goals**

- For the gloves and for the knife, a way to change the float, within that finish's own range, and the pattern seed, from 0 to 1000.
- The current wear name always beside the float.
- The named patterns the dashboard already knows (Blue Gem, Fire & Ice and the others, spec 020), offered as one-tap seeds on the knife finishes they belong to.
- Each change drawn in the same iframe over the last frame, as swaps are today.
- The 3D view keeps its size and stays in sight while the visitor changes an item, on desktop and on a phone.
- A visitor who never opens the panel gets the same viewer addresses as today for the starting pair and for any pair outside the library.
- No library check: the playground no longer reads the combo counts or a finish's data file, and every pair opens at each finish's lowest float and seed 0 (owner's choice, 3 December).
- Nothing above the view but Full screen and Close: the "In the library" link goes (owner's choice, 3 December).

**Non-goals**

- Sharing of any kind by link: the address carries nothing, and a reload starts from the teaser (spec 030; confirmed by the owner on 3 December). A screenshot of the view may come in a later spec.
- Saying which finishes look the same at every seed. The repository has no such data (Context), so the seed control shows for every finish that has one. Separate viewer work could add it later (Design, Work outside the website).
- Fade percentages, pattern tiers, float rankings, prices or any other trading data.
- Typing an exact float.
- Named patterns for gloves: no glove pattern group exists.
- Any change to the card's 3D window, the combos pages, the viewer, the publish, the merge deploy, the database or the public data files.

## Context

**The playground today** (specs 030 and 031, both merged).

- `website/src/components/PlaygroundSection.tsx`: the teaser, in the main chunk. It lazy-loads `src/viewer/PlaygroundWindow.tsx`, which draws the window's shell and body `inline` in the section's own box: the view (3:4 below 768 px wide, 16:9 above), then the chooser row, then the controls.
- `src/viewer/Picker.tsx`: the chooser row ("Gloves" on the left and "Knife" on the right, each `flex-1` on a phone, 18 rem wide from `roomy`) and the picker each opens over its side of the view (the whole view on a phone).
- `src/viewer/PlaygroundWindow.tsx`: keeps the pair (`Pair`, `src/viewer/pair.ts`), looks it up in the library (`src/viewer/library.ts`), and builds its target. A library combo gets `viewerCombo(combo)` (`src/viewer/params.ts`: `drawnFloat` is the start of the combo's float range, else the finish's lowest float; `drawnSeed` is the combo's lowest seed, else none). Any other pair gets `pairViewerCombo(pair)` (`src/viewer/viewerItems.ts`: lowest float, no seed). A choice is shown with `BodyHandle.show(target)`.
- `src/viewer/ViewerWindow.tsx`, `WindowBody`: `change(next)` sends `cs3d:load` and shows the change loader (spec 031) from 250 ms. A request is "the same" when its target's `key` and its map and agent match (`sameRequest`). A pair's key is `pairKey(pair)`, the finish slugs only, so today a float or seed change would count as no change. The caption is picked by comparing the gloves' and knife's indexes, else the agent, else the map. While anything loads, the chooser and the actions are disabled (spec 030, Deviation 1).
- The library combo's rating is not shown, because it rests on the card's float and seed (spec 030, Deviation 12). "In the library" links to its card. A choice waits for the lookup (at most the counts and one finish data file, usually cached) before it loads (spec 030, Deviation 3).
- The starting pair is a library combo whose card draws the gloves at 0.06 (the finish's lowest float) with no seed, and a Vanilla knife (the owner's data, 3 December). That is the same as the rule for a pair outside the library, so the teaser still matches the first frame without the lookup.
- The address never changes and nothing is stored (spec 030, Deviation 12).

**Float ranges.** `src/data/viewer-items.json` (written by `python -m combo_api.catalog export-website`) has each finish as `[paint index, lowest float, highest float]`, `null` floats for Vanilla. Today:

| Range | Finishes | Wear names it reaches |
| --- | --- | --- |
| 0.06 to 0.8 | all 94 glove finishes, 158 knife finishes | all five |
| 0 to 0.08 | 232 knife finishes (Fade, Marble Fade, every Doppler and Gamma Doppler phase, and others) | Factory New, Minimal Wear |
| 0 to 1, 0 to 0.85, 0 to 0.65 | 90 knife finishes | all five |
| 0 to 0.5, 0 to 0.48 | 38 knife finishes | all five (Battle-Scarred only up to 0.5) |
| 0.01 to 0.26 | 20 knife finishes | Factory New, Minimal Wear, Field-Tested |
| 0.4 to 1 | 18 knife finishes | Well-Worn, Battle-Scarred |
| none | 20 Vanilla knives | none |

No finish reaches only one wear name. The glove range makes Factory New a sliver of 0.06 to 0.07, about 1.4% of a linear slider.

**Doppler phases.** Each Doppler and Gamma Doppler phase is its own finish in the catalog and in `viewer-items.json`, with its own paint index (the viewer's `docs/embed.md` says the same). All of them run 0 to 0.08. The phase is chosen with the finish, so the seed never changes the phase.

**Pattern data in the repository.**

- `api/src/combo_api/patterns/groups.json` (spec 020) holds 14 pattern groups on 9 knife finishes, each with one example seed per knife type. Black Gem is on Scorched. Gold Gem, Blue Gem and Blaze Pattern are on Case Hardened. Full Mesh is on Safari Mesh. Full Fade and Mango Fade are on Fade. Fire & Ice and Piss & Ice are on Marble Fade. Diamond Gem, Cyanbit, Full Cyan and Full Lime are on Gamma Doppler phases 1, 3 and 4. White Gem is on Urban Masked. Counted by knife type, that is 164 seeds. There are no glove groups. The file is frozen once imported (spec 020, Frozen groups) and checked by CI.
- `website/src/data/pattern-guides.json` (written by `python -m combo_api.patterns export-website`) is only the Credits page's list of guides (title, author, link, the groups each informs). It has no seeds and no finishes.
- A public combo item carries `pattern_group: {slug, name}` for its own seed only.
- Nothing in the repository says which finishes look the same at every seed. The catalog snapshot (from a public skins API) has no such field. The viewer's built kit files (`kits/<kit>.json`, derived from the game and kept out of git) list each kit's seed "rolls" with their ranges. A kit whose pattern position rolls cannot vary would be one the seed barely changes. That data lives on the viewer's side, not here.

**The viewer** ([`docs/embed.md`](https://github.com/shb327/cs2-combo-viewer/blob/main/docs/embed.md)).

- `knife_float` and `gloves_float` must be inside the finish's range. Up to 0.0001 outside is drawn at the range's end; further is `bad-params`. Seeds are whole numbers from 0 to 1000, and one left out is drawn as 0.
- `cs3d:load` redraws in the same iframe, and a newer load supersedes an older one, which then gets no events.
- `kept: true` on an error only covers a load with the same finishes, floats and seeds, so a failed float or seed change clears the view.

**Measured change times** (this spec, 2 December), against the hosted viewer's current release. The page was a throwaway page on the viewer's test-page port, framing the viewer at 960 × 540 in a headless desktop Chrome on a fast Mac at 60 frames a second, after the first load. Times run from `cs3d:load` to `cs3d:loaded`, with a frame on screen:

| Change | Times (2 rounds each) | Files re-read |
| --- | --- | --- |
| Gloves float (Sport Gloves \| Hedge Maze: 0.3, 0.62, 0.06) | 0.38 to 0.41 s | 6, from the browser's cache |
| Gloves seed (500, 123, 0) | 0.33 to 0.41 s | 6 |
| Knife float (Karambit \| Case Hardened: 0.5, 0.9, 0.02) | 0.33 to 0.41 s | 6 |
| Knife seed (387, 661, 0) | 0.38 to 0.44 s | 6 (38 once) |
| Karambit \| Fade: seed 763, then float 0.07 | 0.51 s each | 7 |
| A float 0.00005 past Fade's top (0.08005) | 0.50 s, drawn | 7 |
| A float 0.01 past it (0.09) | `bad-params` at once, `kept: false`: the view is cleared | 0 |
| A drag: 12 loads 50 ms apart (knife float, gloves float, knife seed) | only the last is drawn, 0.46, 0.53 and 0.94 s after it (1.1 to 1.5 s after the first) | |

For comparison, the first load took 1.7 s (warm connection, 39 files), and swapping the knife to another finish took 0.77 s. A phone will be slower. The viewer's own figure for a second combo is 0.6 to 1.4 s.

**House rules.** No focus rings on the website: keyboard focus shows as the hover look (`src/focusLook.test.ts`). Tailwind v4's `hover:` applies only on hover devices. Controls are at least 44 px tall on phones. The card's window and the combos pages stay as they are, and their tests keep passing.

## Requirements

**The panel**

- R1. Each choice button in the playground ("Gloves", "Knife") has a "Wear and pattern" button beside it, on the button's outer side: left of "Gloves", right of "Knife". It shows a sliders icon, is at least 44 px square on a phone and 36 px from `roomy`, and is named "Gloves wear and pattern" or "Knife wear and pattern". The knife's is not shown while the knife is Vanilla.
- R2. The button opens that item's panel in the window's own flow, directly under the chooser row and above the controls, never over the 3D view. The view keeps its size (in full screen it gives up the panel's height). From 768 px wide the panel sits under its own side, 24 rem wide. Below 768 px it takes the row's full width. One panel is open at a time: opening the other side's switches to it. Opening a picker closes the panel, and opening a panel closes the picker. The button shows its open state (`aria-expanded`) and toggles the panel. Escape in the panel, or its button again, closes it, and the focus returns to the button without scrolling the page.
- R3. The panel holds, top to bottom:
  - the wear row: one chip per wear name the finish's range reaches (R4), shown as "FN", "MW", "FT", "WW" and "BS", each named with the full wear name. The chip of the current float's wear is marked;
  - the float slider over exactly the finish's range, with the current float and its full wear name beside it ("0.150 · Field-Tested");
  - the pattern row: "−", a number field (0 to 1000), "+" and "Random";
  - for a knife finish with pattern groups, a chip per group for that knife type: "Blue Gem · 387" (R7);
  - "Reset" (R10).

  Every control is at least 44 px tall below 768 px wide. Focus shows as the hover look, with no ring.
- R4. Wear names follow the game's bands: Factory New below 0.07, Minimal Wear below 0.15, Field-Tested below 0.38, Well-Worn below 0.45, Battle-Scarred from 0.45. A chip sets the float to the middle of where its band and the finish's range overlap, rounded to 0.001. For gloves (0.06 to 0.8) that is 0.065, 0.11, 0.265, 0.415 and 0.625.
- R5. The slider's step is 0.001, and it never goes outside the finish's range. The float shown beside it has three decimals. Every starting float is a finish's lowest, a multiple of 0.01, so it is always on the slider's steps.
- R6. The number field takes whole numbers. On Enter or when it loses focus, a value outside 0 to 1000 is clamped, a decimal is rounded, and an empty or invalid field returns to the current seed. "−" and "+" step by 1 and stop at 0 and 1000. "Random" picks a whole number from 0 to 1000, other than the current one. On a touch-first device the field opens the numeric keyboard (`inputmode="numeric"`).
- R7. The named patterns come from the pattern groups (spec 020): for the knife's finish and type, each group's name and example seed, in the groups file's order. A tap sets that seed. When the current seed is a group's seed, its chip is marked. The gloves never show named patterns.

**Drawing a change**

- R8. A change is drawn with one `cs3d:load` in the same iframe, carrying the visitor's map and agent and the other item unchanged. Changes are sent:
  - on releasing the slider (pointer up), with nothing sent while dragging;
  - 400 ms after the last key press on the slider (arrows, Page Up and Down, Home and End);
  - 300 ms after the last press of "−" or "+";
  - at once for a wear chip, "Random", a named pattern and "Reset";
  - on Enter or blur in the number field, if the value changed.

  A change that matches what is drawn or already loading sends nothing.
- R9. While a wear or pattern change loads, the last frame stays and the change loader of spec 031 shows over it with "Loading the wear…" or "Loading the pattern…" ("Loading the gloves…" or "Loading the knife…" when both changed, as "Reset" can do). For these two captions it appears after 600 ms instead of 250 ms, so a change drawn in about 0.4 s shows only the new frame. The panel stays usable while its change loads, and a newer change supersedes it. While a gloves or knife swap, or a map or agent change is pending, the panel is disabled, as the choices are. While a wear or pattern change loads, the choices and actions are disabled as for any change (spec 030).
- R10. "Reset" puts both values of that item back to the finish's lowest float and seed 0.
- R11. A failed wear or pattern change is handled as a failed swap. The viewer clears the view, so the window shows the error strip with "Try again" when it may help, and the next change starts a new attempt with the visitor's current values. No value the panel can send is outside the viewer's ranges (R5, R6).

**No library, and swaps**

- R12. The playground no longer checks whether a pair is a combo in the library. It reads neither `/data/combo-counts.json` nor any finish's data file. Every pair, the starting pair and published combos included, opens at each finish's lowest float and seed 0 (a Vanilla knife with neither). It shows no "In the library", no link to a card and no rating. The row above the view holds only Full screen and Close. A choice loads at once, with no lookup first.
- R13. Choosing another finish for a side:
  - that side's float carries over, clamped to the new finish's range; from Vanilla it is the new finish's lowest float;
  - that side's seed goes back to 0;
  - the other side keeps its float and seed.
- R14. Choosing Vanilla removes the knife's float and seed and closes the knife's panel.

**What doesn't change**

- R15. A visitor who never changes a float or seed sends what spec 030 sends for a pair outside the library: each lowest float and no seed. A seed of 0 is left out, never sent as `0`. For the starting pair this is exactly today's address.
- R16. The address never carries a float or seed, and nothing is stored in the browser or sent anywhere. A reload starts from the teaser.
- R17. The card's 3D window and the combos pages are unchanged.

**Data**

- R18. `python -m combo_api.patterns export-website` writes a second file, `website/src/data/pattern-seeds.json`, from `groups.json`: for each knife finish slug with groups, for each knife type, the list of `[group name, seed]` (API / data model). Only the playground's chunk imports it. CI's existing `export-website --check` covers it. A website test fails if a finish or type in it is missing from `viewer-items.json`.

**Weight**

- R19. The main chunk doesn't grow by more than 0.1 KB gzipped: the panel, its texts and `pattern-seeds.json` load with the playground's chunk. The playground's chunk grows by at most 4 KB gzipped. Nothing new is requested before "Try it in 3D", and nothing new from the network after it. The playground requests fewer files than today: no combo counts and no finish data files.

## Design

The questions in the brief, each with the owner's answer of 3 December: the draft's proposals, except Q5.

| # | Decision | Proposed | Alternatives rejected, and why |
| --- | --- | --- | --- |
| Q1 | The float control (owner's choice) | Both: wear chips for the wear names the range reaches, and a slider over the exact range, with the number and its wear name beside it. No typed float | A slider alone: Factory New is 1.4% of a glove's slider, so a quick visitor never finds it. Chips alone: no way to see wear grow inside a band, which is the fun of a slider. A typed number: a trader's tool, needs validation, and on a phone opens the keyboard over the view; the slider and arrow keys already reach every 0.001 |
| Q1 | A chip's float | The middle of its band within the range (R4) | The band's lowest float: "Minimal Wear" at 0.07 looks the same as Factory New, so the chip would seem to do nothing. The band's highest: "Factory New" at 0.0699 is the worst-looking FN |
| Q1 | Step and display | 0.001, three decimals (R5) | 0.01: Doppler's 0 to 0.08 would have 8 positions. Four decimals everywhere: noise for a fun tool |
| Q2 | The seed control (owner's choice) | A number field with "−" and "+", "Random", and named-pattern chips where groups exist | A slider over 0 to 1000: neighbouring seeds are unrelated patterns, so a slider suggests an order that isn't there, and every release costs a redraw. A field alone: walking seeds one at a time takes typing. "Random" alone: no way back to a seed the visitor liked |
| Q2 | Named patterns (owner's choice) | In this spec, exported from `groups.json` by the existing patterns export (R18): one example seed per knife type, the group's name, as cards already show it. Credits are already on the Credits page | Leaving them out: the 14 groups are exactly "which seeds are worth seeing", and the data already exists, reviewed and frozen. A list from another site: against the project's rules unless the owner decides otherwise, and not needed for this |
| Q2 | Finishes the seed barely changes | Shown for every finish with a seed in this spec. Hiding it needs data the repository doesn't have (Context); see Work outside the website | A hand-made list of "patterned" finishes: invented data that would drift and be wrong for edge cases (wear and grunge placement change with the seed on every finish) |
| Q3 | Where the controls live (owner's choice) | A panel per item, opened by a sliders button beside its choice button, placed under the chooser row in the window's flow (R1, R2) | Inside the picker: the picker covers the view (all of it on a phone), so the visitor can't see the item change. A panel over the view: covers the knife or the hands, the thing being changed. Always-open controls: crowds the view, against the brief. One shared panel for both items: it has to say which item it is changing, and switching sides is an extra step |
| Q3 | Phones | The 3:4 view stays as is; the panel takes the row's width under the choices and pushes the controls down. The section is in the page, so it simply grows; nothing covers the view | Shrinking the view to fit: the panel is used to look at the result. A bottom sheet over the page: the view would be partly under it |
| Q4 | When it redraws | On release, with short debounces for keys and steppers, at once for taps (R8) | Every input event: a drag sends dozens of loads; the viewer supersedes them, but the measured drag still drew only the last, 0.5 to 0.9 s after release, and kept the device busy meanwhile. An Apply button: an extra step for a 0.4 s redraw |
| Q4 | The change loader for wear and pattern (owner's choice) | Spec 031's loader with "Loading the wear…" and "Loading the pattern…", from 600 ms (R9) | 250 ms as for swaps: at the measured 0.33 to 0.51 s it would fade in for a fraction of a second on every change, which reads as a flicker. No loader: on a slow phone a 1 to 2 s change would show no sign of anything happening |
| Q4 | The panel during its own change | Usable; a newer change supersedes (R9) | Disabled until drawn, as the choices are: the visitor would wait 0.4 s between each "+" |
| Q5 | Library pairs (owner's choice) | No library check and no "In the library" link: nothing but Full screen and Close above the view, and every pair starts at each finish's lowest float and seed 0. "Reset" goes back to those (R10, R12) | Keeping the link (the draft's proposal): the owner wants that corner empty and sees no need for it. Keeping the lookup only to start a library pair at its card's float and seed: the owner sees no need for it either, and it costs the counts file and a finish data file before a swap can load (spec 030, Deviation 3) |
| Q6 | Swaps (owner's choice) | The float carries over, clamped; the seed resets to 0 (R13, R14) | Resetting the float too: a visitor comparing finishes at Battle-Scarred would have to set it again after each swap. Carrying the seed: a seed's look belongs to one finish and knife (Blue Gem 387 is a Karambit \| Case Hardened thing), so on another finish it is just a number. |
| Q7 | Vanilla | No knife panel button; choosing Vanilla closes the knife's panel (R1, R14) | A disabled button: something that can never work for this item |
| Q7 | Doppler and Gamma Doppler phases | Nothing special: each phase is a finish with its own range (0 to 0.08, so FN and MW chips) and seed. The Gamma Doppler phase groups (Diamond Gem, Cyanbit, Full Cyan, Full Lime) show as named patterns on their phase | A phase picker in the panel: the phase is already chosen in the picker, as a finish |
| Q8 | Sharing (owner's choice) | No link sharing, now or later: nothing in the address, a reload starts from the teaser. A screenshot of the view is a possible later spec | Float and seed in the address: it would also need the pair there, which the owner declined in spec 030, and the owner sees no need for sharing by link |
| Q9 | Weight | Everything in the playground's lazy chunk; `pattern-seeds.json` (about 2 KB, under 1 KB gzipped) imported only there (R19) | Adding the seeds to `viewer-items.json`: it is written by the catalog export, which doesn't read the groups file, and its tuple shape is tested |

**Seed 0.** The viewer draws a missing seed as 0, and spec 016 leaves a seedless combo's seed out so the card and the 3D view match. The panel shows 0 for it. A seed of 0 is still left out of the fields, so an untouched pair sends what a pair outside the library sends today (R15).

**How the window learns about float and seed.** Today a pair's target key is its finish slugs, which also key the visit's `cannotDraw`. That key stays the same, so a pair the viewer can't draw is marked the same whatever its float. `WindowBody` changes in two places only:

- `sameRequest` also compares the target's fields, so a float or seed change is a change;
- the caption compares the items' indexes, then the floats, then the seeds, then the agent, then the map, and the change loader takes its delay from the caption.

A card's window never changes fields, so its behaviour and tests are untouched.

`viewerItems.ts` gains `pairViewerCombo(pair, looks)`, where each side's look is `{ float: number | null, seed: number }`, and a helper that gives a finish's range and starting look. `PlaygroundWindow` keeps the look of each side next to the pair, applies R13 and R14 on a choice, and passes the panel the range, the look and the named seeds.

**Removing the library check and the link.** `src/viewer/library.ts` and its tests go. `PlaygroundWindow` builds a pair's target at once from `pairViewerCombo`, with no lookup and no "looking" state, and passes no `headerExtra`. `PairTarget.href` goes. After a failure, a pair shows its two finish pictures (the starting pair, the teaser) instead of a library combo's screenshot. `finishCombosQuery` and `comboCountsQuery` stay for the combos pages, and the combos pages keep scrolling to a card at `#<combo id>` (spec 030), since they are unchanged. The website README's "Combo playground" section loses its library bullet and gains the panel.

**Code layout.** `src/viewer/LookPanel.tsx` holds the panel and its controls. `src/viewer/wear.ts` holds the bands, chip values, clamping and rounding, as pure functions with unit tests. The sliders button goes into `Chooser` in `Picker.tsx`. The texts go in the panel's file, all in the playground's chunk.

**The slider.** A native `<input type="range">`, so keyboard, touch and screen readers work without new code. It is styled with Tailwind on a 44 px tall hit area on phones. `aria-valuetext` is "0.150, Field-Tested". The `change` event (fired on release for a pointer, on each key press for the keyboard) is debounced as R8 says. Pointer-up is tracked so keyboard and pointer can be told apart.

**Errors.** The viewer only keeps the scene for a refused map or agent. Any failed wear or pattern change goes through the existing failure path (spec 030, Deviation 4: a new attempt on the next change), now carrying the looks.

**No new package.** React, Tailwind and lucide's `SlidersHorizontal`, `Minus`, `Plus` and `Dices` icons, all already in the website's dependencies.

### Work outside the website

- **The API (in this spec).** `combo_api/patterns/export.py` gains a `render_seeds(groups)` and `export-website` writes and checks both files. pytest covers the shape and the check.
- **The viewer (separate, optional, not needed for this spec).** "Say whether the seed moves the paint's pattern." The viewer already has each kit's seed rolls. It could add, per item, a `patternVaries` boolean to `cs3d:loaded`'s `combo`: true when the kit's pattern offset or rotation rolls have a range, false otherwise. Wear and grunge placement move with every seed, so "barely" needs defining there, and checking against a few solid and anodized finishes. Version 2 events may gain fields, so older pages ignore it. With it, the site could dim the pattern row with "This finish looks about the same at every pattern" after the item is drawn. The change is to `docs/embed.md` and the embed, with a test there. Nothing in this spec waits for it.

## API / data model

New file `website/src/data/pattern-seeds.json`, written by `python -m combo_api.patterns export-website` (never by hand):

```json
{
  "knives": {
    "case-hardened": {
      "karambit": [["Gold Gem", 896], ["Blue Gem", 387], ["Blaze Pattern", 822]]
    },
    "marble-fade": {
      "karambit": [["Fire & Ice", 412], ["Piss & Ice", 769]]
    }
  }
}
```

The values above are today's `groups.json`'s. Finishes and types are by slug, groups in the file's order, names as in `groups.json`.

The viewer fields are unchanged in shape: `knife_float`, `knife_seed`, `gloves_float` and `gloves_seed` now carry the visitor's values (a seed of 0 left out). No API route, public data file or schema changes.

## Security

- S1. The playground sends the viewer only numbers inside the viewer's documented ranges: floats inside the finish's range and seeds that are whole numbers from 0 to 1000, whatever is typed.
- S2. Nothing about the visitor's float or seed is put in the address, stored in the browser or sent anywhere other than the viewer's iframe.
- S3. The 3D window's message rules (spec 018) apply unchanged.
- S4. The CSP, `_headers` and the Privacy Policy are unchanged: nothing new is loaded from any host, and the playground reads fewer of the site's own files than before.

## Acceptance criteria

1. Each choice button has its "Wear and pattern" button on its outer side, at least 44 px square at 375 px wide. The knife's is absent while the knife is Vanilla (Vitest).
2. The button opens the panel after the chooser row and before the controls, not inside the view's element. A second press, or Escape, closes it and leaves the focus on the button. Opening a picker closes the panel and the other way round. Opening the other side's panel switches to it (Vitest).
3. For Sport Gloves \| Hedge Maze the slider's min, max and step are 0.06, 0.8 and 0.001, and five chips show. For Karambit \| Fade, the chips are FN and MW only. For a 0.4 to 1 finish, WW and BS only. The chips set 0.065, 0.11, 0.265, 0.415 and 0.625 on gloves (Vitest, and unit tests of `wear.ts` for every range in the table of Context).
4. The readout shows "0.150 · Field-Tested" at 0.15, and the slider's `aria-valuetext` is "0.150, Field-Tested" (Vitest).
5. Releasing the slider sends exactly one `cs3d:load` to the same iframe with the new float, the other item's fields unchanged and the visitor's map and agent. Input events before the release send nothing. Three arrow presses send one load, 400 ms after the last (Vitest, fake timers).
6. The number field clamps 1500 to 1000 and −3 to 0, rounds 12.6 to 13, and returns an empty field to the current seed, on Enter and on blur. "+" pressed three times quickly sends one load with seed + 3. "Random" sends a whole number from 0 to 1000 other than the current one (Vitest).
7. Karambit \| Case Hardened shows the Case Hardened groups' chips for the Karambit with their seeds from `pattern-seeds.json`, and a tap sends that seed and marks the chip. Sport Gloves show no named patterns (Vitest).
8. A wear or pattern change shows "Loading the wear…" or "Loading the pattern…". The change loader is not shown at 599 ms and is shown at 600 ms. Swaps keep 250 ms (Vitest, fake timers; spec 031's tests unchanged).
9. While a wear change loads, a second change in the panel sends a new load, and only its fields are drawn. While a knife swap loads, the panel is disabled (Vitest).
10. With no panel used, the iframe address and every `cs3d:load` match spec 030's (the existing playground tests of addresses and loads pass unchanged). A seed of 0 is never sent (Vitest).
11. With the fake API serving a combo for a pair whose card has a float range and seeds, choosing that pair sends each finish's lowest float and no seed, at once. The playground makes no request for `/data/combo-counts.json` or any finish data file, from opening to several swaps. No "In the library" text, link to a card or rating shows, before or after a change; the row above the view has only Full screen and Close. "Reset" sends the lowest float and no seed (Vitest).
12. With gloves at 0.7, swapping to another glove finish sends 0.7 and no gloves seed. With the knife at 0.5 on Case Hardened (0 to 1), swapping to Fade sends 0.08. Choosing Vanilla sends no knife float or seed and closes the knife's panel (Vitest).
13. A wear change answered with a `cs3d:error` with `kept: false` shows the error strip. The next change opens a new iframe whose address carries the visitor's current floats and seeds (Vitest).
14. No float or seed ever appears in the page's address, and `localStorage`, `sessionStorage` and cookies are untouched (Vitest).
15. `uv run python -m combo_api.patterns export-website` writes `pattern-seeds.json` in the shape of API / data model, with every group's seeds. `--check` fails when it is out of date or missing (pytest). A website test fails if a finish or type in it is missing from `viewer-items.json`.
16. `npm run build` on this branch and on `main`: the main chunk grows by at most 0.1 KB gzipped and the playground's chunk by at most 4 KB, recorded in Implementation notes. `pattern-seeds.json` is only in the playground's chunk.
17. Every existing test passes, except the playground's tests of the library: `src/viewer/library.test.ts` is deleted, and the playground tests that expect a library pair's card values, rating or "In the library" link now expect the lowest-float rule and no link. The card window's and the combos pages' test files are unchanged.
18. Manual, against the hosted viewer, at 1440 × 900 and at 375 × 812 with phone emulation: the panel opens under the choices without covering the view and without sideways scroll, every control is at least 44 px tall on the phone, a slider drag with touch draws once on release, and the time of a wear and of a pattern change is recorded. On a real phone if one is at hand, otherwise noted as not checked.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 14 | Vitest in `website/` (`src/pages/Playground.test.tsx`, a new `src/viewer/LookPanel.test.tsx`, `src/viewer/wear.test.ts`, `src/viewer/viewerItems.test.ts`), with the fake API and the fake viewer |
| 15 | pytest in `api/tests/patterns/`; Vitest for the website's cross-check |
| 16 | `npm run build` on this branch and on `main`, comparing Vite's gzipped sizes |
| 17 | The whole Vitest suite; `git diff main --stat` on the card window's and combos pages' test files |
| 18 | Manual, on the dev server with the hosted viewer as `VITE_VIEWER_ORIGIN` |

Commands:

```bash
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
cd api && uv sync --locked && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run python -m combo_api.patterns export-website --check && uv run pytest tests/patterns
gitleaks git --no-banner --redact
```

## Open questions

None. On 3 December the owner accepted the draft's answers to Q1 to Q8, except Q5: the library check and its "In the library" link are removed altogether, so every pair starts at each finish's lowest float and seed 0. Sharing by link stays out for good; a screenshot of the view may come later. The answers are in Requirements and Design.

## Implementation notes

The build changed course after the owner tried it (Deviations, 7). There is no panel: each item has a float box and a pattern box beside its choice. Wear chips, "Random", named patterns and "Reset" are gone, and so is the API export of R18. The table maps each criterion to what covers it now, and says which parts were dropped.

### Criteria and tests

Website tests run with `npm test` in `website/`. `Playground.test.tsx` is `website/src/pages/Playground.test.tsx`; the others are in `website/src/viewer/`.

| # | Covered by |
| --- | --- |
| 1 | Replaced by Deviations, 7: `Playground.test.tsx:615` (each item's float box and pattern box beside its choice, toward the middle, each a box in the choices' look; none for a Vanilla knife; no sliders button), `:860` (44 px), `:655` (no pictures in the choices on a phone, Deviations, 6), `:643` (a Vanilla knife's two boxes, saying it has no wear or pattern) |
| 2 | Replaced by Deviations, 7: there is no panel to open; `:615` checks that none exists |
| 3 | `Playground.test.tsx:663` (Sport Gloves: 0.06, 0.8, 0.001; Fade: 0 and 0.08). Wear chips dropped (Deviations, 7) |
| 4 | `Playground.test.tsx:673`: the float shows under "Float" ("0.150"); its wear name is only in `aria-valuetext` ("0.150, Field-Tested"), not shown (Deviations, 7); `wear.test.ts:5`, `:25` |
| 5 | `Playground.test.tsx:682` (nothing during the drag, one load on release, same iframe, the other fields and the agent unchanged), `:705` (keys: one load 400 ms after the last) |
| 6 | `Playground.test.tsx:721` (1500, −3, 12.6, empty, not a number; Enter and blur), `:748` ("−" and "+", one load 300 ms after the last press); `wear.test.ts:33`, `:42`. "Random" dropped |
| 7 | Dropped with the named patterns (Deviations, 7); `:615` checks that none shows |
| 8 | `Playground.test.tsx:774` (see Deviations, 1) |
| 9 | `Playground.test.tsx:791` |
| 10 | `Playground.test.tsx:139`, `:187` (the starting pair's address), the existing swap and agent tests (`:255` to `:330`) unchanged in what they check; `:721` and `pair.test.ts:85` (a seed of 0 never sent) |
| 11 | `Playground.test.tsx:177` (no counts or finish file from opening to several swaps), `:330` (a published pair at its lowest float, no seed, link or rating), `:139`. "Reset" dropped |
| 12 | `Playground.test.tsx:810`; `pair.test.ts:78` |
| 13 | `Playground.test.tsx:836` |
| 14 | `Playground.test.tsx:850`, `:201` |
| 15 | Dropped with the named patterns: `git diff origin/main -- api` is empty, and `website/src/data/pattern-seeds.json` doesn't exist |
| 16 | Builds of `main` (`cf8ccfb`) and this branch, below |
| 17 | 522 tests pass. `git diff origin/main --stat` lists no test file of the card window, its controls or the combos pages. The playground's library tests changed as the criterion says, and `library.test.ts` is deleted with `library.ts` |
| 18 | Manual, 3 December (below) |

### Measurements

- **Chunks** (criterion 16), `npm run build`, gzipped as Vite reports it:
  - the main chunk: 138.83 kB on `main`, 138.80 kB here;
  - the playground's chunk: 6.00 kB on `main`, 7.10 kB here (+1.10 kB, under 4 kB);
  - the window's shared chunk: 16.78 kB on `main`, 16.96 kB here.
- **Change times** (criterion 18), on the dev server with the hosted viewer, in a headless desktop Chrome on a fast Mac, from the change to `cs3d:loaded`. These were measured with the panel; the controls send the same loads.
  - At 1440 × 900: gloves wear 0.18 and 0.26 s, gloves pattern 0.18 and 0.24 s; knife (Karambit \| Case Hardened) wear 0.35 s, pattern 0.39 and 0.40 s.
  - At 375 × 812 with phone emulation (same CPU): gloves 0.19 to 0.25 s, knife 0.34 to 0.42 s.

  All are under the loader's 600 ms, so on this machine no loader shows for a float or seed change.
- **Manual check** (criterion 18), 3 December, in the same headless Chrome, with Karambit \| Case Hardened so both items have controls. The choices and the four boxes fill the row under the view edge to edge at every size, each box 44 px tall:
  - **1920 × 1080:** one row: Gloves (208 px), its float box (400 px) and pattern box (144 px), the knife's boxes, then Knife.
  - **1536 × 900:** the same row, float boxes 208 px (sliders 130 px).
  - **1440 × 900 and 1024 × 768:** each choice takes half the row (528 and 320 px), with its float box and pattern box under it.
  - **375 × 812 with phone emulation:** the choices at half the row with their names in full. Under each, its float box, then its pattern box, each the choice's width.
  - No sideways scroll at any size, and no console errors.
  - With the panel, a drag sent one load on release, by mouse and by touch; the slider's handling is unchanged.
  - Not checked: a real phone, or the app's own browser window. The check ran in a separate headless Chrome with a throwaway profile.

### Deviations

1. **Criterion 8's check (3 December, needs the owner's agreement).** The criterion asks for the loader to be absent at 599 ms and present at 600 ms with fake timers. The delay is a CSS animation delay, as spec 031 built it for 250 ms, and jsdom runs no CSS. So the test checks the loader's animation class (`600ms` for wear and pattern, `250ms` for a swap), as spec 031's tests do.
2. **"From 768 px wide"** uses the window's `roomy` variant (768 px wide and 500 px tall), like the rest of the window. The boxes share the choices' row from Tailwind's `2xl` (1536 px wide).
3. **Removed with the library check:** `library.ts` and its tests, and two pieces only it used: `Standby` (the view's picture while a pair was looked up) and the shell's `headerExtra` slot.
4. **The map in criterion 5.** The viewer offers only Vertigo, so the test keeps the visitor's agent. The map goes through the same request as the agent.
5. **Fixed while building:** the panel's named patterns wrapped instead of being cut off, and on a phone its rows were reflowed to fit. This doesn't apply any more: the panel is gone (7).
6. **No finish pictures in the choice buttons on a phone (3 December, owner's choice).** Below 768 px wide (`roomy`), the choice buttons show only the type and finish names ("Sport Gloves", "Hedge Maze"). From 768 px they keep their pictures.
7. **No panel (3 December, owner's choice, after trying it).** The owner didn't want a panel to open. Instead, each item has two boxes in the choice buttons' look (gray, rounded, 44 px tall, a small label over the value), beside its choice, toward the middle (`LookControls.tsx`):
   - a float box: a slider over the finish's range, with "Float" over the value;
   - a pattern box: "−", the seed field with "Pattern" over it, and "+".

   A Vanilla knife gets the same two boxes at the same widths, dimmed, with no controls: "Float" over "No wear on Vanilla" and "Pattern" over "None". The row keeps its shape, and the gloves' boxes don't stretch across the knife's share (owner's request, the same day). The choices and boxes fill the width under the view:
   - from 1536 px wide, in one row: Gloves, its boxes, the knife's boxes, Knife. The float boxes stretch, and the choice buttons are 208 px;
   - below that, each choice takes half the row, with its boxes under it, side by side where they fit and stacked on a phone.

   This replaces R1 and R2 (the sliders button and the panel) and R3 (the panel's rows). Dropped with them:
   - the wear chips (R3, R4);
   - the wear name beside the float, now only in the slider's `aria-valuetext` (R3);
   - "Random" (R6);
   - the named patterns (R7) and their export (R18). The API is unchanged against `main`;
   - "Reset" (R10).

   R6's "−" and "+", R8's rules, R9, and R11 to R17 stand. (A first version, the same day, also left out "−" and "+" and the boxes; the owner had them put back.)

### Follow-ups

- The API's database-backed tests weren't run locally. CI runs the full API suite.
- A check on a real phone.
- With the choice buttons back to half the row on a phone, the finish pictures (Deviations, 6) could return there. That is the owner's call.
## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
