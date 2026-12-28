# 046: A way back on the browse pages

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** nav-back

## Summary

The browse pages go down in levels, but nothing on them leads back up: only the browser's Back button, and the logo for Home. This adds one link above the title of every browse page, an arrow and the name of the page one level up.

## Goals and non-goals

**Goals**

- One click up from every glove and knife page, on desktops and phones, with or without the page's script.

**Non-goals**

- A visible breadcrumb trail.
- The home page, the documents and the "not found" pages.
- Any change to the look of the titles, the cards or the app bar.

## Context

- `website/src/App.tsx`: the levels are Home, a kind (`/gloves`), a type (`/gloves/specialist`) and a finish's combos (`/gloves/specialist/mogul/combos`); the same for knives.
- `website/src/pages/SearchGloves.tsx`, `SearchKnives.tsx`, `Combos.tsx` and `website/src/components/FinishGrid.tsx` draw them. None links up.
- `website/src/meta/prerender.ts`: works out each page's trail for its `BreadcrumbList` and for a line of links at the end of its HTML. It calls the first level "Combo Skin".

## Requirements

- R1. Every kind, type and combos page has a link above its title to the page one level up: Home, "Gloves" or "Knives", or the type.
- R2. The link's name and address are those of that level in the page's `BreadcrumbList`, whose first level is now called "Home".
- R3. The prerendered HTML has the same link above its title.
- R4. The keyboard reaches the link, focus shows as on the site's other links, and its accessible name says it goes back ("Back to Gloves").
- R5. The title and what is below it move down by at most 28 px on a desktop and 12 px on a phone, and otherwise look the same.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| The way back | An arrow and the name of the level above | A breadcrumb trail: it repeats the title, and long names are cut on a phone. An arrow with a trail: busier |
| Room | 26 px above the link and 12 px below on a desktop, 20 px and 8 px on a phone; 4 px more below it on combos pages, whose panel has no line spacing of its own | In the gap that was there, moving nothing: too tight. More room, or a grey button: moves the cards further, and the button competes with the combos page's panel |
| Look | 14 px, medium, white at 60%, white on hover and focus; the arrow lines up with the title | The accent colour: kept for actions |
| Names and links | One function gives the trail to the page and to the prerender | Names written in each page: they could drift from the `BreadcrumbList` |
| The first level's name | "Home" in the link, the `BreadcrumbList` and the HTML's line of links | "Combo Skin": says less about where the link goes |
| Where the link goes | Always one level up | The browser's previous page: wrong for a visitor who came from a search or a shared link |

## API / data model

None.

## Security

- S1. Names stay escaped in the prerendered HTML, and it gains no inline script or style.

## Acceptance criteria

1. `/gloves` and `/knives` have a "Back to Home" link to `/`, above the title.
2. A glove type's and a knife type's page link back to `/gloves` and `/knives`.
3. A glove finish's and a knife finish's combos page link back to their type's page, while the combos load too.
4. The home page, a document and an unknown page have no such link.
5. The link is a real link that Tab reaches, and a click on it opens the level above.
6. Each level's prerendered HTML has the link before its `h1`, with the name and address of the second-last level of its `BreadcrumbList`, and the page the app draws has the same link.
7. The `BreadcrumbList` and the HTML's line of links start with "Home".
8. At 1440 px wide the title is at most 28 px lower than before, and at 390 px wide at most 12 px; no page scrolls sideways.
9. In `website/`: `npm run lint`, `tsc -b`, `npm test` and `npm run build` exit 0.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 5 | `src/components/BackLink.test.tsx` |
| 6 | `src/meta/prerender.test.ts` and `src/meta/prerenderedText.test.tsx` |
| 7 | `src/meta/prerender.test.ts` |
| 8 | Measured in Chrome at 1440 and 390 px wide |
| 9 | The commands |

## Open questions

None.

## Implementation notes

No deviations. The HTML's line of links stays at its end; only its first name changed.

| Criterion | Covered by |
| --- | --- |
| 1, 2 | `src/components/BackLink.test.tsx:18` |
| 3 | `src/components/BackLink.test.tsx:18`, `:28` |
| 4 | `src/components/BackLink.test.tsx:40`; `src/meta/prerender.test.ts:763` |
| 5 | `src/components/BackLink.test.tsx:48` |
| 6 | `src/meta/prerender.test.ts:751`; `src/meta/prerenderedText.test.tsx:88` |
| 7 | `src/meta/prerender.test.ts:722` |
| 8 | Chrome, both kinds, every level: 24 px lower at 1440 px wide and 8 px at 390 px, and 28 px and 12 px on combos pages; nothing scrolls sideways |
| 9 | Lint, `tsc -b`, 783 tests and the build pass |

Not checked: a real phone.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
