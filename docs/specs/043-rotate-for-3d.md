# 043: Ask phones to rotate for View in 3D

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** rotate-3d

## Summary

On a phone held upright, the first-person view in the "View in 3D" window is tall and narrow, so the knife and gloves don't fit well. Held sideways, it looks right. So on an upright phone the window asks the visitor to rotate the phone: one big icon and a line of text over the loading 3D view, gone by itself once the phone is sideways.

## Goals and non-goals

**Goals**

- An upright phone shows the rotate screen over the 3D view in a combo's window; a sideways one shows the combo.
- The 3D view loads behind it, so it is ready when the phone turns.

**Non-goals**

- Changing the view's field of view, or the window's layout on a phone held sideways.
- The home page's playground, tablets, desktops, or any page behind the window.
- Turning or locking the screen from code.

## Context

- `website/src/viewer/ViewerWindow.tsx`: `WindowShell` is the dialog with its name row (name, rating, "Full screen", "Close") and the body of the open attempt; the playground uses it `inline`. `WindowBody` holds the iframe, the loader, the messages and the controls. `touchFirst()` is `(hover: none) and (pointer: coarse)`, read once.
- `website/src/viewer/state.ts`: an attempt's phase is `warning` (the 34 MB message a phone gets on the first window of a visit), `loading`, `loaded` or `error`. Nothing 3D loads during `warning`.
- `website/src/index.css`: below 768 px wide or 500 px tall the window fills the screen; `short` is the sideways phone's layout.
- `website/src/test/viewer.ts`: `stubMatchMedia` answers media queries with fixed values; nothing there changes them during a test.

## Requirements

- R1. In a combo's window, while the 3D view loads or is drawn, a touch-first device held upright whose width is under 768 px shows the rotate screen over everything in the window but "Close".
- R2. It shows, in the middle, one icon (a phone caught mid-turn with two curved arrows), then "Rotate your phone to see the combo", then, smaller and grey, "Turn off rotation lock if the screen doesn't turn."
- R3. The name, the rating, "Full screen" and the controls are not shown or reachable while it shows. "Close", Escape and Back close the window as ever.
- R4. It goes when the phone is turned sideways and comes back when it is turned upright, with no reload of the 3D view, which loads behind it from the start.
- R5. The 34 MB message comes first and looks as before; the rotate screen follows "Load 3D view". An error shows instead of the rotate screen.
- R6. It never shows on a tablet held upright (768 px wide or more), on a device with a mouse, or in the playground.
- R7. Both lines are real text, announced to screen readers when the screen appears. The icon is hidden from them. Focus goes to "Close" when it appears.

## Design

The approved look: the site's background, the icon about 40% of the screen's width with the phone in white and the arrows in the accent green, the first line in white and semibold, the second in grey.

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| When | One media query, `(hover: none) and (pointer: coarse) and (orientation: portrait) and (max-width: 767px)`, followed while the window is open | CSS alone: it can't move the focus or make the controls unreachable |
| Icon | An inline SVG in `RotateScreen.tsx` | The icon set's rotate icons: no clear phone turning sideways |
| Drawing | A tilted phone, an arrow at two corners | An upright phone between arrows reads as "refresh"; an upright and a sideways phone is two things to read |
| Rotation-lock line | Shown | Left out: with the lock on, nothing turns and nothing says why |
| The body behind | Stays mounted, `inert` | Unmounting it: the 3D view would load again at each turn |
| The 34 MB message | Before the rotate screen | The rotate screen first: the download would wait for the turn, or start without the visitor's yes |
| Announcement | An `aria-live="polite"` region always in the window, filled when the screen shows | A region added with its text: often not read out |

## API / data model

None.

## Security

- S1. No new request, storage or dependency. The icon is markup in the bundle, so the site's content security policy stays as it is.

## Acceptance criteria

1. On an upright phone, after "Load 3D view", the window shows both lines and the icon, with the 3D view's iframe behind.
2. On a phone held sideways, a desktop (also one with a narrow window) and an upright tablet, the lines are not shown.
3. Turning the phone sideways hides the screen and turning it back shows it, with the same iframe throughout.
4. While it shows, the name row's name and "Full screen" are hidden, the body is `inert`, the focus is on "Close", and "Close" closes the window. Sideways, all are back.
5. The 34 MB message shows without the rotate screen; so does an error.
6. The playground never shows it on an upright phone.
7. The lines are in a polite live region that is in the window before they are; the icon is `aria-hidden`.
8. In a browser at 390x844 the screen matches the approved look; at 844x390 the combo fills the window as before.
9. In `website/`: `npm run lint`, `tsc -b`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 5, 7 | `src/viewer/RotateScreen.test.tsx` |
| 6 | `src/viewer/RotateScreen.test.tsx`, on the home page |
| 8 | Manual: Chrome with touch emulation at both sizes |
| 9 | The commands |

## Open questions

None.

## Implementation notes

No deviations. The media query and its hook are in `website/src/viewer/uprightPhone.ts`, apart from the component, as the lint rules ask. `stubScreen` in `website/src/test/viewer.ts` is a screen the tests can turn.

| Criterion | Covered by |
| --- | --- |
| 1 | `src/viewer/RotateScreen.test.tsx:32` |
| 2 | `src/viewer/RotateScreen.test.tsx:47` (four devices) |
| 3 | `src/viewer/RotateScreen.test.tsx:56` |
| 4 | `src/viewer/RotateScreen.test.tsx:71` |
| 5 | `src/viewer/RotateScreen.test.tsx:93`, `:104` |
| 6 | `src/viewer/RotateScreen.test.tsx:126` |
| 7 | `src/viewer/RotateScreen.test.tsx:113` |
| 8 | Checked in Chrome with touch emulation at 390x844 and 844x390, turning both ways with the 3D view drawn; also a tablet at 768x1024 and a desktop at 1440x900, without the screen |
| 9 | Lint, `tsc -b`, 746 tests and the build pass |

Not checked: a real phone, with its browser bar, notch, rotation lock and screen reader.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
