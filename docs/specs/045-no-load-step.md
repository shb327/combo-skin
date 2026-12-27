# 045: Open the 3D view at once on phones

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 045-no-load-step

## Summary

On a phone, the first 3D view of a visit takes three steps: "View in 3D", then "Load 3D view" under a message about the 34 MB download, then turning the phone. With a mouse it takes one. This removes the middle step: the click on "View in 3D", or the playground's "Try it in 3D", starts the load on every device.

## Goals and non-goals

**Goals**

- On phones and tablets, and in narrow windows, the 3D view starts loading on the first click.

**Non-goals**

- Browsers asking to save data, which still get the message first.
- A window opened from its address, which still waits for a click on every device: its visitor hasn't asked for the 3D view yet.
- Any change to the rotate screen, the loader or the terms page, which still names the 34 MB.

## Context

- `website/src/viewer/webgl.ts`: `needsDataWarning()` is true when the browser asks to save data, or for `(max-width: 767px), (pointer: coarse)`. `ViewerHost.tsx` passes it with every opening, and `state.ts` turns the first one of a visit into the `warning` phase.
- `website/src/viewer/ViewerWindow.tsx` and `website/src/components/PlaygroundSection.tsx` draw that phase. A window opened from its address has it too, with the button alone unless the download message is also due.
- The rotate screen (spec 043) followed that phase on an upright phone. Its text came into a live region already in the window; now the window opens with it.

## Requirements

- R1. "View in 3D" and "Try it in 3D" start the load at once, whatever the screen or the pointer.
- R2. When the browser asks to save data, the first opening of a visit still shows the 34 MB message with "Load 3D view" and "Cancel", and loads nothing before the click.
- R3. A window opened from its address still shows "Load 3D view" and loads nothing before the click. Without data saving it shows no download message, on a phone too.
- R4. On an upright phone the window opens on the rotate screen, whose lines are read out with the window.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| The step on phones | Removed: the click on "View in 3D" is the visitor's yes, and Close stops the load | Kept: with the rotate screen it is a third step. The size in the button or the loader: more to read, and the rotate screen covers the loader |
| Data saving | The message stays | Removed there too: that visitor has asked for less data |
| Announcing the rotate screen on opening | It is also the dialog's description while it shows | The live region alone: text there from the start is often not read out |

This replaces the message on small and touch screens from specs 016 (R8) and 018 (R13), and the order in spec 043's R5 where no message shows.

## API / data model

None.

## Security

- S1. Nothing 3D loads before a click on the site, as before.

## Acceptance criteria

1. `needsDataWarning()` is false on a narrow or touch screen, and true when the browser asks to save data.
2. On a phone, "View in 3D" shows the iframe at once, with no "Load 3D view".
3. On a phone, "Try it in 3D" does the same.
4. With data saving, both show the message first, once per visit, and load nothing before "Load 3D view".
5. A window opened from its address on a phone shows "Load 3D view" without the message, and no iframe before the click.
6. An upright phone's window opens on the rotate screen, with the 3D view behind it; the dialog is described by its lines, and no longer once sideways.
7. In `website/`: `npm run lint`, `tsc -b`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 | `src/viewer/webgl.test.ts` |
| 2, 4, 5 | `src/viewer/ViewerWindow.test.tsx` |
| 3, 4 | `src/pages/Playground.test.tsx` |
| 6 | `src/viewer/RotateScreen.test.tsx`, and in Chrome with touch emulation |
| 7 | The commands |

## Open questions

None.

## Implementation notes

No deviations.

| Criterion | Covered by |
| --- | --- |
| 1 | `src/viewer/webgl.test.ts:42`, `:47` |
| 2 | `src/viewer/ViewerWindow.test.tsx:643` (four screens) |
| 3 | `src/pages/Playground.test.tsx:559` |
| 4 | `src/viewer/ViewerWindow.test.tsx:663`; `src/pages/Playground.test.tsx:569` |
| 5 | `src/viewer/ViewerWindow.test.tsx:652` |
| 6 | `src/viewer/RotateScreen.test.tsx:31`, `:113`; in Chrome with touch emulation, from "View in 3D" to the drawn view sideways, and the playground upright |
| 7 | Lint, `tsc -b`, 759 tests and the build pass |

Not checked: a real phone or its screen reader.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
