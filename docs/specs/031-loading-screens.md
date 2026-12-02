# 031: Loading screens for the 3D view

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 031-loading-screens

## Summary

While the 3D view loads, the card's window shows a thin bar along the bottom of the view, which is hard to see. This spec replaces it with a centred loading screen. The combo's screenshot stays as the background, blurred and darkened. Over it, centred, are the glove finish's picture, a "+" and the knife finish's picture, then the combo's name, then a short progress bar. The home page's playground gets the same bar in place of its "Try it in 3D" button, over its teaser, until the 3D view is drawn. The button sits a little lower than today, so the bar has room under the teaser's line. Nothing else about the window or the playground changes.

## Goals and non-goals

**Goals**

- A centred loader in the card's window (finish pages, "View in 3D") from the click until the combo is drawn, over a blurred, darkened copy of its screenshot.
- In the playground (spec 030), "Try it in 3D" turns into a loader in the same style, in the button's place over the teaser, until the 3D view is drawn. The teaser already shows the pair, so this loader has no pictures.
- The same loader for every other load in the view: a swap of gloves or knife, and a change of map or agent.
- The phone download warning, "Load 3D view", and errors with "Try again" placed to match the new look, behaving as they do today.
- No cost a visitor can feel on a weak phone, and no new package.

**Non-goals**

- Any other change to the window or the playground: the name row, the controls, the pickers, the layouts and the texts stay as they are. The one exception is the teaser button's distance from the line above it (R6).
- Copying the reference picture's look, colours or text. Only its layout idea is used: the item centred over a dark, blurred background, its name under it, and a short centred bar under that. The site's own colours (`--color-background`, `--color-accent`) and font (Montserrat) are used.
- Changing the 3D viewer. Design, The viewer's own bar, describes one optional change to the viewer as separate work.
- New screenshot versions, such as a pre-blurred one made at publish time.

## Context

- `website/src/viewer/ViewerWindow.tsx`:
  - `WindowShell` draws the window: a `<dialog>`, or the playground's box when `inline`.
  - `WindowBody` is one attempt. While `phase` is `loading`, and while the phase is `warning` or `error`, it shows the target's picture in a `[data-screenshot]` layer over the view (the picture at 40% opacity during `warning`). During `loading` it also shows `Progress` ("Loading 3D view…" and a bar along the bottom, over a gradient). When `cs3d:loaded` arrives, the layer fades out over 200 ms (`FADE_MS`), or goes at once with reduced motion.
  - A pending swap, map change or agent change (`pending`) shows `Progress` over the last frame, with "Loading the gloves…", "Loading the knife…", "Loading the map…" or "Loading the agent…".
  - `Warning` is the phone download warning, or "Load 3D view" alone for a window opened from its address, centred over a `bg-black/50` layer. `Strip` is an error or a note along the bottom, with "Try again" and, for a note, Dismiss.
  - `Standby` is the playground's view before its first target is known: the teaser, with the warning or the start of the progress.
- `Progress` computes `round(min(loaded, total) / total × 100)` from `cs3d:progress`. The viewer's `total` grows as it finds files, so this percentage can go backwards. The bar is a `progressbar` labelled "3D view download", whose `aria-valuenow` is that percentage.
- The `[data-screenshot]` layer has no background of its own. A combo without a screenshot shows its two finish pictures (`ComboImage`'s fallback), and the iframe shows through around them.
- `website/src/viewer/target.tsx`: a `ViewTarget` has the name, rating, viewer fields and `picture(alt, sizes)`. It has no separate finish pictures.
- `website/src/components/ComboImage.tsx` draws the screenshot (its three WebP versions in `srcset`), or the two catalog pictures from `combo.glove` and `combo.knife` (`image_url`, then `fallback_image_url`, through `pictureUrl` and `CatalogImage`). `website/src/api/images.ts` holds the host rules.
- `website/src/viewer/PlaygroundWindow.tsx`: the playground's view. A pair outside the library shows `PairPictures` (both finish pictures, from `lookUp`, `copyUrl` and `pictureUrl`). The starting pair shows the teaser. After a failure, the next choice starts a new attempt (`restart`), which loads like a first load inside the view.
- `website/src/components/PlaygroundSection.tsx`: the teaser (picture, heading, line, "Try it in 3D"). Since spec 030's Implementation notes 10 to 12, the click turns the section's box into the view at once (`WindowShell inline`), loaded lazily, with the teaser as the Suspense fallback. Close brings the teaser back.
- `website/src/viewer/state.ts`: the phases are `warning`, `loading`, `loaded` and `error`. `recovering` sends a drawn view back to `loading`.
- The viewer (`docs/embed.md` in the viewer's public repository) runs with `ui=0`. In that mode it shows no message of its own, only "the view and the thin progress bar". The bar is 3 px along the bottom of the iframe, in a green close to the site's accent. It moves forward only and stops at 98%, and it shows during every load, swaps and map and agent changes included. A green boot bar shows before the viewer's scripts run. The viewer stops drawing while the iframe is outside the viewport (an `IntersectionObserver`), and `cs3d:loaded` waits until a frame is on screen.
- `website/src/index.css`: the colours are `--color-background` (`#0A0A0C`) and `--color-accent` (`#00DE12`), and the font is Montserrat 400 to 700. It defines the window's variants `roomy` (at least 768 × 500) and `short` (under 500 px tall). Keyboard focus shows as the hover look, with no ring anywhere. In Tailwind v4, `hover:` applies only on devices that hover.
- Tests: `src/viewer/ViewerWindow.test.tsx` and `ViewerControls.test.tsx` find the screenshot as `[data-screenshot] img[srcset]` and check:
  - the visible texts "Loading 3D view…" and "Loading the map…";
  - the bar's `aria-valuenow` (25, 30, 20, 50) after one `cs3d:progress` each;
  - that no `progressbar` is left once the combo is drawn, while the layer fades;
  - the fade's classes (`opacity-0 transition-opacity duration-200`).

  `src/pages/Playground.test.tsx` checks the first load inside the section's box.

## Requirements

**The card's window**

- R1. From the click until the combo is drawn, the view shows a loading layer that hides the iframe completely. The layer has an opaque `--color-background` base. Over it is the combo's screenshot, filling the view, blurred and darkened (or its two finish pictures when it has no screenshot). Over that, centred, are the glove finish's picture, a "+" and the knife finish's picture, then the combo's name, then the progress bar with "Loading 3D view…" under it. The bar along the bottom (`Progress`) is gone.
- R2. The finish pictures are the card's catalog pictures (our copy, then the game's), at a 4:3 box each. A picture that can't load leaves its box empty, and nothing moves. The name is the window's own name ("<gloves> with <knife>"), at most two lines, wrapped evenly.

**The bar**

- R3. Until the first `cs3d:progress` with `loaded` above 0, the bar is indeterminate: a short segment slides across it, and it has no `aria-valuenow`. After that it shows the share `loaded / total`, and it only moves forward: a smaller share leaves it where it is. It stops at 95% until the combo is drawn. With reduced motion, the indeterminate segment stands still in the middle. The caption under the bar says what is loading.

**The other loads**

- R4. A swap of gloves or knife in the playground, or a change of map or agent in either view, shows the same centre over the last frame. The last frame is darkened, not blurred. The centre shows the pictures and name of what is loading (for a map or agent change, the same combo), the bar, and the caption: "Loading the gloves…", "Loading the knife…", "Loading the map…" or "Loading the agent…". The darkening and the centre appear 250 ms after the change starts, fading in over 150 ms, so a change drawn sooner shows nothing. With reduced motion they appear at 250 ms without the fade-in.
- R5. A load inside the playground's view after its first frame uses the window's full loader of R1, pictures included: a `recovering` load, or the new attempt after a failed pair.

**The playground**

- R6. "Try it in 3D" is replaced, in its place over the teaser, by the playground's loader: the bar with "Loading 3D view…" under it, and nothing else. There is no "Cancel", picture or name. The teaser's picture, heading and line stay as they are. The button sits lower than today, 40 px under the line from 768 px wide (24 px today) and 24 px below that (16 px today). The loader takes exactly its place, and nothing on the page moves: the loader is as tall as the button, left-aligned under the picture below 768 px wide and centred above it. When the 3D view's first frame is drawn, the teaser gives way to the view (name row, view, choices and controls) as the click does today, and the focus moves to the view's box without scrolling the page.
- R7. Until that first frame, the playground's other states sit in the same place as its loader:
  - the phone warning: the warning's text with "Load 3D view" and "Cancel", the warning's own buttons as today;
  - a failure of the first load: the failure's text, with "Try again" when it may help. Without "Try again", the text stays in the button's place for the rest of the page view, as "3D needs a browser with WebGL2." does.

  Behaviour is unchanged: the warning comes once per visit, its "Cancel" brings the button back, nothing loads before "Load 3D view", and "Try again" starts a new attempt.

**The other states, in the window**

- R8. The phone warning and "Load 3D view" sit in the centre of the loading layer, over the same blurred, darkened screenshot, in place of the bar. The pictures and name stay above them, so going from the warning to the loader changes only the bottom of the centre. Their texts and behaviour are unchanged.
- R9. Errors keep today's look and behaviour: the sharp screenshot (not blurred) or the finish pictures, with the strip along the bottom, its text, "Try again" when it may help, and the focus on it. Notes over a kept scene ("That map couldn't be loaded.", "That agent isn't available.") and the playground's "This pair couldn't be drawn." also stay as they are.

**Leaving**

- R10. When the combo is drawn, the whole loading layer fades out as one, over 200 ms (at once with reduced motion). The layer is the blurred screenshot, its darkening, the pictures, the name and the bar. The over-the-frame loader of R4 fades out the same way. While it fades, the layer is hidden from screen readers and the bar is no longer a `progressbar`. The playground's teaser loader leaves with the teaser, at once (R6).

**Small and short screens**

- R11. The centre fits inside the view with at least 16 px clear on every side, in every layout:
  - from 768 × 500 (`roomy`) and in full screen: pictures 8 rem wide each, the name in 20 px type, the bar 14 rem;
  - on a phone held upright: pictures 5 rem, the name in 16 px, the bar 10 rem;
  - under 500 px tall (`short`, a phone held sideways, where Close sits over the view): pictures 3.5 rem, the name on one line (cut with "…"), the bar 8 rem.

  Below 768 px wide, the playground's 3:4 view uses the phone sizes. Nothing drops out entirely. The smallest view this has to fit is the `short` layout at 320 px tall, where the centre is about 110 px tall (about 165 px with the warning's text and buttons).

**Weight and cost**

- R12. The blur costs a weak phone no repeated work. The blurred picture is the screenshot's smallest (640 px) version, blurred once with CSS `filter: blur()`. It sits on its own compositing layer, so the bar's movement and the fade never repaint it. The bar moves only with `transform`. The over-the-frame loader (R4) uses no blur at all, so nothing is blurred while the 3D view is drawing.
- R13. No new package. The main chunk grows by at most 1 KB gzipped (the playground's loader and the bar, which must show before the window's chunk arrives). The window's chunk grows by at most 2 KB gzipped. The only new requests are the two finish pictures of a card's combo when its window opens, from hosts the site already loads pictures from. The screenshot's 640 px version is usually already in the cache from the card.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Q1. The other loads (owner's choice, 2 December, after the mock-up) | The same centre over the last frame, darkened but not blurred, with the pictures and name of what is loading and the caption saying what changes. It appears after 250 ms, so a fast change (0.6 to 1.4 s with shared files cached) shows little, and a quick one nothing | The bottom bar kept for these: the same "hard to see" problem. Blurring the last frame: a `backdrop-filter` over a live WebGL view re-blurs every frame on the device that is already drawing hardest. Only the bar and caption, without pictures: the visitor just chose the finish, but the picture still says which one is coming, and the window keeps one look. No delay: a quick map change would flash dark |
| Q2. The bar (owner's choice, 2 December) | Mixed: indeterminate until the first file finishes, then forward-only, stopping at 95% until drawn | Only the share: it jumps back as `total` grows, and it says 0% for the first seconds of a cold load. Only indeterminate (as the reference picture looks): honest, but on a slow phone a 30 s load with no sign of progress feels stuck, and the existing tests check `aria-valuenow` |
| Caption under the bar | "Loading 3D view…" and the four change texts, small and dimmed under the bar | No caption: the swap texts would go, and the bar alone doesn't say what loads. The texts only for screen readers: the status region already announces "Loading 3D view" |
| Q3. Small and short screens | Three fixed size steps on the window's existing `roomy` and `short` variants (R11). Nothing drops out | A container query on the view's height: the three layouts already fix the view's size, and the steps fit the smallest with room to spare. Dropping the pictures in `short`: they still fit at 3.5 rem, and the name alone looks unfinished |
| Q4. Warning and "Load 3D view" (window) | In the loading layer's centre, in place of the bar (R8) | Over a 40% screenshot as today: a different look for the two seconds before the loader, then a jump |
| Q4. Errors (owner's choice, 2 December) | Unchanged: the sharp screenshot with the strip (R9) | In the centre over the blurred screenshot: after a failure the screenshot is what the visitor gets instead of 3D (the viewer's contract says "show the screenshot"), and blurring it hides that |
| Q4. The playground's warning and first-load error (owner's choice, 2 December) | In the teaser, in the button's place, like its loader (R7) | Opening the view for the warning, then going back to the teaser to load: two jumps. Opening the view for errors: the visitor never saw the view, so the teaser is where they are looking |
| No "Cancel" in the playground's loader (owner's choice, 2 December) | The bar and its caption only. Before the first frame, the visitor stops a load by leaving or reloading the page. The address never changes, so a reload starts from the teaser | A "Cancel" beside the bar, as first drafted: the owner didn't like it in the mock-up. Today Close above the view can stop a slow load, so this is the one behaviour the playground loses |
| Where the playground's button and loader sit (owner's choice, 2 December) | Lower than today: `mt-6 md:mt-10` instead of `mt-4 md:mt-6`, so the bar isn't crowded against the line. The loader takes the button's place | The loader alone lower: it would jump below where the button was. Much lower: the owner asked for a reasonable step, and the gradient behind the text on desktop ends below it |
| Q5. The fade | The whole layer fades as one over 200 ms, at once with reduced motion, as spec 018 set for the screenshot. The over-the-frame loader does the same. The teaser gives way at once, because the box changes size from the teaser to the view and a fade across that would show both half-drawn | A separate, faster exit for the centre: two motions for one event |
| Q6. The blur | CSS `filter: blur(24px)` on the smallest screenshot version (`sizes="160px"` against the existing `srcset`, so the 640 px file is picked at any pixel density), scaled 110% so the blurred edge stays outside the view. It is darkened with a `bg-black/55` layer on its own compositing layer (`will-change: transform`). The bar is drawn with `transform: scaleX()` | `backdrop-filter`: costs every frame. A pre-blurred version made at publish time: a change to the screenshot pipeline, the data and the bucket for what a 640 px CSS blur does. Blurring in a canvas: main-thread work on the phone at the worst moment |
| Where the playground's view loads | The view (the window's shell, `inline`) is mounted once the load starts, under the teaser in the same box. It is clipped to the teaser's height and `inert`, and the teaser is drawn over it. When the first frame is drawn, the view takes the box's full height and the teaser goes. The iframe never moves in the page, because moving an iframe reloads it | Loading the view in a hidden box (`display: none` or `visibility: hidden`): the viewer pauses while not intersecting, and browsers throttle hidden cross-origin frames, so `cs3d:loaded` would never come. Loading it in a box off screen: the same pause |
| Code layout | `src/components/LoadingBar.tsx` (the bar and its caption, forward-only share, in the main chunk for the teaser). `src/viewer/Loader.tsx` (the window's centre and its blurred backdrop). `ViewTarget` gains `finishes`: the glove's and knife's `{ src, fallback }`, from the combo's items (`pictureUrl`) or the pair's catalog entries (`copyUrl`, `pictureUrl`), as `ComboImage` and `PairPictures` already pick them. The forward-only rule is a pure function, `forwardShare(previous, loaded, total)` | The bar in the window's chunk: the teaser's loader would have nothing to show while that chunk downloads. The pictures inside `picture()`: the loader needs them apart from the background |
| Test hooks | The loading layer keeps `data-screenshot`, with the blurred screenshot's `img` keeping its `srcset`. The over-the-frame loader is `data-change-loader`. The bar keeps its role and its label, "3D view download", while loading | New hooks: every existing window test would need edits, and the owner asked that the combos pages' window tests keep passing |

**The viewer's own bar.** Under the first load's layer the iframe is fully hidden (R1). The viewer's boot bar and thin bar never show, including for a combo without a screenshot, where today they show through around the finish pictures. During a swap or a map or agent change, the viewer's 3 px bar shows along the bottom edge of the view under the darkening (R4), at about 45% of its brightness, while the site's bar moves in the centre. The two bars measure slightly different things, so it is a mild clash, not a broken one. Hiding it needs the viewer, so it is separate work. The owner chose on 2 December to leave it for now, and to take it up only if it bothers once seen on the real site:

> **Viewer: an option to hide the thin progress bar.** A URL parameter (for example `progress=0`) that, with `ui=0`, hides the thin bar during every load. The boot bar needs nothing, because a parent covers the first load anyway. Unknown parameters are already ignored, so the site can send it before or after the viewer supports it. The work is a change to `docs/embed.md` and the viewer's embed page, with a test there. Afterwards the site adds the parameter in `fieldsUrl` and records it in the README.

**What the site changes in the playground's flow.** Spec 030 turns the box into the view at the click. With this spec it turns at the first frame, and the teaser holds the warning, loader and first-load errors until then (R6, R7). Close, Back, the address, swaps, pickers and errors after the first frame are as spec 030 left them.

**Focus.** In the window, the focus stays on Close, as today. In the playground, the click's button is replaced, so the focus goes to the loader's group (not a button, so nothing shows the hover look) without scrolling. The warning's "Load 3D view" or a failure's "Try again" takes it when they show, as in the window. At the first frame it goes to the view's box, as in spec 030. All of these use `preventScroll`. The teaser's buttons use the site's hover-as-focus classes, with no ring.

**Announcements.** The window's status region is unchanged. The teaser has its own polite status region ("Loading 3D view", the failure text), because the view under it is `inert` until the first frame.

## API / data model

None. No route, data file, schema or viewer parameter changes. `ViewTarget` (website code only) gains `finishes: { gloves: Picture; knife: Picture }`, with `Picture = { src: string | null; fallback: string | null }`.

## Security

- S1. Finish pictures load only through `pictureUrl` and `copyUrl`, from the hosts the site already allows. The CSP, `_headers` and the Privacy Policy's list of hosts are unchanged.
- S2. No text from the viewer is shown. The captions are the site's own, as today.
- S3. The viewer's message rules (spec 018) are unchanged.

## Acceptance criteria

1. Card window, loading: the `[data-screenshot]` layer has an opaque background and holds:
   - the blurred screenshot (an `img` with `srcset`, `sizes="160px"`, inside the blur wrapper);
   - the two finish pictures with the card's item URLs;
   - the name;
   - a `progressbar` labelled "3D view download";
   - "Loading 3D view…".

   No bar runs along the bottom. A combo without a screenshot shows its finish pictures as the backdrop, with the same centre (Vitest).
2. The bar:
   - before any `cs3d:progress`, and after one with `loaded` 0, it has no `aria-valuenow`;
   - `progress(3, 4)` gives 75, then `progress(3, 10)` leaves 75, then `progress(9, 10)` gives 90;
   - `progress(10, 10)` gives 95.

   `forwardShare` has unit tests for these cases and for a new load starting from nothing (Vitest).
3. On `cs3d:loaded`, the layer gets the 200 ms fade and `aria-hidden`, no `progressbar` remains, and the layer is removed after 200 ms. With reduced motion it is removed at once (Vitest).
4. A map change shows a `[data-change-loader]` over the iframe, with no `filter` class. It holds the combo's finish pictures and name, the bar and "Loading the map…", with the 250 ms delay and 150 ms fade-in classes (none with reduced motion), and no `[data-screenshot]`. After `cs3d:loaded` it fades out over 200 ms. A playground swap shows the new pair's pictures and name with "Loading the knife…" (Vitest).
5. A `recovering` load in the playground's view after its first frame shows the full loader of criterion 1 inside the view (Vitest).
6. Playground:
   - the button has `mt-6 md:mt-10`;
   - "Try it in 3D" leaves the teaser's picture, heading and line in place, and puts the loader in the button's place, in a wrapper with the same margins: the bar and "Loading 3D view…", with no button, no finish picture and no name;
   - the view is in the section, `inert`, with one iframe, under the teaser;
   - on `cs3d:loaded` the teaser goes, the view is no longer `inert`, and the focus is on its box, with `scrollTo` and `scrollIntoView` never called (Vitest).
7. Playground on a phone: the warning's text, "Load 3D view" and "Cancel" are in the button's place, with no iframe and no request to the viewer before "Load 3D view", and "Cancel" brings the button back. A first-load `assets-unavailable` shows its text with "Try again", which opens a new iframe. A first-load `unknown-knife-finish` shows "This pair couldn't be drawn." with no button (Vitest).
8. Card window: the phone warning and "Load 3D view" (address) show in the layer's centre with the pictures and name and no bar. `assets-unavailable` shows the screenshot without the blur wrapper and the strip with "Try again", which has the focus (Vitest).
9. No existing test in `src/viewer/ViewerWindow.test.tsx`, `ViewerControls.test.tsx`, `state.test.ts` or `src/pages/Combos.test.tsx` is changed or removed (new tests may be added), and all of them pass. In `src/pages/Playground.test.tsx`, only the tests of the first load and the phone warning change, as the Implementation notes list. The rest pass unedited (Vitest).
10. The teaser's "Load 3D view", "Try again" and "Cancel" have `focus-visible:` classes equal to their `hover:` ones, and no `outline` or `ring` class (Vitest).
11. `npm run build`: the main chunk grows by at most 1 KB gzipped over `main`, and the window's chunk by at most 2 KB, measured by building both and recorded in Implementation notes. `package.json` and `package-lock.json` are unchanged.
12. Manual, on the dev server against the hosted viewer, in Chrome:
    - at 1440 × 900: the card's window loads with the centre, fades into the 3D view with no empty frame, and a map change shows the delayed centre over the last frame;
    - with phone emulation at 375 × 812 and at 812 × 375: the centre fits inside the view with 16 px clear and nothing cut but a long name in `short`;
    - in full screen: the same;
    - the playground at 375 × 812 and at 1440 × 900: the loader in the button's place, nothing on the page moving at the click, the view replacing the teaser at the first frame, and a knife swap showing the centre in the 3:4 view.

    Screenshots are kept out of the repository.
13. Manual, on the same server, with the browser's DevTools, on the card's window at 375 × 812 with 4× CPU slowdown:
    - Rendering's paint flashing shows the backdrop painted once, then only the bar's area while loading;
    - a Performance recording from the click to the end of the fade has no Paint event over 16 ms, and the loader's paint and composite work together is under 5% of the main thread's time.

    The numbers go in Implementation notes.
14. Manual, against the hosted viewer: the viewer's own bar never shows during a first load, also for a combo without a screenshot. Whether it shows during a swap is recorded in Implementation notes.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 8, 10 | Vitest in `website/` (`src/viewer/ViewerWindow.test.tsx` and `ViewerControls.test.tsx` gain new tests only; `src/pages/Playground.test.tsx`; a new `src/components/LoadingBar.test.tsx`), with the fake API and fake viewer |
| 9 | `git diff main -- <those four files>` shows only added tests, and `npm test` passes |
| 11 | `npm run build` on this branch and on `main`, comparing the chunks' gzipped sizes; `git diff main -- website/package.json website/package-lock.json` is empty |
| 12, 14 | Manual, in the browser at each size, against the hosted viewer and the local API's public routes |
| 13 | Manual, Chrome DevTools (Rendering, Performance) |

Commands:

```bash
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
gitleaks git --no-banner --redact
```

## Open questions

None. On 2 December the owner settled:

- the other loads (Q1);
- the bar (Q2);
- the errors (Q4);
- the playground's states before its first frame (Q4);
- no "Cancel" in the playground's loader;
- the button's new place;
- leaving the viewer's own bar for now.

The answers are in Requirements and Design.

## Implementation notes

### Criteria and checks

| Criterion | Covered by |
| --- | --- |
| 1 | `src/viewer/ViewerWindow.test.tsx:881` (centre over the blurred screenshot), `:898` (a combo without a screenshot) |
| 2 | `src/components/LoadingBar.test.tsx:6` to `:59` (`forwardShare` and the bar), `src/viewer/ViewerWindow.test.tsx:909` (in the window) |
| 3 | `src/viewer/ViewerWindow.test.tsx:926`; reduced motion by the existing test "removes the screenshot at once when reduced motion is asked for" |
| 4 | `src/viewer/ViewerControls.test.tsx:440` (map change, with motion), `:469` (reduced motion), `src/pages/Playground.test.tsx:563` (a knife swap) |
| 5 | `src/pages/Playground.test.tsx:551` |
| 6 | `src/pages/Playground.test.tsx:430`, `:437` |
| 7 | `src/pages/Playground.test.tsx:479`, `:498`, `:516` |
| 8 | `src/viewer/ViewerWindow.test.tsx:942`, `:956`, `:965` |
| 9 | `git diff 7465abb -- website/src/viewer/ViewerWindow.test.tsx website/src/viewer/ViewerControls.test.tsx website/src/viewer/state.test.ts website/src/pages/Combos.test.tsx website/src/pages/Playground.test.tsx` removes no line but import lines; `npm test` passes (33 files, 504 tests) |
| 10 | `src/pages/Playground.test.tsx:527` |
| 11 | Built on this branch and on `7465abb`, gzipped: main chunk 137.90 to 138.83 KB (+0.93 KB), window chunk 16.30 to 16.78 KB (+0.48 KB), playground chunk 5.93 to 6.00 KB, CSS 8.62 to 9.12 KB. `package.json` and `package-lock.json` are unchanged |
| 12 | Partly done, on the dev server against the hosted viewer, in an embedded browser (see below) |
| 13 | Not done: it needs Chrome's DevTools (Rendering, Performance), which the embedded browser does not have. Left for the owner or the audit |
| 14 | First load: by construction (the loading layer is opaque, `bg-background`, criterion 1). Not seen on screen, and the swap case not looked at (see below) |

### Deviations and notes

- 2 December. `forwardShare` is in its own module, `src/components/forwardShare.ts`, not in `LoadingBar.tsx`: the lint rule for fast refresh allows only components in a component's file. Nothing else changes.
- 2 December. No existing playground test needed a change (criterion 9): the view now mounts once the load starts and is `inert` under the teaser, and the old tests of the first load and the phone warning pass as they were. The only edit to the existing test files is in their imports.
- 2 December. The window's box (`WindowShell`, `inline`) no longer takes the focus when it mounts, since it now mounts under the teaser. The section moves the focus to it at the first frame, with `preventScroll` (Design, Focus).
- 2 December. The playground's download warning text moved to `src/components/playgroundText.ts` (`PLAYGROUND_WARNING`), because only the teaser shows it now. The window's warning keeps "The 3D view downloads about 34 MB."
- 2 December. While the teaser holds the first load (`covered`), the view's own loading layer is removed at the first frame without its fade, so only the teaser's exit shows (R10).

### Manual checks so far (criterion 12)

The browser ran the page in the background during the checks. Layout measures and the CSS timing are reliable; animations, screenshots and lazy images are not.

- 1440 × 900, playground: the loader took the button's exact place (44 px tall) and the page did not move. The view replaced the teaser at its first frame, with the page in place and the focus on the view's box. A knife swap showed the change loader with the new knife's picture and name.
- 1440 × 900, card window: view 1062 × 597. Centre 216 px tall, at least 190 px clear above and below and 243 px at the sides. Pictures 128 px, name 20 px, bar 224 px, `blur(24px)` over the `bg-background` layer.
- 375 × 812, phone emulation, card window: centre 196 px tall with the warning and 156 px loading, at least 16 px clear on every side. Pictures 80 px, name 16 px on two lines, bar 160 px.
- 812 × 375 (`short`), card window: view 812 × 311. Centre 106 px, at least 103 px clear. Pictures 56 px, name 16 px on one line, bar 128 px.
- 375 × 812, playground: the warning, then the loader, sat at the button's place (left-aligned, 44 px tall), and the page height did not change.
- Animation timing, by setting each animation's time: the change loader is at opacity 0 until 250 ms, 0.68 at 325 ms and 1 from 400 ms; with reduced motion, 0 until 250 ms, then 1.
- Still to look at in a visible window: the fade into the 3D view with no empty frame, full screen, a swap in the 3:4 view on a phone, and whether the viewer's own thin bar shows under the change loader (criterion 14). The blurred backdrop's image (`loading="lazy"`, from `ComboImage`) had not loaded in the background page after 3 s, while the finish pictures had. Whether it loads at once in a visible window should be checked.
- 2 December. The owner looked at the branch on the dev server, in a visible window, and approved the look. The DevTools checks of criterion 13 were not part of that look.

## Audit

**Date:** 2026-12-02 · **Branch:** 031-loading-screens · **Commit:** caee30a
**Verdict:** Pass with follow-ups (criterion 13 not verified: see Findings)

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Loading layer: opaque base, blurred screenshot, finish pictures, name, bar, caption; no bottom bar; finish pictures as backdrop without a screenshot | Pass | `src/viewer/ViewerWindow.test.tsx:881` (`bg-background`, `img[srcset]` with `sizes="160px"` in `blur-[24px]` wrapper, item URLs, name, one `progressbar`, no `bg-gradient-to-t`), `:898` (no screenshot: two backdrop pictures, same centre); `npm test` |
| 2 | Bar: indeterminate, forward only, held at 95; `forwardShare` unit tests incl. a new load | Pass | `src/components/LoadingBar.test.tsx:7` to `:27` (`forwardShare`, incl. "starts a new load from nothing"), `:35` to `:59` (bar), `src/viewer/ViewerWindow.test.tsx:909` (0/4 no value, 3/4 75, 3/10 75, 9/10 90, 10/10 95); `npm test` |
| 3 | Layer fades as one over 200 ms with `aria-hidden` and no `progressbar`, then goes; at once with reduced motion | Pass | `src/viewer/ViewerWindow.test.tsx:926`; reduced motion by the existing test at `:220`; `npm test` |
| 4 | Map change: `[data-change-loader]`, no filter, pictures, name, bar, "Loading the map…", 250 ms delay and 150 ms fade-in classes (none with reduced motion), no `[data-screenshot]`, 200 ms fade out; playground knife swap | Pass | `src/viewer/ViewerControls.test.tsx:440`, `:469`; `src/pages/Playground.test.tsx:563` (new knife's picture and pair name, "Loading the knife…"); `npm test` |
| 5 | `recovering` in the playground after its first frame shows the full loader | Pass | `src/pages/Playground.test.tsx:551`; `npm test` |
| 6 | Playground: `mt-6 md:mt-10`; loader in the button's place with no button, picture or name; view `inert` with one iframe; at `cs3d:loaded` the teaser goes, focus on the box, no scroll calls | Pass | `src/pages/Playground.test.tsx:430`, `:437`; `npm test`. The test checks the view is in the section and `inert`, not its DOM order under the teaser (read in `PlaygroundSection.tsx`: the teaser is drawn after the view, over it) |
| 7 | Phone warning in the button's place, nothing loaded before "Load 3D view", Cancel restores the button; `assets-unavailable` with Try again opening a new iframe; `unknown-knife-finish` with no button | Pass | `src/pages/Playground.test.tsx:479`, `:498`, `:516`; `npm test` |
| 8 | Window: warning and address "Load 3D view" in the centre with pictures and name, no bar; `assets-unavailable` sharp with focused Try again | Pass | `src/viewer/ViewerWindow.test.tsx:942`, `:956`, `:965`; `npm test` |
| 9 | No existing test changed or removed; all pass | Pass | `git diff 7465abb -- website/src/viewer/ViewerWindow.test.tsx website/src/viewer/ViewerControls.test.tsx website/src/viewer/state.test.ts website/src/pages/Combos.test.tsx website/src/pages/Playground.test.tsx`: the only removed lines are three import lines (widened); every other hunk is appended after the last existing `describe`; `state.test.ts` and `Combos.test.tsx` unchanged; no Playground test edited |
| 10 | Teaser's "Load 3D view", "Try again", "Cancel": `focus-visible:` equal to `hover:`, no `outline` or `ring` | Pass | `src/pages/Playground.test.tsx:527`; `npm test` |
| 11 | Main chunk +≤1 KB, window chunk +≤2 KB gzipped; `package.json` and lock unchanged | Pass | `git archive 7465abb website` built in a scratch folder with this worktree's `node_modules`, compared with `gzip -9`: main 137,647 → 138,579 B (+932), window 16,290 → 16,771 B (+481), playground 5,904 → 5,979 B (+75), CSS 8,601 → 9,100 B (+499). `git diff 7465abb -- website/package.json website/package-lock.json` is empty |
| 12 | Manual layout and flow checks in Chrome | Pass | Implementation notes: measured at 1440 × 900, 375 × 812, 812 × 375 and the playground at 1440 × 900 and 375 × 812; the owner looked at the branch in a visible window and approved the look. Audit: headless Chrome against the hosted viewer at 1440 × 900, the card's window showed the centre over the blurred screenshot, then the drawn view. Full screen and "no empty frame" at the fade rest on the owner's look, with no recorded measurement |
| 13 | DevTools paint flashing and Performance recording at 375 × 812, 4× CPU slowdown | Not verified | Needs Chrome DevTools (Rendering, Performance), not run in the implementation or the audit. Code review only: the backdrop is `blur-[24px]` with `will-change-transform`, the darkening has its own layer, the bar moves by `transform: scaleX()` and `translateX`, and the change loader has no blur |
| 14 | The viewer's own bar never shows during a first load; whether it shows during a swap recorded | Pass | Headless Chrome against the hosted viewer, 1440 × 900, combo with a screenshot: no viewer-bar pixels along the view's bottom edge while loading. Without a screenshot: by construction, the same opaque `bg-background` layer (criterion 1). During an agent change the viewer's thin bar does show under the darkening, bottom left, dimmed (about 45% of the accent), at about 4% wide from 400 ms to 1.5 s while the site's bar moved to about 60%; not at 150 ms, gone after the change was drawn. As Design, The viewer's own bar expected |

| Check | Command | Result |
| --- | --- | --- |
| API types | `npm run api:types:check` | Pass (exit 0) |
| Lint | `npm run lint` | Pass (exit 0) |
| Tests | `npm test` | Pass (exit 0): 33 files, 504 tests |
| Build | `npm run build` | Pass (exit 0) |
| Secret scan | `gitleaks git --no-banner --redact` (553 commits); `gitleaks git --log-opts="origin/main..031-loading-screens"` (7 commits); `gitleaks dir .` | Pass: no leaks found |
| Public exposure | manual review of `git diff 7465abb..HEAD` and `git log 7465abb..HEAD` | Pass: no hosts, paths, keys or names; five commits by the repo owner, one line each, no trailers; `.claude/` and `CLAUDE.md` ignored, none tracked |
| Design conformance | manual review | Pass: the five recorded deviations match the code; no unrecorded deviation found |

`npm ci` was not run: the worktree's installed packages were used, and `package.json` and `package-lock.json` are unchanged from `main`.

**Findings**
- (follow-up, before merge if the owner wants every criterion checked) Criterion 13 is not verified. The owner runs it in Chrome on the dev server: open DevTools, Rendering, Paint flashing on; device toolbar at 375 × 812; Performance, CPU 4× slowdown; record from "View in 3D" to the end of the fade. Paint flashing should show the backdrop painted once, then only the bar's area; the recording should have no Paint event over 16 ms, and the loader's paint and composite under 5% of main-thread time. The numbers go in Implementation notes.
- (follow-up) The blurred backdrop's `loading="lazy"` does not make it late: in headless Chrome, for a card far down the page whose own screenshot had not loaded, its 640 px request started as soon as the window mounted, with the finish pictures. When the card's larger version is already in memory (a 2× desktop screen picks the 1920 px one), Chrome reuses that instead of fetching the 640 px one: no new request, but the blur runs on a larger image than R12 names. Worth a look in criterion 13's recording.
- (follow-up) The viewer's thin bar shows under the change loader during a swap (criterion 14). The owner chose to leave it; the viewer option in Design, The viewer's own bar, is the fix if it bothers.
- (follow-up) The main chunk's growth, 932 B, uses nearly all of its 1 KB allowance (criterion 11).
- (note) Criterion 14's swap result is recorded here rather than in Implementation notes, which the audit does not edit.
