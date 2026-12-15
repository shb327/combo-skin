# 034: Home hero, Studio pair

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 034-website-hero-studio-pair

## Summary

The home page's hero is two small tiles of the game's stock inventory icons, weak next to the playground under it. This spec replaces it with the Studio pair hero designed in [`docs/design/hero-studio-pair.md`](../design/hero-studio-pair.md): one big render of a gloves + knife pair from the library, the gloves holding the knife, beside the heading and two "Browse by" buttons. Ten featured pairs change on their own every 5 s with a short choreographed animation, and the hero works as well on a phone as on a desktop.

## Goals and non-goals

**Goals**

- The new hero on `/`, at every width: the stacked phone layout, the stacked tablet layout and the 600 px two-column panel from 1280 px.
- The 10 featured pairs as committed WebP files, made from our own viewer's held renders, with their names, wear tags and patterns.
- The change between pairs as designed: the leaving and arriving renders, the caption, the door pictures, the decoding corner details, the glint and the playback line; pause, previous and next; swipe on phones; reduced motion.
- No 3D, no new npm package, and a first screen that loads only the first pair.

**Non-goals**

- Final wear tags and final per-pair sizes. The owner will review wears and may swap a pair or adjust sizes after this spec; both live in one data file so that is a small edit.
- Hand-size metadata from the renderer ("option 1" in the design doc's history). Sizes are set per pair by hand, in percent of the picture area.
- The optional pointer lean on desktop.
- New screenshots for the website README.

## Context

- `website/src/components/Hero.tsx`: today's hero. A heading ("Find your perfect combo"), a line, and two square links (`/gloves`, `/knives`), each a Swiper carousel of 9 stock icons from `website/src/assets/hero/` (`glove-1.png` … `knife-9.png`, 512 × 384), kept in step with `Controller`. `LINK_CAROUSEL` (`website/src/components/carousel.ts`) stops Swiper blocking clicks; the search pages still use it.
- `website/src/pages/Home.tsx` renders `<Hero />` first, then `PlaygroundSection`, About us and the contact cards.
- `website/src/meta/prerender.ts` writes the home page's static HTML for search engines, with the links "Search by gloves" and "Search by knives".
- Tests: `website/src/pages/ImageClicks.test.tsx` presses the hero's two links by their labels and checks the navigation; `website/src/pages/Playground.test.tsx` finds the hero's heading by its start, "Find your". There is no test of the hero itself.
- `website/src/index.css`: `--color-background` `#0A0A0C`, `--color-accent` `#00DE12`, Montserrat 400 to 700; no focus rings (focus shows the hover look); keyframes for the 3D loaders, each with a `prefers-reduced-motion` variant. In Tailwind v4, `hover:` applies only on devices that hover.
- `docs/design/hero-studio-pair.md` (merged): the layout, words, render spec and motion. Its pair list is out of date for pairs 7 and 8 (now Flip Knife and Cloud Chaser + Skeleton); this spec's data is the current list.
- The design canvas (owner's private canvas) holds the agreed placement of each pair at 1440 px and at 375 px.
- Lint, tests and build: `npm run lint`, `npm test`, `npm run build` in `website/`.

## Requirements

**Layout and words**

- R1. Below 768 px wide the hero is stacked: a mono label "CS2 glove + knife library", the heading "Find your" / "perfect **combo**" (the accent word in the site's highlight style), the line "Gloves and knives that look good together. Pick a side to start.", then the picture (a panel 6:5), then the two doors side by side.
- R2. From 768 px to 1279 px it is stacked the same way, larger: the picture panel at most 560 px wide, centred, and doors 72 px tall with their pictures.
- R3. From 1280 px it is one panel 600 px tall, with the text and doors on the left (560 px) and the picture on the right, sitting on the panel's own background (white at 5%).
- R4. The doors are links to `/gloves` and `/knives`, labelled "Browse by gloves" and "Browse by knives" at weight 500, each with a green arrow box, at least 64 px tall. From 768 px each shows the current pair's gloves or knife picture (72 × 54).
- R5. The picture shows the current pair's held render at its agreed size and place (per pair, per layout). Its bottom fades into a dark gradient behind the caption.
- R6. Under the picture: the caption "<glove type> **+** <knife type>" at weight 400 (the "+" green), the counter "NN / 10", Previous, Next and Pause buttons (44 × 44 or larger), and a 10-segment playback line.
- R7. From 1280 px the picture's top-right corner shows the details: per item, the full name with the wear tag in green (none for a Vanilla knife), then a smaller, dimmer line: "No special pattern", "Pattern <seed>", or "No finish" for a Vanilla knife. The details sit above the render, with a dark text shadow.

**Pairs and timing**

- R8. The 10 pairs, in this order: Sport Gloves | Pandora's Box + Karambit | Doppler (Black Pearl); Sport Gloves | Hedge Maze + M9 Bayonet (Vanilla); Specialist Gloves | Crimson Kimono (seed 560) + Stiletto Knife | Doppler (Ruby); Driver Gloves | King Snake + Talon Knife (Vanilla); Sport Gloves | Vice + Butterfly Knife | Fade (seed 763); Moto Gloves | Spearmint + Karambit | Gamma Doppler (Phase 2) (seed 350); Driver Gloves | Hand Sweaters + Flip Knife | Gamma Doppler (Emerald); Specialist Gloves | Cloud Chaser + Skeleton Knife | Doppler (Sapphire); Sport Gloves | Superconductor + Karambit | Gamma Doppler (Phase 1) (seed 547); Moto Gloves | POW! + Talon Knife | Doppler (Ruby).
- R9. The first pair shows with the page, with no entrance animation. Its 5 s start when its render has loaded. Every later pair shows for 5 s from the end of its entrance. The next pair's render is fetched and decoded before its turn; if it is not ready at 5 s, the current pair stays until it is.
- R10. Autoplay runs only while motion is not reduced, Pause has not been pressed, the pointer is not over the picture, nothing in the hero has keyboard focus, and the tab is visible. Pausing stops the playback line where it is; resuming finishes the remaining time.
- R11. Next and Previous step one pair (wrapping around), and restart the 5 s. On a touch screen, a horizontal swipe on the picture of more than 40 px steps too.

**Motion**

- R12. A change runs the design's timeline, about 1.2 s: the leaving render turns 6° further, drifts up and right and fades (280 ms); the arriving render comes from 8° less tilt, 32 px down and left, 96% size and transparent, and settles (120 ms to 760 ms, a soft ease with no bounce); the caption's words slide out up and in from below while the "+" stays; the door pictures cross-fade; the details decode left to right through random mono characters, the wear tag last; a band of light crosses the arriving render once, masked to its shape; the playback line's next segment starts filling when the render has landed. Previous runs the same change mirrored.
- R13. With reduced motion there is no autoplay and no Pause button; Previous and Next change the pair at once, with no movement, glint or decoding, and the playback line's current segment is solid.
- R14. The motion uses only `transform`, `opacity` and the glint's background position, so it stays smooth on phones.

**Accessibility**

- R15. Keyboard focus shows the hover look, never a ring. The doors and buttons are real links and buttons with accessible names. The render's `alt` names the pair. The caption and details are announced politely after Previous or Next, and not during autoplay.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Where the pairs live | `website/src/components/heroPairs.ts`: names, wear, pattern, image imports, and each layout's placement | Fetch from the API at runtime: the hero must load with the page and the pairs are curated, not data-driven |
| Placement | Per pair and layout, in percent of a fixed-ratio stage: the desktop stage is 528:600 (the 1440 px picture column), the phone stage 343:288 | Pixel values per breakpoint: they break between breakpoints; one stage that scales with its box keeps the agreed composition at every width |
| Tilt | A per-pair `rotate()` in CSS, from the canvas | Re-render every pair with the tilt in the camera: the owner is away and renders may still change; the doc's ideal stays a follow-up |
| Image files | WebP made with `cwebp` from the owner's 2400 px PNG renders: `held-800.webp`, `held-1600.webp`, and 216 px door pictures, under `website/src/assets/hero/pairs/NN/` | AVIF: smaller but slower to decode on old phones; PNG: 5 to 10 times bigger |
| Motion engine | CSS keyframes in `index.css`, switched by React state and keyed layers; a small `requestAnimationFrame` loop for the decoding text | The Web Animations API: jsdom lacks it, so every test would need a stub; a motion library: a new package for one section |
| Timer | One timeout with remembered remaining time, driven by the conditions of R10 | `setInterval`: cannot pause mid-way and drifts |
| Swiper | No longer used by the hero; it stays for the search pages | Keep it: the new change is not a carousel slide |
| Old icons | The 18 files in `website/src/assets/hero/` are deleted | Keep them unused: dead weight in a public repo |

## API / data model

None for the API. The hero's data shape, in `heroPairs.ts`:

```ts
type HeroItem = { name: string; wear: string | null; pattern: string | null; vanilla?: boolean }
type Place = { x: number; y: number; w: number; tilt: number } // percent of the stage, degrees
type HeroPair = {
  caption: { gloves: string; knife: string }
  gloves: HeroItem
  knife: HeroItem
  held: { src800: string; src1600: string }
  door: { gloves: string; knife: string }
  desktop: Place
  phone: Place
}
```

## Security

- S1. The hero loads nothing from another origin: every image is a file of the build.
- S2. No new npm package, and nothing is stored in the browser or sent anywhere.

## Acceptance criteria

1. On `/` the hero has an `h1` reading "Find your perfect combo" and two links, "Browse by gloves" to `/gloves` and "Browse by knives" to `/knives`; a press on either navigates.
2. The hero shows pair 1 first: its caption "Sport Gloves + Karambit", the counter "01 / 10", and a render whose `alt` names Pandora's Box and the Karambit.
3. Next shows pair 2 ("02 / 10", "Sport Gloves + M9 Bayonet"); Previous from pair 1 shows pair 10 ("10 / 10").
4. With motion allowed, the pair changes to 02 after 5 s once the first render has loaded; with Pause pressed, it does not change after 10 s, and Pause's label becomes "Play".
5. With `prefers-reduced-motion: reduce`, nothing changes after 10 s and there is no Pause button.
6. The details show "Pattern 560" for pair 3's gloves, "No finish" and no wear tag for pair 2's knife, and the wear tags in green.
7. Every pair has its four image files, each loads in the built site, and `heroPairs.ts` lists exactly 10 pairs.
8. The old icons in `website/src/assets/hero/*.png` are gone and nothing imports them.
9. The motion has a reduced-motion variant: every hero keyframe animation in `index.css` is turned off under `prefers-reduced-motion: reduce`.
10. `npm run lint`, `npm test` and `npm run build` pass in `website/`.
11. At 1440 × 900 and 375 × 812 the hero matches the canvas's layout: checked in a browser by screenshot.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 | `src/components/Hero.test.tsx` (heading, links); `src/pages/ImageClicks.test.tsx` with the new labels |
| 2, 3 | `Hero.test.tsx`: initial render, Next, Previous |
| 4, 5 | `Hero.test.tsx` with fake timers, a loaded image event and a stubbed `matchMedia` |
| 6 | `Hero.test.tsx`: steps to pairs 2 and 3 and reads the details |
| 7 | `Hero.test.tsx` counts the pairs; the build bundles every file; browser check |
| 8 | `git ls-files website/src/assets/hero/*.png` is empty; `grep -r "assets/hero/glove-" website/src` finds nothing |
| 9 | Read `index.css`; browser check with reduced motion emulated |
| 10 | `npm run lint && npm test && npm run build` in `website/` |
| 11 | Dev server, screenshots at both sizes |

## Open questions

- Final wear tags for pairs 4 to 10 (today the render's float, MW, as a placeholder): the owner will set them.
- Pair 10 and pair 4 use the same knife and a similar hand pose; pair 10 is tilted 15° to tell them apart. The owner may re-render or swap one.
- Committing the hero renders: the repository keeps one screenshot by exception (the playground teaser). These are renders from our own viewer, which the design doc places in `website/src/assets/hero/`; recommended: commit them.

## Implementation notes

**2026-12-05.** Built straight from this Draft, at the owner's request (away, and asked not to wait for approval); the spec was never set to Approved. The open questions stay open for the owner; the renders are committed, as recommended.

| Criterion | Covered by |
| --- | --- |
| 1 | `website/src/components/Hero.test.tsx:61` (heading, links); `website/src/pages/ImageClicks.test.tsx:30` (a press on each navigates); `website/src/meta/prerender.test.ts:358` (the static home page's link text) |
| 2 | `Hero.test.tsx:68` |
| 3 | `Hero.test.tsx:77`, and `:89` with motion |
| 4 | `Hero.test.tsx:98` (5 s after the load, then 5 s after the entrance), `:116` (Pause, Play, time left), `:131` (mouse over the picture) |
| 5 | `Hero.test.tsx:161` |
| 6 | `Hero.test.tsx:171` |
| 7 | `Hero.test.tsx:205` (10 pairs, 40 distinct files); `npm run build` bundles 40 `held-*`/`door-*` WebP files; in the browser every render and door picture loaded with no error |
| 8 | `git ls-files website/src/assets/hero/*.png` is empty; `grep -r "assets/hero/glove-" website/src` finds nothing |
| 9 | `website/src/index.css`: the last `prefers-reduced-motion: reduce` block hides the leaving layers and the glint and stops every other `hero-*` animation |
| 10 | `npm run lint`: no problems; `npm test`: 547 passed; `npm run build`: built |
| 11 | `vite preview` of the build, screenshots at 1440 × 900 and 375 × 812 against the canvas (also checked at 1280 × 800 and 768 × 1024, and a change frozen mid-way with the page's animations paused) |

Decisions and deviations, for the owner to confirm:

- **Data model.** `held` also has `ratio`, the render's width over its height, so its box has its shape before the file loads.
- **1280 to 1439 px.** A 560 px text column leaves the picture 368 px wide at 1280 px. Until 1440 px the panel is two equal columns and the heading 44 px; from 1440 px (a named `wide` breakpoint, 90rem, so it sorts after `md`, `lg` and `xl`) the text column is 560 px and the heading 56 px, as designed. In the narrower column a long caption wraps to two lines.
- **Desktop stage.** As wide as the picture's column up to 528 px, kept at 528:600 and centred, so the composition holds at every width (at 1440 px it is the column).
- **Wide screens (2026-12-06, at the owner's request).** A fixed 600 px panel became a thin strip on wide screens. From 1440 px the panel, the render's stage and the panel's margins scale together in a unit `--u`: the panel's width over 1088, but never under 1 px and never so large that the panel is taller than the window less 200 px (then the panel is narrower and centred). The text keeps its 1440 px sizes (a version that scaled it too made it far bigger than the rest of the page); the Browse buttons, Previous, Next and Pause, the counter and the playback line scale with `--u`, as the owner asked, and the caption leaves them room. The motion's offsets are in `--u`. At 1728 × 1000 the panel is 1376 × 759, at 1920 × 1080 1568 × 865. From 1280 to 1439 px the panel stays 600 px tall.
- **Heading size (2026-12-06, at the owner's request).** From 1440 px the heading and the next section's title ("Make your own combo", `PlaygroundSection.tsx`) are both 56 px, so the two match; below 1440 px the playground title stays 48 px.
- **The panel fills the column (2026-12-15, at the owner's request).** From 1440 px the panel is always as wide as the page's content column, in line with the playground and the sections under it, also where the window's height limits `--u` (it was narrower and centred there: 1828 of 1907 px at 2259 × 1208). `--u`, the panel's height, the text, the buttons and the render's stage are as before; the picture's side takes the added width, with the stage centred in it.
- **Space below the hero (2026-12-06, at the owner's request).** The hero ends with the same space the home page puts between its other sections (`pb-16 md:pb-48`, so 96 px to the next box on phones and 256 px from 768 px), instead of the design's 64 px, so the hero is alone on the first screen.
- **Door pictures (2026-12-06, at the owner's request).** The doors show the catalog's own picture of the current pair's gloves and knife (our copy, with the game's picture as the fallback, as on the Browse pages' finish grids) instead of 216 px cut-outs from the renders, which are deleted; a pair's folder now holds only its two renders. Covered by `Hero.test.tsx` ("gives the doors the catalog pictures of the very gloves and knife").
- **Tablet doors.** From 768 px to 1279 px the doors are stacked, full width: two 276 px columns are too narrow for a picture, the label and the arrow.
- **Browse buttons (2026-12-06, at the owner's request).** The arrow box is white at 8% with a white arrow, and turns green with a black arrow on hover or keyboard focus, instead of always green: on wide screens two large green boxes took over the panel's corner. The door pictures are 60 × 45 (scaled with `--u` from 1440 px) instead of 72 × 54.
- **Short knife names (2026-12-06, at the owner's request).** Below 1536 px the caption drops a trailing " Knife" ("Stiletto", "Talon", "Skeleton", "Flip", "Butterfly"), so every caption fits on one line on phones, tablets and from 1440 px; from 1536 px the full name fits and shows. The details in the corner and the announcement keep the full names. From 1280 to 1439 px most captions still wrap to two lines. Covered by `Hero.test.tsx` ("shows \" Knife\" in the caption only on wide screens").
- **Pair 3 (2026-12-06, at the owner's request).** Its render is the owner's fixed one, with the whole glove in frame (same scale, the camera raised, so the cuff is no longer cut off), and its places are refitted so the whole glove shows: on the desktop stage from 3% to 97% of its height, on the phone stage below the controls.
- **Pair 7 (2026-12-06, at the owner's request).** Replaced by the owner's re-render with corrected light on the gloves and a new camera (held, yaw 45, pitch 30), and placed to match: on the desktop stage the pair runs from about 5% to 93% of its height, on the phone stage below the controls.
- **Desktop places of pairs 2, 5, 7, 8 and 9 (2026-12-06).** Moved and resized to match the owner's edits on the design canvas; their phone places are unchanged.
- **Renders from the viewer's cloth fix (2026-12-06, at the owner's request).** All ten renders were re-made after a viewer fix to the gloves' cloth and light, with the same cameras and framing, so every place stays. Pairs 1, 8 and 9 changed the most, 3 and 10 a little; 5 and 7 encode to the same files as before. All are WebP at quality 80 (alpha 90), as at the start; pair 4 is cropped as before.
- **Pair 4.** The canvas crops its render in the browser (`object-view-box`, Chrome only). The file itself is cropped instead (12.09% off the left, 11.54% off the bottom, both empty), and its phone place converted to match.
- **Autoplay stops only on Pause (2026-12-06, at the owner's request).** R10's stops for the mouse over the picture and keyboard focus in the hero are removed: the pair changes on until Pause is pressed (or the tab is hidden, or motion is reduced). Pause stays the way to stop it. Covered by `Hero.test.tsx` ("keeps playing while the mouse is over the picture or the focus is in the hero").
- **Counter and playback line (2026-12-06, at the owner's request).** The counter is semibold with the current number in green; the playback line is 3 px tall from 768 px (scaled with `--u` from 1440 px) and its finished segments are green at 35% instead of white at 25%.
- **Stepping before the next render is ready.** Only autoplay waits for the next render (R9); Previous, Next and a swipe change at once.
- **Glint.** Its mask is the render file the preloader decoded, so it costs no extra download.

Follow-ups:

- Wear tags for pairs 4 to 10 (MW placeholders in `heroPairs.ts`), and any pair swaps or size changes.
- `docs/design/hero-studio-pair.md` still lists the old pairs 7 and 8 (pull request 51 updates the list).
- Reduced motion was checked by the tests and by reading the CSS, not in a browser with it emulated.

## Audit

**Date:** 2026-12-06 · **Branch:** 034-website-hero-studio-pair · **Commit:** db7dac6
**Verdict:** Pass with follow-ups

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Heading and the two Browse links; a press navigates | Pass | `website/src/components/Hero.test.tsx:63`, `website/src/pages/ImageClicks.test.tsx:28`, `website/src/meta/prerender.test.ts:358`; `npm test` |
| 2 | Pair 1 first: caption, counter, `alt` | Pass | `Hero.test.tsx:70`; `npm test` |
| 3 | Next to pair 2, Previous from 1 to 10 | Pass | `Hero.test.tsx:79` and `:91` (with motion); `npm test` |
| 4 | Changes 5 s after the first render loads; Pause holds it and becomes Play | Pass | `Hero.test.tsx:100`, `:118`; `npm test` |
| 5 | Reduced motion: no change after 10 s, no Pause | Pass | `Hero.test.tsx:161`; `npm test` |
| 6 | Pattern 560, No finish with no tag, tags in green | Pass | `Hero.test.tsx:193`; `npm test` |
| 7 | Every pair's pictures load; 10 pairs | Pass | `Hero.test.tsx:227` (10 pairs, 20 distinct renders) and `:233` (door pictures); in the built site at 1440 × 900 all 30 pictures of the 10 pairs loaded, no failed request. Two renders per pair, not four files: the door pictures are the catalog's (recorded deviation) |
| 8 | Old icons gone, nothing imports them | Pass | `git ls-files 'website/src/assets/hero/*.png'` prints nothing; `grep -rn "assets/hero/glove-\|assets/hero/knife-" website/src` finds nothing |
| 9 | Every hero keyframe animation off under reduced motion | Pass | `website/src/index.css`: all 8 `hero-*` keyframes are hidden or set to `animation: none` in the last `prefers-reduced-motion: reduce` block |
| 10 | Lint, tests, build | Pass | see below |
| 11 | Matches the canvas at 1440 × 900 and 375 × 812 | Pass | `vite preview` of the build, screenshots at both sizes; differences are the recorded ones (heading, Browse arrows, door pictures, counter, playback line, spacing below) |

| Check | Command | Result |
| --- | --- | --- |
| Lint | `npm ci && npm run lint` in `website/` | Pass (exit 0) |
| Tests | `npm test` | Pass (exit 0; 34 files, 550 tests) |
| Build | `npm run build` | Pass (exit 0) |
| Secret scan | `gitleaks git --log-opts="main..034-website-hero-studio-pair"`, `gitleaks dir .` | Pass (no leaks, 21 commits) |
| Public exposure | manual review of `git diff main...034-website-hero-studio-pair` and `git log` | Pass |
| Design conformance | manual review | Pass |

**Findings**
- (follow-up) The criterion table in Implementation notes has line numbers from before the later changes (for example `Hero.test.tsx:61` is now `:63`, `:205` is now `:227`) and still says 40 distinct files; the table above has the current ones.
- (follow-up) The data model block above still shows `door` as two strings and `held` without `ratio`; both changes are recorded in Implementation notes but the block itself was not updated.
- (follow-up) Wear tags for pairs 4 to 10 are still MW placeholders.
- (follow-up) From 1280 to 1439 px most captions wrap to two lines (recorded).
- (follow-up) Reduced motion was checked by tests and by reading the CSS, not in a browser with it emulated.
- (follow-up) `docs/design/hero-studio-pair.md` gets a one-line rename here; it merges cleanly with the open pull request 51 that edits the same file.
- (follow-up) The door pictures come from the image bucket at runtime (with the game's picture as fallback), so the doors depend on that host being reachable.
