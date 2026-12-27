# 044: Tap to swing on touch screens

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 044-tap-to-swing

## Summary

With a mouse, a click on the 3D view swings the knife. On a phone, a press on the view does nothing: only the buttons under it play. A tap on the view now plays the light swing, and a long press the inspect.

## Goals and non-goals

**Goals**

- A tap swings and a long press inspects, on touch-first devices, in a combo's window and in the playground.

**Non-goals**

- A gesture for the heavy swing: its button stays the way to play it on touch.
- A hint on screen, any change of look, or any change with a mouse or keyboard.
- A change in the viewer.

## Context

- `website/src/viewer/ViewerWindow.tsx`: `WindowBody` draws the viewer's iframe and plays the actions by message (`ViewerCommands.play`). In the playground a transparent `[data-swipe-cover]`, displayed on touch-first devices only, lies over the iframe so that a swipe scrolls the page. The combo's window has none, so touches go to the iframe, where the viewer ignores them.
- `website/src/viewer/ViewerControls.tsx`: `offersAction`, private to it, says which actions the viewer can play for the knife drawn. The map and agent lists close when they lose the focus; the playground's picker closes on a press elsewhere.

## Requirements

- R1. On a touch-first device, a tap on the drawn view plays the light swing, and a finger held for 450 ms plays the inspect, once, while it is still down.
- R2. A swipe, a scroll or a second finger plays nothing. In the playground a swipe still scrolls the page.
- R3. A gesture plays only what its button could: nothing while a load runs, and nothing the viewer can't play for the knife drawn.
- R4. With the map or agent list or a picker open, a tap on the view only closes it.
- R5. Quick taps don't zoom the page, and a long press selects nothing and opens no menu.
- R6. The buttons, the mouse and the keys work as before.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Where | The transparent cover, now in the window too, sending the messages the buttons send | In the viewer: a second project to release, and the playground's cover would hide it |
| Tap | Light swing, as the left click | Inspect: a press means attack in the game |
| Long press | Inspect | Nothing: the view has no other use for a held finger, and the button is there for who doesn't find it. Heavy swing: it has a button, and inspect is what shows the finishes |
| When a tap plays | As the finger lifts | As it lands: every swipe and long press would start with a swing |
| Tap or swipe | A move of over 10 px is a swipe | No limit: a finger is never quite still |

## API / data model

None.

## Security

- S1. Messages go to the viewer's origin only, as the buttons' do.

## Acceptance criteria

1. A tap on the cover sends one light swing and no inspect.
2. A press held 450 ms sends one inspect, and lifting the finger sends nothing more.
3. A move of over 10 px, a cancelled press or a second finger sends nothing.
4. Nothing is sent before the combo is drawn, while a change loads, or for an action the knife lacks.
5. With the agent list open, a tap closes it and sends nothing; the next one swings. With a playground picker open, a tap sends nothing.
6. The cover is displayed on touch-first devices only, turns off double-tap zoom and selection, and prevents the context menu.
7. In the playground a tap swings, and the swipe cover still leaves scrolling to the page.
8. In a browser with touch emulation, a tap and a long press visibly play in the hosted viewer.
9. In `website/`: `npm run lint`, `tsc -b`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 7 | `src/viewer/TouchCover.test.tsx`; for 7 also `src/pages/Playground.test.tsx` |
| 8 | Manual, in Chrome |
| 9 | The commands |

## Open questions

None.

## Implementation notes

No deviations. The cover is `website/src/viewer/TouchCover.tsx`, marked `[data-touch-cover]` in place of `[data-swipe-cover]`; `offersAction` moved to `features.ts`, which the window and its controls share.

| Criterion | Covered by |
| --- | --- |
| 1 | `src/viewer/TouchCover.test.tsx:55` |
| 2 | `src/viewer/TouchCover.test.tsx:64` |
| 3 | `src/viewer/TouchCover.test.tsx:76` |
| 4 | `src/viewer/TouchCover.test.tsx:97`, `:114` |
| 5 | `src/viewer/TouchCover.test.tsx:124`, `:143` |
| 6 | `src/viewer/TouchCover.test.tsx:135` |
| 7 | `src/viewer/TouchCover.test.tsx:143`; `src/pages/Playground.test.tsx`, "lets a swipe on the view scroll the page" |
| 8 | Checked in Chrome with touch emulation at 844x390: a tap swings, a press held inspects and goes on after the finger lifts, a swipe plays nothing |
| 9 | Lint, `tsc -b`, 754 tests and the build pass |

Not checked: a real phone, above all Safari's own long press and double tap.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
