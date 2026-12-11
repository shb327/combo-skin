# 029: Mobile polish

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 029-mobile-polish

## Summary

The website was designed mostly on desktop, and on phones a few things look or feel unfinished. This fixes them before the site goes live, without changing desktop.

## Goals and non-goals

**Goals**

- The fixes below, on phones: screens under 768 px wide, checked at 375, 390 and 430 px.

**Non-goals**

- Any change to desktop.
- The 3D viewer itself, which is its own repository.
- Phones held sideways (the tall top bar, Close over a bright sky), and the gap above the home page's footer.
- Focus rings, the `hover:` rules, the legal pages' wording, and the look of "View in 3D".

## Context

Phones and desktop share their components: the base classes are the phone's, and desktop's start at `md:` (768 px) or, in the 3D views, `roomy:` (768 px wide and 500 px tall).

- `website/src/components/ItemCard.tsx`, `FinishGrid.tsx`: "20 available · 572 combos" wraps on some cards and not on others, and a card doesn't fill its row. A finish without combos has no count strip.
- `website/src/components/Search.tsx`: the phone's overlay and the desktop's dropdown both render an input with the same ref, so opening the search on a phone focuses the hidden desktop one: no keyboard. The page behind the overlay scrolls.
- `website/src/viewer/ViewerControls.tsx` (agent search), `Picker.tsx` (finish search), `LookControls.tsx` (pattern): 14 px inputs. iOS Safari zooms the page in on focusing a field under 16 px, which pushes the 3D window's Close off the screen.
- `website/src/viewer/ComboViewer.tsx`: the viewer's canvas takes every touch, and touch does nothing in it, so a swipe on the playground's view doesn't scroll the page.
- `website/src/viewer/ViewerWindow.tsx`: on a phone the playground is a row of buttons, a 3:4 view and five rows of controls, taller than the screen.
- `website/src/pages/Combos.tsx`: the finish's name is cut to one line. More than half of the finishes don't fit.
- `website/src/components/PlaygroundSection.tsx`, `website/src/pages/Home.tsx`: the green box around a highlighted word is taller than its line, so it touches the lines around it.
- `website/src/viewer/ViewerWindow.tsx`: the second row of controls appears once the viewer answers, so the view shrinks and its loader jumps.
- `website/src/components/ComboPictures.tsx`, `Search.tsx`: "View in 3D" is 28 px tall to tap; the search icon sits 10 px in from the content's right edge.

## Requirements

All on phones only, unless said otherwise.

- R1. **Equal cards.** On `/gloves` and `/knives`, and on each type's page, all cards on a page have the same height. A type's two counts are on two lines. Once the counts have loaded, a finish without combos says "No combos yet" where the others show their count.
- R2. **Search.** Tapping the search icon opens the search with its field focused and the keyboard up. The page behind doesn't scroll while the search is open.
- R3. **No zoom.** Focusing any text field doesn't zoom the page, also on a phone held sideways.
- R4. **Scrolling past the playground.** On touch-first devices, a swipe that starts on the playground's 3D view scrolls the page.
- R5. **The playground fits.** With the playground's top under the top bar, its view, Close and all its controls are on the screen at once, on an iPhone 17 in Safari with its toolbar showing. The gloves and knife pickers cover the whole playground, so their grids don't shrink with the view.
- R6. **Full names.** A combos page shows its finish's whole name, on more lines when needed.
- R7. **Highlights.** The green boxes in "Make your own combo" and "The story behind combo.skin" don't touch the lines around them.
- R8. **No jump.** The 3D window's view keeps its size while it loads.
- R9. **Tap areas.** "View in 3D" and the search icon can be tapped in an area at least 44 px tall, and the search icon's right edge lines up with the content's. They look the same.
- R10. **Agent names.** The 3D views' agent list and its button show an agent's name without its unit ("Lt. Commander Ricksaw", not "Lt. Commander Ricksaw | NSWC SEAL"), so each fits on one line.
- R11. **Desktop.** Nothing changes from 768 px wide, except R3 and R4 on touch devices.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Type counts (R1) | Always two lines, in a strip two lines tall from the start | One line in smaller text: doesn't fit "20 available · 572 combos" at 375 px. Only stretching the cards: rows would still differ |
| Finishes without combos (R1) | "No combos yet", the combos pages' own words | An empty strip: looks like a mistake |
| Search focus (R2) | One ref per input; the tapped button focuses its own in the tap itself, as iOS asks for before it opens the keyboard | Focusing in an effect: iOS may not open the keyboard |
| Scroll lock (R2) | A class on `<html>` that hides overflow under 768 px, so turning the phone can't leave the page locked | An inline style, as the 3D window has: it would also lock desktop |
| Zoom (R3) | 16 px text in every text field below `roomy:` | `maximum-scale=1` in the viewport: it stops visitors zooming on purpose in some browsers |
| Swipes (R4) | `pointer-events: none` on the playground's iframe on touch-first devices; the window over a card's page is left as it is | Changing the viewer: not needed, since touch does nothing in it |
| Fitting (R5) | The view takes the screen's height left by the top bar and the controls, between 240 px and today's 3:4; Full screen and Close sit over its top corner on a dark backing | Dropping controls: all are used |
| Reserved space (R8) | The controls are two rows tall from the start | Two rows of disabled placeholders: more to keep in step with the viewer |
| Agent names (R10) | Hidden on phones only; the search still finds an agent by its unit | Two lines for long names: they look untidy |
| Tap areas (R9) | An invisible area around the button | Bigger buttons: their look is settled |

A phone with a shorter screen (an iPhone SE) keeps the 240 px view and scrolls.

## API / data model

None.

## Security

- S1. The playground's iframe keeps its sandbox, and the page's messages to and from the viewer don't change.

## Acceptance criteria

1. At 375, 390 and 430 px, all cards have the same height on `/gloves`, on `/knives`, and on a type page with finishes both with and without combos, which say "No combos yet".
2. In Safari on the iPhone 17 simulator, tapping the search icon focuses the phone's field and shows the keyboard, and a swipe on the overlay leaves the page where it was.
3. In Safari on the iPhone 17 simulator, focusing the agent search, the finish search and the pattern field leaves the page's zoom as it was.
4. In Safari on the iPhone 17 simulator, a swipe up on the playground's 3D view scrolls the page.
5. In Safari on the iPhone 17 simulator, one screenshot shows the playground's view, Close and all its controls; another shows a picker over the whole playground.
6. At 375 px, the combos page of Specialist Gloves | Chocolate Chesterfield shows the whole name, with nothing cut off.
7. At 375, 390 and 430 px, screenshots show space between both green boxes and the lines above and below.
8. At 375 px, the 3D window's view has the same height from "Load 3D view" until the combo is drawn.
9. At 375 px, "View in 3D" and the search icon answer a tap anywhere in an area at least 44 px tall; the icon's right edge is 16 px from the screen's.
10. At 375 px, every agent's name is on one line in the list, with no unit.
11. At 1440 px, screenshots of the home, gloves, type, combos, 3D window and playground pages are the same before and after.
12. `npm run api:types:check`, `npm run lint`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 | Vitest: the cards' text with and without combos. Browser: measured heights |
| 2 | Vitest: each button focuses its own field; the page is locked only while the search is open. Simulator |
| 3 | Vitest: every text input in the source has 16 px text below `roomy:`. Simulator |
| 4 | Vitest: the playground's iframe has the touch rule, a card's window doesn't. Simulator |
| 5 | Simulator screenshots |
| 6 | Vitest: the name isn't truncated on phones. Browser |
| 7 | Browser screenshots |
| 8 | Browser: measured heights |
| 9 | Vitest: the existing "View in 3D" tests still pass. Browser: `elementFromPoint` at the areas' edges |
| 10 | Vitest: the unit is hidden on phones. Browser: measured heights |
| 11 | Browser screenshots at 1440 px, before and after |
| 12 | In `website/`: `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build` |

## Open questions

None.

## Implementation notes

Built as designed, except:

- **The search lock (R2).** With its keyboard up, iOS moves the whole page under a swipe, whatever its overflow, and took the search off the screen. So the search's contents also take the height left above the keyboard, and a swipe only scrolls them. The focus itself also scrolled the page in Safari, so it is told not to. Its field has no autocorrect, which changed the names typed.
- **Swipes on the view (R4).** Safari ignores `pointer-events: none` on the iframe for scrolling, so a transparent cover over it takes the swipe instead, on touch-first devices.
- **Agent names (R10).** Added by the owner during the work. Two pairs of agents ('Two Times' McCoy and Dragomir) now have the same name in the phone's list, told apart by their pictures.

Desktop at 1440 px (R11): every element's place and look was the same before and after on 17 views, except for new wrappers that show nothing, and the screenshots of the ten pages without moving pictures were the same to the pixel.

**Follow-ups:** phones held sideways, and the gap above the home page's footer (non-goals).

| Criterion | Covered by |
| --- | --- |
| 1 | `src/pages/FinishCards.test.tsx:50` and `:213`; measured at 375, 390, 402 and 430 px on five pages: one height per page |
| 2 | `src/components/Search.test.tsx:77` and `:85`; iPhone 17 simulator: the keyboard opens on the first tap, and a swipe leaves the page in place |
| 3 | `src/inputZoom.test.ts`; iPhone 17 simulator: no zoom on any of the three fields |
| 4 | `src/pages/Playground.test.tsx:180` and `src/viewer/ViewerWindow.test.tsx:176`; iPhone 17 simulator: a swipe on the view scrolls the page |
| 5 | `src/pages/Playground.test.tsx:190`; iPhone 17 simulator screenshots. Emulated, it fits at 375 × 812, 390 × 664, 402 × 714 and 430 × 772 |
| 6 | `src/pages/Combos.test.tsx:72`; 375, 390 and 430 px: two lines, nothing cut |
| 7 | Screenshots at 375, 390 and 430 px |
| 8 | Measured at 375 px: 620 px throughout (before: 672, then 620) |
| 9 | `elementFromPoint` at 375 px: both 44 px tall; the top bar is still 72 px, and "View in 3D" still 28 px to the eye |
| 10 | `src/viewer/ViewerControls.test.tsx:259`; 375 px: all 63 agents on one line |
| 11 | The comparison above |
| 12 | All four exit 0: 35 test files, 560 tests |

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
