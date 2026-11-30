# 028: An easier-to-see "View in 3D" button

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 028-view-in-3d-button

## Summary

Visitors find the "View in 3D" button on the combo cards hard to see: most screenshots are bright (a white city under a pale sky), and the button is small 60% white text with a faint shadow in the screenshot's top-right corner. This makes it a little bigger, gives its hover look a slightly stronger shadow, and shows that hover look whenever the pointer is anywhere on the card, on devices that hover. It stays the same button, just easier to spot.

## Goals and non-goals

**Goals**

- A slightly bigger button text and icon, at every width.
- A slightly bigger and darker shadow in the hover look, as well as the fully white text it has today.
- The hover look whenever the pointer is over any part of the combo card, not only over the button.
- None of that on devices without hover: a tap on a card never leaves the button in its hover look.

**Non-goals**

- A different font, colour, icon, position, background or shape for the button.
- Any change to the 3D window, its controls, the cards' own look or the logo in the screenshot's bottom-right corner.
- Making the card clickable: only the button opens the 3D window.

## Context

- `website/src/components/ComboPictures.tsx`: `ComboPictures` draws the card's screenshot and, when 3D can be offered, a wrapper at `top-2 right-2 md:top-3 md:right-3` holding `Control`: a `<button>` named "View in 3D" (`aria-label` and `title`), described by a visually hidden `<gloves> with <knife>` (`aria-describedby`), with a lucide `Box` icon (`w-4 h-4`, 16 px) and the text. Its classes: `flex items-center gap-1.5 px-2 py-1 rounded-md text-xs md:text-sm font-semibold text-white/60 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] hover:text-white focus-visible:text-white cursor-pointer transition-colors`. So the text is 12 px below 768 px wide and 14 px from 768 px, Montserrat 600, white at 60%; the hover and focus look is fully white with the same shadow.
- `website/src/pages/Combos.tsx`: `ComboCard` is an `<article>` with `ComboPictures`, then the title (the other item's name), the description, the rating circle and the four condition lines (glove and knife pattern, glove and knife float). Nothing in the card but the button is clickable.
- `website/src/index.css`: no focus ring anywhere (#30); a control the keyboard focuses shows its hover look through its `focus-visible:` classes.
- Tailwind CSS 4.1.18 (`website/package.json`). In this version `hover:` and `group-hover:` compile inside `@media (hover: hover)`, so they never apply on a device whose primary pointer cannot hover, and a tap cannot leave them stuck. Checked by compiling the classes with the project's `tailwindcss`.
- The site already lights a child from its card this way: `FinishGrid.tsx`, `Hero.tsx` and `ItemCard.tsx` put `group` on the card and `group-hover:` with an `in-focus-visible:` twin on the child.
- Tests (Vitest with jsdom): `src/viewer/ViewerWindow.test.tsx` checks that every button's `hover:` class has a `focus-visible:` twin and every `group-hover:` an `in-focus-visible:` one, with no outline or ring, and that closing the window leaves the focus off "View in 3D". `src/focusLook.test.ts` checks that no source uses an outline or ring utility. jsdom loads no CSS, so the look itself is checked by class and by compiling the classes, and seen in a browser.
- `website/README.md` (View in 3D) describes the button as white at about 60% opacity in the screenshot's top-right corner.

## Requirements

- R1. The button's text and icon are a little bigger than today at every width; its font, weight, colours, icon, padding and position are unchanged.
- R2. The button's hover look is fully white text (as today) with a slightly bigger and darker shadow than at rest.
- R3. On a device that hovers, the pointer over any part of the combo card (screenshot, title, description, rating, pattern and float lines) shows the button in its hover look, the same as the pointer over the button itself.
- R4. Only the button opens the 3D window. A click anywhere else on the card does what it does today (nothing).
- R5. On a device that cannot hover, the button never shows its hover look from a tap, on the card or on the button.
- R6. Keyboard focus on the button shows the hover look, with no outline or ring. Closing the 3D window does not move the focus back to the button.
- R7. The button's accessible name stays "View in 3D", and its description `<gloves> with <knife>`.
- R8. Nothing else on the site changes: the 3D window and its controls, the card's own look and the logo in the screenshot.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Text size | `text-sm md:text-base`: 14 px below 768 px, 16 px from 768 px (was 12 px and 14 px), one Tailwind step up at each width | 13 px and 15 px: too small a change to fix the feedback. Two steps up: no longer "a little" |
| Icon size | `size-4.5 md:size-5`: 18 px and 20 px (was 16 px at both), keeping the icon a little taller than the text as today | Leaving the icon at 16 px: it would look shrunk next to the bigger text |
| Spacing and position | Unchanged: `gap-1.5 px-2 py-1`, wrapper at `top-2 right-2 md:top-3 md:right-3`. The button grows by its text's line height (24 px to 28 px tall below 768 px, 28 px to 32 px from 768 px) | Bigger padding: the button has no background, so padding adds no visibility |
| Shadow at rest | Unchanged: `drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]` | |
| Shadow in the hover look | `drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]`: 1 px more blur, from 60% to 80% black | A wider offset or blur (2 px, 4 px): reads as a glow, not the same button |
| Hover on the whole card | `group` on the card's `<article>`; on the button, each hover-look class as `hover:`, `group-hover:`, `focus-visible:` and `in-focus-visible:` (the site's existing pattern and its focus-look test) | A React hover state on the card: more code, and it would need its own hover-only check. CSS `:has()` on the card: not the site's pattern |
| Hover only on devices that hover | Tailwind 4's own `hover:` and `group-hover:`, which compile inside `@media (hover: hover)`; a test compiles the button's classes with the project's Tailwind and fails if any hover rule is outside that query (for example after an upgrade that changes it) | A custom `@custom-variant`: duplicates what this version already does |
| Transition | `transition-[color,filter]` with Tailwind's default 150 ms, so the shadow changes as smoothly as the colour | `transition-colors` alone: the shadow would jump while the colour fades |
| Clicks on the card | Unchanged: the card has no click handler and no pointer cursor; only the button has `cursor-pointer` | A card-wide click: not asked for, and it would catch clicks meant for selecting text |
| README | The View in 3D section says the button grows to its hover look when the pointer is on its card, on devices that hover | |

Before and after screenshots are shown to the owner during review and are not committed.

## API / data model

None.

## Security

- S1. No new dependency and no new request: the button still loads nothing of the 3D viewer before a click.
- S2. Nothing in this change runs on the API, the admin or the deploy tooling.

## Acceptance criteria

1. On a combo page with WebGL2, "View in 3D" has `text-sm md:text-base` and its icon `size-4.5 md:size-5`; the rest of its classes are those of Context except the transition (Design) and the hover-look classes of criteria 2 and 3. In a browser, its computed font size is 14 px at 375 px wide and 16 px at 1280 px wide, the icon 18 px and 20 px, the colour `rgba(255, 255, 255, 0.6)` at rest, and its position in the screenshot's corner is unchanged.
2. The button has `text-white` and `drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]` as `hover:`, `group-hover:`, `focus-visible:` and `in-focus-visible:` classes, and `transition-[color,filter]`. In a browser at 1280 px wide, with the pointer on the button, its computed colour is `rgb(255, 255, 255)` and its filter `drop-shadow(rgba(0, 0, 0, 0.8) 0px 1px 3px)`.
3. The card's `<article>` has `group`, and it is the button's nearest `.group` ancestor. In a browser at 1280 px wide, with the pointer on the screenshot, the title, the description and a condition line in turn, the button's computed colour and filter are those of criterion 2; with the pointer off the card, those of criterion 1 and `drop-shadow(rgba(0, 0, 0, 0.6) 0px 1px 2px)`.
4. Clicking the card's screenshot, title, description and a condition line opens no dialog and leaves the address unchanged; clicking "View in 3D" opens the 3D window (as today).
5. Compiling the button's classes with the project's `tailwindcss` puts every rule with `:hover` (from `hover:` and `group-hover:`) inside `@media (hover: hover)`. In a browser emulating a phone (375 px wide, touch, `(hover: hover)` false), a tap on the card's title leaves the button at the rest look of criterion 3.
6. The button's accessible name is "View in 3D" and its accessible description `<gloves> with <knife>` (full item names).
7. The existing focus-look tests pass: every button's `hover:` class has its `focus-visible:` twin and every `group-hover:` its `in-focus-visible:` one, no outline or ring utility is used, and closing the 3D window leaves the focus off "View in 3D".
8. `git diff origin/main -- website/src` changes only `components/ComboPictures.tsx` (the button's and icon's classes), `pages/Combos.tsx` (`group` on the card) and test files; the 3D window, the card and the logo look as before in the browser.
9. `website/README.md` describes the bigger button and the card-wide hover look on devices that hover.
10. In `website/`, `npm run api:types:check`, `npm run lint`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 | Vitest: the button's and icon's classes. Manual: computed styles in the dev server at 375 px and 1280 px wide, before and after screenshots |
| 2 | Vitest: the hover-look classes. Manual: computed colour and filter with the pointer on the button |
| 3 | Vitest: `group` on the article as the button's nearest `.group`. Manual: computed styles with the pointer on each part of the card and off it |
| 4 | Vitest: clicks on the card's parts open no dialog; the existing open tests |
| 5 | Vitest: compiles the button's classes with `tailwindcss` and checks every `:hover` rule's media query. Manual: phone emulation in the dev server, `matchMedia('(hover: hover)')` false, tap on the title |
| 6 | Vitest: `getByRole('button', { name: 'View in 3D', description })` |
| 7 | Vitest: `src/viewer/ViewerWindow.test.tsx` (keyboard focus, closing) and `src/focusLook.test.ts` |
| 8 | `git diff --stat origin/main -- website/src`; manual look at the window and the card in the dev server |
| 9 | Read the README's View in 3D section |
| 10 | In `website/`: `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build` |

## Open questions

None: the design is the owner's, and the values are recorded in Design.

## Implementation notes

Built as designed, with no deviation. The button's classes are one `CONTROL` constant in `website/src/components/ComboPictures.tsx`, as `BUTTON` is in `ViewerControls.tsx`; the card's `<article>` in `website/src/pages/Combos.tsx` gains `group`.

- **Colour notation.** Chrome reports the rest colour as `oklab(0.999994 0.0000455677 0.0000200868 / 0.6)`, Tailwind 4's notation for white at 60%: the same colour as criterion 1's `rgba(255, 255, 255, 0.6)`, and unchanged from before.
- **Tailwind's stylesheet in the test.** Vitest returns an empty string for a `?raw` CSS import, so the hover-only test reads `tailwindcss/index.css` from disk, as `src/focusLook.test.ts` reads `index.css`.
- **The production build.** In `npm run build`'s CSS, each of `hover:` and `group-hover:` for `text-white` and the hover shadow sits inside `@media (hover:hover)`.
- **Browser checks** (Chrome, the dev server on the local API's published combos): every published screenshot has the same pale sky in the button's corner, so "bright" was the brightest picture overall and "dark" the darkest one in the library, whose corner is the same sky. Computed styles before and after:

  | Width | Text | Icon | Button | Rest look | Hover look (card or button) |
  | --- | --- | --- | --- | --- | --- |
  | 1280 px, before | 14 px | 16 px | 115 × 28 | 60% white, `0 1px 2px` at 60% | white on the button only, same shadow |
  | 1280 px, after | 16 px | 20 px | 130 × 32 | 60% white, `0 1px 2px` at 60% | white, `0 1px 3px` at 80%, from any part of the card |
  | 375 px, before | 12 px | 16 px | 104 × 24 | as above | white on the button only, same shadow |
  | 375 px, after | 14 px | 18 px | 117 × 28 | as above | white, `0 1px 3px` at 80%, from any part of the card |

  With the pointer on the screenshot, the title, the description, the rating, a pattern line, a float line and the card's padding in turn, the button had the hover look; off the card, the rest look; the cursor stayed `auto` on all of them, and a click on the title opened no dialog and left the address unchanged. In phone emulation (375 px, touch, `(hover: hover)` false), a tap on the title left the rest look. Tab to the button gave the hover look with no outline or box shadow; Enter opened the window and Escape closed it with the focus not on the button.
- **Follow-ups:** none.

| Criterion | Covered by |
| --- | --- |
| 1 | `src/viewer/ViewerWindow.test.tsx:100` (is a little bigger than at first); browser computed styles above |
| 2 | `src/viewer/ViewerWindow.test.tsx:111` (shows its hover look with the pointer on it, anywhere on its card, or on keyboard focus); browser computed styles above |
| 3 | `src/viewer/ViewerWindow.test.tsx:111` (`group` on the article as the nearest `.group`); browser hover on each part of the card above |
| 4 | `src/viewer/ViewerWindow.test.tsx:138` (opens the window from the button only); browser click on the title above |
| 5 | `src/viewer/ViewerWindow.test.tsx:124` (shows its hover look only on devices that hover), which compiles each hover class with the project's Tailwind; the production CSS above; phone emulation above |
| 6 | `src/viewer/ViewerWindow.test.tsx:80` (accessible name and description `A_NAME`) |
| 7 | `src/viewer/ViewerWindow.test.tsx:308` (keyboard focus), `:328` (closing leaves the focus off View in 3D), `src/focusLook.test.ts:16` and `:26`; browser keyboard check above |
| 8 | `git diff --stat origin/main -- website/src`: `components/ComboPictures.tsx`, `pages/Combos.tsx`, `viewer/ViewerWindow.test.tsx` only |
| 9 | `website/README.md`, View in 3D |
| 10 | `npm run api:types:check`, `npm run lint`, `npm test` (28 files, 446 tests) and `npm run build` exit 0 |

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
