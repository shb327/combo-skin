# 033: Live float and pattern in the playground

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website, with a part in the viewer's repository ([cs2-combo-viewer](https://github.com/shb327/cs2-combo-viewer))
**Branch:** 033-playground-live-look (website); `live-look` in the viewer's repository

## Summary

The playground's float and pattern boxes (spec 032) redraw through a full `cs3d:load` of the combo: about 0.4 s on a fast Mac and 1 to 1.5 s on a throttled phone, with the frame frozen and then thawed. This spec adds a viewer command, `cs3d:setLook`, that changes only the float and seed of the combo on screen through the viewer's own setters, with no files, no item build and no frozen frame. The playground uses it on every slider move and every "−" or "+", so the knife and gloves change while the visitor drags, with no loader. An embed that doesn't offer the command gets today's behaviour unchanged.

## Goals and non-goals

**Goals**

- A float or seed change shows in the next frame or two, during a drag as well as after it, with no loader, no freeze and no file read.
- One new, opt-in command in the embed contract, listed in `cs3d:ready`'s `features`, documented in the viewer's `docs/embed.md`.
- The site works with the hosted viewer before and after the viewer ships, falling back to spec 032's loads.
- Screenshots, the card's window and the combos pages are untouched.

**Non-goals**

- Making a gloves change cheaper on the GPU (a smaller composite while dragging, for example). Measured below; a possible later viewer change.
- Typing an exact float, wear chips, named patterns, "Random" or "Reset" (dropped in spec 032, Deviations 7).
- Any change to swaps, maps, agents, the picker, the layout of the boxes, the address, the API, the data files or the publish.

## Context

**The playground today** (specs 030 to 032, merged).

- `website/src/viewer/LookControls.tsx`: each item's float box (a native range input over the finish's range, step 0.001) and pattern box ("−", the seed field, "+"). A drag only moves the slider and its number; the change is sent on pointer-up. Keys on the slider send 400 ms after the last press, "−" and "+" 300 ms after the last, the seed field on Enter or blur.
- `website/src/viewer/PlaygroundWindow.tsx`: keeps the pair and each side's look (`Look`, `Looks` in `viewerItems.ts`). `changeLook` builds a new target (`pairViewerCombo(pair, looks)`) and calls `BodyHandle.show`, the same path as a swap. Controls are usable while their own change loads (spec 032, R9).
- `website/src/viewer/ViewerWindow.tsx`, `WindowBody`: `change(next)` sends `cs3d:load` and marks it pending. `sameRequest` compares the target's key, its eight fields, the map and the agent. `changeText` gives "Loading the wear…" or "Loading the pattern…" for a float- or seed-only change, and `ChangeLoader` shows them from 600 ms (250 ms for anything else). While anything is pending, the choices and actions are disabled.
- `website/src/viewer/ComboViewer.tsx`: the iframe, `cs3d:load` and the actions; it reads only the current load's events (by `id`), plus the handshake's.
- `website/src/viewer/messages.ts` reads the events; `features.ts` reads `cs3d:ready`'s `features` (`attack`, `map`, `agents`, `input`, `keys`, `first-frame`). `wear.ts` keeps floats on 0.001 inside the range and seeds whole from 0 to 1000. `pair.ts` and `viewerItems.ts` build the fields; a seed of 0 is left out of `cs3d:load`.
- Tests: `website/src/pages/Playground.test.tsx` and the fake viewer in `website/src/test/viewer.ts`.
- Chunks on `main` (`npm run build`, gzipped): main 138.80 kB, the playground's 7.10 kB, the window's 16.96 kB.

**The viewer** (its repository, `main`).

- `viewer/src/lib/viewer/skin-viewer.ts`, `SkinViewer`: `setFloat(f)`, `setSeed(seed)` and `setViewmodel({ gloveFloat, gloveSeed })` change a loaded combo's look without loading anything. As written they touch both items: `setFloat` also sets the gloves' float again (from the viewmodel), `setSeed` re-rolls the gloves too, and `setViewmodel` calls both. A knife finish redraws its composite at once, in the call (`WeaponFinish.setFloat` / `setSeedNumber`, `materials/weapon.ts`); a glove finish marks itself dirty and redraws on the next frame (`update`, in `tick`).
- The composites: the knife's is two 2048 × 2048 passes (`materials/composite.ts`). Each glove hand runs the game's shader into four 2048 × 2048 half-float targets, then a resolve with mipmaps (`GloveTargets`, `materials/glove-shared.ts`).
- `viewer/src/lib/embed/combo-runner.ts`, `ComboRunner`: `load(scene)` calls `show`, which fetches the item and kit data, builds the first-person scene (`loadFirstPerson`), then sets the float and seed. It keeps `current` (rebuilt after a lost context) and `drawn` (put back after a failed agent or map change, `kept: true`).
- `viewer/src/pages/combo-page.tsx`: reads commands (`combo-protocol.ts`), checks each `cs3d:load` with `resolveCombo` (`combo.ts`: float inside the finish's range, up to 0.0001 outside drawn at the end, seeds whole from 0 to 1000), freezes the last frame over the view during a load and thaws it over 400 ms after. `cs3d:state` reports `status`, `combo` and `loadId`. `COMBO_FEATURES` in `combo.ts` is what `cs3d:ready` lists.
- Tests: `node --test` over `viewer/test/*.test.mjs` (pure functions, the TypeScript imported directly); a test host page in `viewer/test/host/`. `docs/embed.md` is the contract.
- The viewer is built and deployed to its host by hand, apart from the site. The screenshot worker uses its own build with `capture=1`; its `RENDER_REVISION` and the API's follow the look of screenshots.

### Where the time goes (measured 4 December)

On this project's development Mac (Apple silicon), in a throwaway headless Chrome driven over its debugging protocol, against the hosted viewer's current release. The viewer was opened on its own page with `debug=1`, so its runner could be timed from inside; the site's dev server framed the same viewer for the end-to-end figures. The combo: Sport Gloves | Hedge Maze with Karambit | Case Hardened. "Phone" is a 375 × 812 viewport at pixel ratio 3 (the view drawn at 720 × 960) with Chrome's CPU throttling at 6×, applied to the page and to the viewer's frame. CPU throttling doesn't slow the GPU, so the phone figures understate anything the GPU does. Three rounds of each.

**A change through `cs3d:load`, as today:**

| Change | Mac (view 2240 × 1260) | Phone, 6× CPU |
| --- | --- | --- |
| Knife float or seed, viewer alone, request to `cs3d:loaded` | 0.39 to 0.53 s | 1.01 to 1.16 s |
| Gloves float or seed, viewer alone | 0.38 to 0.54 s | 1.20 to 1.77 s |
| In the playground, slider released to `cs3d:loaded` | 0.40 to 0.51 s | 1.06 to 1.46 s |
| In the playground, "+" pressed three times, last press to `cs3d:loaded` | 0.69 to 0.77 s | 1.54 to 1.73 s |

What one float-only change does on the Mac:

| Part | Time | Notes |
| --- | --- | --- |
| Files | 12 files, all from the browser's disk cache | No network |
| Building the item, up to the knife's composite | 130 to 220 ms | The item and kit data, the models parsed, the materials made (6×: 0.73 to 1.44 s for the whole build) |
| Texture uploads | 280 to 340 ms in all (46 uploads) | Inside the next two rows: every change uploads the textures again |
| The knife's composite, first draw | 160 to 195 ms | A new composite per load, its inputs uploaded (6×: 0.27 to 0.54 s) |
| The first frame | 73 to 145 ms | The rest of the uploads, the gloves' composites (about 40 ms), new materials |
| Shaders | 13 programs compiled and linked again | Under 2 ms of waiting here: the driver keeps compiled programs. A phone's driver may not |
| Waiting for the frame | about 35 ms | Two frames (`first-frame`) |

After `cs3d:loaded` the page's frozen frame fades for 400 ms. On the phone, spec 032's loader (from 600 ms) shows on every change.

**The setters alone** (called from inside the viewer; "shown" is from the call until two frames are drawn; no change at all takes 35 ms on the Mac and 77 to 80 ms on the phone):

| Call | Call itself | Shown, Mac | Shown, phone 6× |
| --- | --- | --- | --- |
| The knife's finish only (`WeaponFinish.setFloat`) | 0.1 to 0.3 ms (6×: 1.5 to 2.1 ms) | 35 ms: no cost seen | 78 to 82 ms: no cost seen |
| The gloves' finishes only | under 0.1 ms | 65 to 68 ms: the next frame takes 47 to 50 ms instead of 8 ms | 122 to 135 ms |
| `setFloat`, `setSeed` or `setViewmodel` as written | 0.1 to 0.3 ms (6×: 1.1 to 2.6 ms) | 66 to 78 ms, because each one redraws the gloves too | 118 to 138 ms |

A drag, one change per frame for 90 frames (frame intervals; idle is 16.7 ms on the Mac and about 33 ms on the throttled phone, which is already CPU-bound):

| Drag | Mac | Phone 6× |
| --- | --- | --- |
| Knife float, the knife's finish only | 16.7 ms every frame | same as idle |
| Gloves float, the gloves only, every frame | median 33 ms, worst 133 ms | same as idle |
| Gloves float, the gloves only, every third frame | 16.7 ms every frame | same as idle |
| Any of the setters as written | median 33 ms, worst 50 to 150 ms | median 33 to 50 ms |

The site's own work per slider input during a drag (spec 032's controls, which re-render only the boxes): about 1 ms of script on the Mac, 4 to 6 ms at 6×.

**What's left that can't be made instant.** A knife change costs nothing visible here. A gloves change costs one redraw of both hands' composites, about 40 ms of GPU on this Mac. A phone's GPU is several times slower, and none of these figures measure it, so a gloves drag on a phone may run at a few updates a second rather than 60. There is always one frame between a change and the frame that shows it. Everything else in a load goes: files, the build, the uploads, the new knife composite, the frozen frame.

## Requirements

### The viewer (built separately, in the viewer's repository)

- R1. `cs3d:ready` lists a new feature, `look`, once `cs3d:setLook` works. The protocol version stays 2. A page that never sends the command sees no change.
- R2. `cs3d:setLook { id, look }` changes the float and seed of the combo being shown. `look` holds any of `knife_float`, `knife_seed`, `gloves_float`, `gloves_seed` (numbers, or strings as in `cs3d:load`); each one left out keeps its value. A seed may be sent as `0`. The new values are checked as a `cs3d:load` of the current combo with them would be: the same ranges, the same 0.0001 tolerance at a range's end.
- R3. The command is refused with `cs3d:error`, `code: 'bad-params'`, nothing changed and `kept: true`, when `look` is missing or empty, holds any other key, or a value is out of range or not a number, or when the knife is Vanilla and `look` holds a knife field, or when the page has `capture=1`. With nothing asked yet (no combo in the URL and no `cs3d:load`) it is refused with `kept: false`.
- R4. With a combo drawn and nothing loading, the change is applied without loading anything, without the frozen frame and without `cs3d:progress`. A knife field touches only the knife's finishes, and a gloves field only the gloves' finishes and the first-person viewmodel's glove float and seed. Several commands in one frame are applied once, with the latest value of each field.
- R5. Once a frame with the new look has been drawn, the embed posts `cs3d:lookDrawn { id, combo, ms }`: the command's id, the combo as now drawn (as in `cs3d:loaded`), and the time since the command came. A newer `cs3d:setLook` or `cs3d:load` supersedes a command whose frame hasn't been drawn yet, which then gets no event.
- R6. While a load is in progress (a `cs3d:load`, a `cs3d:setView` or a rebuild after a lost context), the command is applied to that load: it draws the new look, its `cs3d:loaded` echoes it, and the command gets no event of its own.
- R7. Everything that draws the combo again uses the current look, not the last loaded one: a rebuild after a lost context, `cs3d:setView`, and the scene put back after a failed agent or map change (`kept: true`). A `cs3d:load` whose items, floats and seeds match the current look counts as the same combo for `kept`.
- R8. `cs3d:state` afterwards reports the current look in `combo`. Its `loadId` stays the last `cs3d:load`'s id (null for the URL's), and the events of a rebuild keep carrying that id, as today.
- R9. With `capture=1` nothing changes: the command is refused (R3) and every screenshot is byte-identical to `main`'s. `RENDER_REVISION` stays as it is.
- R10. `docs/embed.md` describes the command, the event, the feature and the rules above, with an example. The test host gets a float slider and a seed field per item that send `cs3d:setLook`.

### The website

- R11. The playground uses live changes only when the viewer's `cs3d:ready` lists `look`. Otherwise everything in spec 032 stays exactly as it is: its loads, debounces, loader and captions.
- R12. With `look`, a float or seed change is sent with `cs3d:setLook` in the same iframe, never with `cs3d:load`:
  - while dragging the slider, on every input (pointer or touch);
  - each slider key press (arrows, Page Up and Down, Home and End), at once;
  - each press of "−" or "+", at once;
  - the seed field on Enter or blur, if the value changed, as today.

  Changes go out one at a time: a command is in flight until its `cs3d:lookDrawn` or `cs3d:error` arrives (or any `cs3d:loaded` or `cs3d:error`), and meanwhile only the latest value is kept and sent next. The final value is always sent. A change equal to what is drawn or in flight sends nothing.
- R13. A live change shows no loader, no caption and no frozen frame, and disables nothing: the choices, the boxes and the actions stay usable. "Loading the wear…" and "Loading the pattern…" are only used with an embed without `look`.
- R14. A swap, an agent or map change, "Try again" and a new attempt after a failure all carry the looks last shown. An agent or map change after live changes keeps the view as for any agent change (`kept`).
- R15. If a `cs3d:setLook` is refused, or gets no answer within 2 s, the playground sends one `cs3d:load` with the current looks, as spec 032 does (its loader and failure handling included).
- R16. A drag re-renders only the dragged item's boxes on each input; the playground's looks are updated when the drag ends, and at once for keys, "−", "+" and the seed field. The page's script per drag input stays under 2 ms on a desktop and under 8 ms at 6× CPU throttling.
- R17. While a rebuild after a lost context loads, the boxes are disabled as today (the view is loading), and the rebuilt view shows the looks last shown (R7).
- R18. The address, storage and everything sent elsewhere are unchanged: no float or seed in the address, nothing stored (spec 032, R16). The card's window and the combos pages never send `cs3d:setLook`.
- R19. The main chunk grows by at most 0.1 KB gzipped and the playground's and window's chunks by at most 2 KB together. Nothing new is requested from the network.
- R20. Holding "−" or "+" down (a mouse button, a finger or a pen) keeps stepping the seed: one step on press, then, after 400 ms, one step every 80 ms until it is let go, the pointer is cancelled, or the seed reaches 0 or 1000. A short press is still one step, and a click from the keyboard is one step. Each step is sent as R12 says with `look` (live, one at a time), and as spec 032 says without it (one load 300 ms after the last step). A long press on a phone opens no menu and selects no text. (Added at the owner's request, 4 December, after trying the build.)

## Design

The questions from the brief, each with a proposal and its reasoning. **Owner's call** marks the ones the owner settled; on 4 December the owner approved every proposal as written. The rest follow from the measurements.

| # | Decision | Proposed | Alternatives rejected, and why |
| --- | --- | --- | --- |
| Q1 | Where the time goes | See Context. Nothing in a load is needed for a float or seed: the files are cached but the item is built again, every texture uploaded again and a new knife composite made. The setters skip all of it | Speeding up `cs3d:load` for look-only changes (keep the built item, skip uploads): it would still freeze and thaw the frame and post `progress`, and keeps the page's load machinery in the path of every drag |
| Q2 | The command (owner's call: its name and shape) | `cs3d:setLook { id, look: { knife_float?, knife_seed?, gloves_float?, gloves_seed? } }`, feature `look`. The keys are the combo's own, so the page sends the fields it already builds and the embed checks them with `resolveCombo` | Per-item objects (`knife: { float, seed }`): a second naming for the same values. The whole combo each time: the embed would have to tell a look change from a swap, which `cs3d:load` already does |
| Q2 | The reply (owner's call) | A new event, `cs3d:lookDrawn`, after the frame is drawn (R5) | Reusing `cs3d:loaded`: pages treat it as "a combo has loaded" (the window ends its loader on it and reports its first one as a 3D open); 60 of them a second would blur that. No reply: the page couldn't pace itself (R12) or tell a lost command |
| Q2 | When the reply comes | After one drawn frame with the change, not two | `first-frame`'s two frames are there so that a new scene is surely presented; a look change is in place in the next frame. Two frames would halve the rate a drag can be drawn |
| Q2 | Errors | `bad-params` with `kept: true` for anything wrong with the command (R3), so a page bug never clears the view | A new error code: older pages map unknown codes to "couldn't load", and nothing here is a load |
| Q2 | Rules with a load | Folded into a load in progress (R6), superseded by a newer command (R5); messages arrive in order, so a swap sent after a look always wins | Refusing during a load: a rebuild after a lost context can start between two moves of a drag, and the page would show an error for nothing |
| Q2 | `cs3d:state` | The current look in `combo`, `loadId` unchanged (R8) | A new `loadId` per look: the site's frame reads a rebuild's events by the last load's id, and that would need to change too |
| Q3 | Sending during a drag | On every input, one in flight at a time, latest value next (R12). The page never sends faster than the viewer draws, on any device, with no timer to tune | Once per animation frame on the page: a slow viewer would still be sent 60 a second and drop most. A fixed rate: too slow on a fast Mac, too fast on a slow phone |
| Q3 | Keys, "−", "+" and the typed seed | Keys and steppers at once; R8's 400 ms and 300 ms debounces go with `look` (they stay for older embeds). The seed field still on Enter or blur | Live typing: "387" would draw seeds 3, 38 and 387, three unrelated patterns |
| Q3 | Weak phones (owner's call) | No fallback to on-release. Measured at 6× CPU, a live drag runs as fast as the idle view; the unknown is a phone's GPU on a gloves drag, which the one-in-flight rule turns into fewer updates, never a backlog. Checked on a real phone before release (criterion 15) | Detecting slow devices and sending on release: a guess about the device, and a gloves drag at 3 updates a second is still more alive than one 1.5 s load after letting go |
| Q4 | The loader | None for a live change (R13). Nothing still needs one: the slider and number move at once, and the view follows within a frame on the Mac. "Loading the wear…" and "Loading the pattern…" stay only for an older embed | Keeping a slow-change loader for gloves on a phone: it would flash during drags, the very thing this spec removes |
| Q5 | Older embeds | The `features` check (R11): without `look`, spec 032 unchanged. A viewer rolled back makes the site fall back by itself | A version check: the feature list is how version 2 is read already |
| Q5 | Release order (owner's call) | The viewer first: merge and deploy it, check `cs3d:ready` lists `look` on the hosted viewer and the capture check passes, then merge the site. The site is safe in either order, but this lets its live path be checked against the real viewer before merge | The site first: it would work, but its live path would only be tested against the fake viewer until the viewer ships |
| Q6 | The viewer's setters | Per item (R4): knife fields only through the knife's finishes, gloves only through the gloves' and the viewmodel. As written, every setter redraws the gloves (40 ms a frame on this Mac) | Calling `setFloat`, `setSeed` and `setViewmodel` as they are: a knife drag at 30 frames a second instead of 60, for nothing |
| Q6 | First person and orbit | First person: the gloves' look goes through the viewmodel, as `show` does. Orbit (knife alone): knife fields apply at once; gloves fields are stored and drawn on the next `cs3d:setView`. The site uses only first person | — |
| Q6 | Vanilla knife | Knife fields refused (R3); the site never sends them (spec 032 shows no knife controls) | Ignoring them: a page bug would go unseen |
| Q6 | Swaps and agent changes after live changes | The site's next `cs3d:load` carries the looks last shown (R14), and the embed counts it as the same combo for `kept` because its scene holds the current look (R7) | — |
| Q6 | Lost GPU context | The runner's `current` and `drawn` scenes are updated by every look (R7), so the rebuild draws what was on screen | — |
| Q7 | Screenshots | Refused with `capture=1` (R3, R9); the load path itself is not changed, so the capture check is byte-identical PNGs as in the viewer's phase 6 | Allowing it: nothing uses it, and it would add a path to the screenshot mode |
| Q8 | Weight | The new code in the window's and the playground's chunks; `features.ts` and `messages.ts` are already there (R19) | — |

**Paths in the site.** `ComboViewer` gains `setLook(fields)` and an `onLookDrawn` handler, and keeps the one-in-flight queue and its 2 s limit itself, so `WindowBody` only sees "drawn". `cs3d:setLook` ids are kept apart from the load id, so a rebuild's events are read as today. `BodyHandle` gains `look(target)`: when the new target differs from the request drawn or asked only in its floats and seeds and the viewer has `look`, it calls `setLook` and records the request as drawn without a pending state; otherwise it falls through to `show`. `LookControls` gets a live callback for drags that goes straight to the window's handle, and its `onChange` (the playground's state) once the drag ends, so a drag doesn't re-render the window (R16). `changeLook` in `PlaygroundWindow` keeps updating `looks` and the target, so swaps and new attempts carry them (R14).

**Paths in the viewer.** `combo.ts` gains a pure `mergeLook(input, look)` that returns the combo input with the look applied, or a `bad-params` error for a key it doesn't know, and the page checks the result with `resolveCombo`. `ComboRunner` gains `setLook(resolved)`: it updates `current` and `drawn`, keeps the latest values until the next frame, then applies the knife's to its finishes (each composite redrawn once) and the gloves' to theirs and the viewmodel, and resolves once that frame is drawn. While a load or rebuild is running, `show` reads the float and seed from `current` when it sets them, so a look that came during the build is drawn. `combo-page.tsx` handles the command, updates its `Shown` combo, and posts `cs3d:lookDrawn`.

**No new package**, in either repository.

### The viewer's part, built on its own

A branch `live-look` in the viewer's repository, one pull request:

1. `combo.ts`: `look` in `COMBO_FEATURES`; `mergeLook`. `combo-protocol.ts`: the command and the event in the types and in `COMMANDS`.
2. `combo-runner.ts`, `skin-viewer.ts` (per-item helpers next to `setFloat` and `setSeed`, which stay as they are for the viewer's own pages), `combo-page.tsx`.
3. Tests: `viewer/test/embed-look.test.mjs` for `mergeLook` and the checks (criteria 1 and 2). The rest is checked in the browser with the test host (criteria 3 to 7).
4. `docs/embed.md`: the command and event rows, `look` in "Version 2", a "Live look" section with the rules (R2 to R8) and an example, and the error table's note. The test host's controls.
5. Build, deploy by hand as usual, then check on the hosted viewer that `cs3d:ready` lists `look`.

## API / data model

No API, data file or schema changes. The embed contract gains (viewer's `docs/embed.md`):

```js
// page → viewer: any of the four fields; left out, unchanged
{ type: 'cs3d:setLook', id: 'l7', look: { knife_float: 0.153, gloves_seed: 0 } }

// viewer → page, once a frame with it is drawn
{ type: 'cs3d:lookDrawn', id: 'l7', ms: 18,
  combo: { knife: 507, knife_paint: 44, knife_float: 0.153, knife_seed: 0,
           gloves: 5030, gloves_paint: 10038, gloves_float: 0.06, gloves_seed: 0, agent: 5404 } }

// refused: nothing changed, the view stays
{ type: 'cs3d:error', id: 'l8', code: 'bad-params', message: 'knife_float 0.9 is outside Karambit | Fade\'s range (0 to 0.08).', retryable: false, kept: true }
```

`cs3d:ready`'s `features` gains `'look'`.

## Security

- S1. The embed accepts `cs3d:setLook` under the same rules as every command: allowed origins only, from its parent only, and it posts only to its parent's origin.
- S2. Every value is checked as a `cs3d:load`'s would be; anything else is refused without changing the view.
- S3. The site sends `cs3d:setLook` only to the viewer's origin and reads `cs3d:lookDrawn` only from its iframe, as for every message (spec 018).
- S4. The site's CSP, `_headers` and Privacy Policy are unchanged: nothing new is loaded or sent anywhere.

## Acceptance criteria

**The viewer** (in its repository):

1. `mergeLook` applies any subset of the four fields, keeps the others, and refuses an empty or missing `look`, an unknown key and a non-number with `bad-params`; `resolveCombo` on the result refuses a float outside the range by more than 0.0001 and a seed outside 0 to 1000 (`node --test`).
2. `cs3d:ready`'s `features` includes `look`, and the protocol version is 2 (`node --test` on `COMBO_FEATURES`; the test host).
3. In the test host with `debug=1`: a knife float `cs3d:setLook` is answered by one `cs3d:lookDrawn` with the new float in `combo`, with no `cs3d:progress` and no frozen frame; the gloves' composites are not redrawn for it, and the knife's composite is not redrawn for a gloves change (counted through the runner).
4. Ten `cs3d:setLook` posted in one task are applied in one frame, and only the last gets `cs3d:lookDrawn`. A `cs3d:load` sent right after a `cs3d:setLook` supersedes it: no `cs3d:lookDrawn` for it.
5. A refused command (each case of R3) gets `bad-params` with `kept: true` (`kept: false` with nothing asked), and the view and `cs3d:state` are unchanged.
6. After a `cs3d:setLook`, `cs3d:loseContext` rebuilds the view and the `cs3d:loaded` that follows echoes the new look; `cs3d:state` reports it with the last load's `loadId`; a `cs3d:setView` round trip keeps it; an unknown agent after it is `kept: true` and the new look stays on screen.
7. With `capture=1`, the four test combos of the viewer's phase 6 give byte-identical PNGs on `main` and on `live-look`, and `cs3d:setLook` is refused.
8. `npm run typecheck`, `npm test` and `npm run build` pass in `viewer/`. `docs/embed.md` has the command, the event, the feature, the rules and an example.

**The website:**

9. With a fake viewer that doesn't list `look`, the existing playground tests pass unchanged: one `cs3d:load` on release, the 400 ms and 300 ms debounces, and the 600 ms loader with its captions (Vitest).
10. With `look`: pointer down on the gloves' slider and five inputs send `cs3d:setLook` with `gloves_float` only, one in flight: the first at once, the next only after the fake viewer answers, carrying the latest value. Release sends the final value if it wasn't sent yet. No `cs3d:load` is sent, and no change loader or caption shows (Vitest).
11. With `look`: three arrow presses send three commands, paced by the answers; three "+" presses end with the seed + 3 drawn; a seed of 0 is sent as `0`; the seed field sends on Enter and blur only (Vitest).
12. With `look`: while a live change is in flight, the choices, the boxes and the actions stay enabled. A knife swap after live changes sends a `cs3d:load` with the current gloves float and seed; an agent change after them does too (Vitest).
13. With `look`: a `cs3d:error` with `kept: true` for a `cs3d:setLook`, and no answer within 2 s, each lead to one `cs3d:load` with the current looks (Vitest, fake timers).
14. No float or seed appears in the address, storage is untouched, and the card window's and combos pages' test files are unchanged (Vitest; `git diff main --stat`).
15. Manual, on the dev server framing the hosted viewer once it lists `look`, at 1440 × 900 and at 375 × 812 with phone emulation: a knife and a gloves drag redraw while dragging, with no loader; the page's script per drag input, read from Chrome's performance metrics, is under 2 ms, and under 8 ms with 6× CPU throttling; a swap after a drag shows the dragged float. On a real phone if one is at hand, with how a gloves drag feels written down; otherwise noted as not checked.
16. `npm run build` on this branch and on `main`: the main chunk grows by at most 0.1 KB gzipped, the playground's and window's chunks by at most 2 KB together, recorded in Implementation notes.
17. Every existing website test passes, apart from the playground tests this spec changes, which are named in Implementation notes.
18. Holding "+" steps the seed once at once, again at 400 ms, then every 80 ms, and stops on release, on cancel and at 1000; holding "−" stops at 0. A short press and a keyboard click are one step each, with no extra step from the click that ends a press. With `look` the steps go live; without it one `cs3d:load` follows 300 ms after the last. The buttons cancel the context menu and can't be selected (Vitest, fake timers).

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1, 2 | `node --test` in `viewer/` (`test/embed-look.test.mjs`) |
| 3 to 6 | The viewer's test host with `debug=1`, by hand or by a script kept out of the repository, results in the viewer's pull request |
| 7 | `capture=1` on `main` and on `live-look`, comparing the PNGs' bytes |
| 8 | The viewer's commands below; reading `docs/embed.md` |
| 9 to 14 | Vitest in `website/` (`src/pages/Playground.test.tsx`, `src/viewer/features.test.ts`, `src/viewer/messages.test.ts`), with the fake viewer in `src/test/viewer.ts` gaining `look` and `cs3d:setLook` |
| 15 | Manual, as written |
| 16 | `npm run build` on both, Vite's gzipped sizes |
| 17 | The whole Vitest suite |
| 18 | Vitest in `website/` (`src/pages/Playground.test.tsx`), fake timers; by hand in the running playground |

Commands:

```bash
cd viewer && npm ci && npm run typecheck && npm test && npm run build
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
gitleaks git --no-banner --redact
```

## Open questions

None. On 4 December the owner approved the draft's proposals for every owner's call: `cs3d:setLook { id, look }` with the combo's own field names, answered by a new `cs3d:lookDrawn` event, feature `look` (Q2); no fallback to on-release on weak phones, looked at again after a real-phone check (Q3); "Loading the wear…" and "Loading the pattern…" kept only for an embed without `look` (Q4); the viewer released first, then the site (Q5).

## Implementation notes

Built on 4 December: the viewer's part on `live-look` in the viewer's repository (4 commits), the website's on this branch. Nothing is pushed; the viewer isn't deployed yet.

### Criteria and checks

Website tests run with `npm test` in `website/`; `Playground.test.tsx` is `website/src/pages/Playground.test.tsx`. Viewer tests run with `npm test` in `viewer/` of the viewer's repository. The browser checks (3 to 7) ran from a script kept out of both repositories, on a production build of `live-look` with the hosted assets; their list is in the viewer's `docs/roadmap.md` ("Live look").

| # | Covered by |
| --- | --- |
| 1 | `viewer/test/embed-look.test.mjs:10` to `:64` (`mergeLook`, `checkLook`, `lookChanges`, `sameFinishes`). The range checks on the merged combo are in the browser check (5), see Deviations, 1 |
| 2 | `embed-look.test.mjs:72`, `:78`; the test host shows "features: …, look" |
| 3 | Browser check: one `cs3d:lookDrawn` with the new float, no `progress`, `loaded` or frozen frame; a knife change draws the knife's composite once and no glove composite, a gloves change both hands once and no knife composite |
| 4 | Browser check: ten looks in one task drawn once, only the last answered; a `cs3d:load` right after a look supersedes it |
| 5 | Browser check: every case of R3 refused with `bad-params` (`kept: true`; `kept: false` with nothing asked) and the state unchanged; a float 0.00005 past the range drawn at its end |
| 6 | Browser check: state with the look and the last load's `loadId`; a lost context rebuilt with the look (one sent during the rebuild included); a `setView` round trip; an unknown agent after looks kept, with the look on screen |
| 7 | `capture=1` on `main` and on `live-look`, the four phase 6 combos: byte-identical PNGs (and on a second run); `cs3d:setLook` refused there |
| 8 | `npm run typecheck`, `npm test` (67 tests) and `npm run build` pass in `viewer/`; `docs/embed.md` ("Live look") |
| 9 | The `float and pattern` tests, `Playground.test.tsx:614` to `:882`, unchanged: their fake viewer doesn't list `look` |
| 10 | `Playground.test.tsx:900` |
| 11 | `Playground.test.tsx:939`, `:976` |
| 12 | `Playground.test.tsx:988` |
| 13 | `Playground.test.tsx:1014`; `:1035` (a rebuild after a lost context is waited for, not loaded again) |
| 14 | `Playground.test.tsx:1057`, `:857`; `git diff origin/main --stat` lists no test file of the card window or the combos pages |
| 15 | Manual, below, against the local build of `live-look` (Deviations, 2) |
| 16 | Builds, below |
| 17 | 534 tests pass; no existing test changed (the fake viewer and the features and messages tests only gained cases) |
| 18 | `Playground.test.tsx:871` (held without `look`: one load after letting go), `:1015` (held live: the repeats, cancel, a short press and a keyboard click, the ends, only the main button), `:1071` (no menu, no selection); by hand below |

Also: `features.test.ts:41` (`look` read from `cs3d:ready`), `messages.test.ts:69` (`cs3d:lookDrawn`).

### Measurements

- **Chunks** (criterion 16), `npm run build`, gzipped: the main chunk 138.80 kB on `main` and here (+0), its styles 9.38 kB → 9.36 kB (the long press's utilities added, the teaser's gradient utilities gone); the main chunk's script 138.80 kB → 138.77 kB; the playground's 7.10 kB → 7.42 kB; the window's 16.96 kB → 17.42 kB. Together +0.78 kB, under 2 KB.
- **Manual check** (criterion 15), on the dev server framing a production build of `live-look` (hosted assets), in a headless Chrome on the Mac. Gloves Sport Gloves | Hedge Maze, knife Karambit | Case Hardened; 30 slider moves 16 ms apart, three rounds each:

  | | 1440 × 900 | 375 × 812, touch, 6× CPU (page and viewer) |
  | --- | --- | --- |
  | Frames drawn during a gloves drag | 23 to 24 of 30 moves | 8 to 9 |
  | Frames drawn during a knife drag | 29 of 30 | 8 to 10 |
  | Letting go to the last frame drawn | 21 to 71 ms | 98 to 194 ms |
  | The page's script per move | about 1 ms | 4.3 to 4.9 ms |
  | `cs3d:load`, change loader | none | none |

  Today's path on the same machine took 0.40 to 0.51 s and 1.06 to 1.46 s after letting go (Context). "+" three times in one task drew seed 3 with two commands. Holding the gloves' "+" by touch for 1.2 s stepped the seed from 0 to 11, live, and it stopped on letting go, with no load or loader (R20). A gloves swap after a drag kept the dragged float. No sideways scroll and no page errors at either size.
- Not checked: a real phone, and the hosted viewer, which doesn't list `look` until the viewer is deployed.

### Deviations

1. **Criterion 1's range checks (4 December, needs the owner's agreement).** The criterion asks for `resolveCombo`'s range checks on a merged look in `node --test`. `combo.ts` imports modules that need the browser (`@/` paths, `import.meta.env`), so it can't be imported by the viewer's Node tests without new tooling. The look's own checks went into `look.ts`, which has only type imports and is tested in Node; the ranges, which `cs3d:setLook` checks with the same `resolveCombo` as `cs3d:load`, are checked in the browser (criterion 5).
2. **Criterion 15 against the branch's build (4 December, needs the owner's agreement).** The hosted viewer doesn't list `look` until the viewer's branch is merged and deployed, so the manual check framed a local production build of `live-look` with the hosted assets. To repeat once deployed, against the hosted viewer, with a real phone if one is at hand.
3. **After a failed load** there is no combo shown either, so `cs3d:setLook` is refused with `kept: false` then, as with nothing asked (R3 names only the second). Written in `docs/embed.md`.
4. **The fallback load's caption** (R15): a load of the same request again had no caption of its own (it would have said "Loading the map…"); it says "Loading 3D view…", from 250 ms.
5. **Fixed while building:** three "+" presses handled before React drew again each counted from the same seed (seen in the manual check with three clicks in one task). The steps now count from the latest value (`Playground.test.tsx:976`).
6. **Long press on "−" and "+" (R20, criterion 18), added at the owner's request on 4 December** after trying the build. Without `look`, held steps only update the boxes and one load follows 300 ms after letting go, so a hold never loads part-way (the 300 ms wait would otherwise end before the first repeat at 400 ms).

7. **The teaser's dark fade (owner's requests, 4 December)**, outside this spec's subject but on its branch. The dark top of the home section's picture was a three-stop fade (95% black, 75% at the middle, then clear), whose bend at the middle showed as a line. It is now one eased fade, `teaser-fade` in `index.css`: held dark behind the heading, then a smoothstep out to nothing, with no corner. From 1536 px wide it also runs further down, to about half of the picture (`2xl:pb-60`); narrower, the picture is shorter and the fade keeps its old length, so it never darkens the gloves. Checked by `Playground.test.tsx` ("darkens the picture with a smooth fade") and in the browser at 1920 × 1080.

8. **A Vanilla knife's boxes a little brighter (owner's request, 4 December):** 8% white instead of 5%, their labels 50% instead of 40% and their values 60% instead of 50%; still a step under the boxes that can change (10%). `Playground.test.tsx` ("show a Vanilla knife's boxes").

### Follow-ups

- Deploy the viewer's branch, then repeat criterion 15 against the hosted viewer and on a real phone, with how a gloves drag feels written down.
- `website/README.md`'s file table still names `library.ts`, removed in spec 032.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
