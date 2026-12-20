# 030: Combo playground

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website (with one export file from the API's catalog tooling)
**Branch:** 030-combo-playground

## Summary

A second section on the home page, after the hero: a screenshot of Sport Gloves | Hedge Maze with Karambit | Vanilla, a heading inviting the visitor to test their own combo, and a button. The button opens the 3D window on that pair. From there the visitor swaps the gloves (a picker on the left) or the knife (a picker on the right), and each swap loads in the same 3D view, over the last frame, so the visitor never goes back to a picture. It is a fun extra beside the library, and a quick way for the owner to try pairings and find new combo ideas.

## Goals and non-goals

**Goals**

- A teaser section after the hero: the starting pair's screenshot, a heading and a line about testing your own combo, and one action button.
- The button always opens the 3D window on the starting pair: Sport Gloves | Hedge Maze with Karambit | Vanilla.
- In the window, "Gloves" on the left and "Knife" on the right open a picker for any of the 94 glove finishes or the 576 knife finishes (Vanilla included); a choice loads in the same view, keeping the map and agent.
- When the pair on screen is a combo in the library, the window shows its rating and a link to its card.
- The home page stays as fast as it is: the teaser image loads lazily, and the window, the picker and the viewer only on click.

**Non-goals**

- Sharing a pair: the address never carries one (owner's choice).
- Choosing a pair on the home page itself, or a random pair.
- Changing the 3D viewer. It already draws every built glove and knife finish and swaps combos in the same iframe (its `docs/embed.md`), so it needs nothing for this spec.
- Choosing a pair's float or pattern seed (Design, Float and pattern). A later spec can add it for pattern-heavy finishes (Case Hardened, Fade, Crimson Web).
- Pickers in the 3D window of a combos page: a card's window stays as it is.
- Analytics, or keeping the visitor's pairs anywhere: nothing is stored or sent, as for 3D views today.
- Any change to the publish, the merge deploy, the data files or the image bucket.

## Context

**The home page.** `website/src/pages/Home.tsx` renders `Hero` (`src/components/Hero.tsx`: the heading and the two "Search by gloves" and "Search by knives" carousels), then About Us, then the three contact cards. All pages are imported eagerly in `src/App.tsx`, so `Home` and everything it imports is in the main chunk. Images in `src/assets/` are imported in code and bundled by the build.

**The starting pair.** Sport Gloves | Hedge Maze (`sport`, `hedge-maze`) with Karambit | Vanilla (`karambit`, `vanilla`) is a combo in the owner's local data, rated 10.0, with a screenshot.

**The catalog.** `src/data/catalog.json` (in the main chunk through `gloves.ts`, `knives.ts` and the app bar's `Search.tsx`) lists 8 glove types with 94 finishes and 20 knife types with 576 finishes, 20 of them Vanilla. Each finish has a slug, a name, the game's picture URL and our copy's key; there is no definition index, paint index or float range. It is written by the API's `python -m combo_api.catalog export-website` from `api/src/combo_api/catalog/snapshot.json`, which has all of those (`item_types[].def_index`, `finishes[].paint_index`, `float_min`, `float_max`; Vanilla is paint index 0 with no float range). CI runs `export-website --check`. The same command writes `src/data/agents.json`, which only the 3D window's chunk imports.

**Search.** `src/components/Search.tsx` matches every word of the query against "Type | Finish" names, with aliases (`kara`, `bfk`, `ch`, `p2` and so on). The matcher lives inside the component.

**Combos data.** The site has no server; it reads static files from its own origin: `/data/combo-counts.json` (`useComboCounts` in `src/api/queries.ts`) and `/data/<kind>/<type>/<finish>.json` (`useFinishCombos`, `PublicCombo[]`, cached for 5 minutes under `['combos', kind, type, finish]`). The API allows one combo per glove finish and knife finish (`UniqueConstraint("glove_finish_id", "knife_finish_id")` in `api/src/combo_api/combos/models.py`), so a pair is at most one combo, and it is in both finishes' files. A finish file is up to about 45 KB (spec 026).

**The 3D window** (specs 016, 018, 028). It shows one combo:

- `src/viewer/open.ts`: `useOpenViewer()` returns `(comboId) => void`, provided by `ViewerHost`; `PARAM` is `3d`.
- `src/viewer/ViewerHost.tsx`: takes the page's `PublicCombo[]`, pushes `?3d=<combo id>` on open (Back closes), opens a window from the address only for an id the page lists, waiting for "Load 3D view", and lazy-loads `ViewerWindow`.
- `src/viewer/ViewerWindow.tsx`: takes a `PublicCombo` for its name, rating badge, the screenshot shown until the first frame (`ComboImage`), and the viewer's address (`viewerUrl`). A change of map or agent is a `cs3d:load` of the same combo in the same iframe (`viewerLoad`), with "Loading the map…" or "Loading the agent…" and a progress bar over the last frame; a refused one falls back or keeps the last scene with a note.
- `src/viewer/params.ts`: `viewerCombo(combo)` turns a `PublicCombo` into the viewer's fields (each item's `def_index`, `paint_index`, the float the screenshot uses, the lowest seed or none; Vanilla is paint 0 with neither).
- `src/viewer/state.ts`: the visit's state, keyed by a string `comboId`: the open window, `warned` (the 34 MB warning accepted), `noWebGL2`, `cannotDraw`, the map and agent choice.
- `src/viewer/webgl.ts`: `hasWebGL2()` and `needsDataWarning()`.
- The viewer ([`docs/embed.md`](https://github.com/shb327/cs2-combo-viewer/blob/main/docs/embed.md)) needs `knife`, `gloves`, both paint indexes and both floats (exact, inside the finish's range; none for Vanilla); a seed left out is drawn as 0. `cs3d:load` "shows another combo in the same iframe, without a reload. While it loads, the last frame stays on screen", and a newer load supersedes an older one. Every built item can be shown: 576 knife finishes and 94 glove finishes. A finish it has not built yet answers `unknown-knife-finish` or `unknown-gloves-finish`. `kept: true` on an error is promised only for a refused map or agent of the same items; a failed load of other items clears the view.

**Pages** (spec 022). The publish prerenders one HTML file per route; `/` is `index.html` whatever its query, and its `#root` holds the heading, a count line and the two search links (`src/meta/prerender.ts`). The page has no inline script or style.

**Deploys** (spec 026). A merge to `main` is deployed with the data of the last publish. Files under `src/data/` and `src/assets/` are part of the code, so new ones ship with the merge that adds them.

**Tests.** Vitest with a fake API (`src/test/fakeApi.ts`), a fake viewer (`src/test/viewer.ts`) and a whole-site renderer (`src/test/render.tsx`); the 3D window has its own suites (`ViewerWindow.test.tsx`, `ViewerControls.test.tsx`). The API's catalog export is tested with pytest under `api/tests/`.

## Requirements

**The teaser section**

- R1. The home page has a new section between the hero and About Us: the starting pair's screenshot at 16:9, as wide as the page's content column, with a heading and one line over it, and an action button: "Make your own combo" (with "combo" in the accent style of the hero's heading), "Any gloves, any knife, in 3D. Start from our top pair and change one at a time.", and "Try it in 3D". The text sits on a dark gradient over the picture so it reads on any part of it. Below 768 px wide the heading, line and button sit under the picture instead of over it.
- R2. The screenshot is a copy bundled with the site (Design, Teaser image), in 640, 1280 and 1920 px wide WebP versions, with `srcset`, `sizes`, a fixed width and height, lazy loading and an empty `alt` beside a visible text naming the pair ("Sport Gloves | Hedge Maze with Karambit | Vanilla"). Prerendered `/` holds the heading, the line and the pair's name in `#root`.
- R3. The button is shown in every browser. Without WebGL2 (`hasWebGL2()` false, or `no-webgl2` this visit) it is replaced by "3D needs a browser with WebGL2." and the section stays as a picture.

**The playground window**

- R4. The button always opens the 3D window on the starting pair, whatever was tried before in the visit, with everything the window has today: the warning on phones, the screenshot (here the teaser's) with progress until the first frame, the actions, map and agent, full screen, errors, Escape, Back and Close.
- R5. Opening adds `?3d=1` to the address as a history entry, so Back closes the window; nothing else about the pair is in the address. A page opened at `/?3d=1` shows the window on the starting pair, waiting for "Load 3D view", as a combo's address does.
- R6. The window has a chooser row above its controls: "Gloves" on the left and "Knife" on the right, each showing the current finish's picture and name. Each opens its picker over the view: the gloves' over the left side, the knife's over the right side (over the whole view below 768 px wide). The 3D view keeps running behind it.
- R7. A picker has a search field, a row of type filters ("All" and each type, in the catalog's order) and a grid of finishes, each a button with its picture and "Type | Finish" name; the current finish is marked. The search uses the app bar's matcher and aliases, over that kind's finishes only; Enter picks the first match. Choosing a finish closes the picker and loads the new pair (R8). Escape, the picker's close button or a click outside it closes it with no change, without closing the window, and the focus returns to its button. Pictures load lazily, only when scrolled into view. Buttons are at least 44 px tall on phones.
- R8. A new pair loads in the same iframe with `cs3d:load`, with the visitor's map and agent: the last frame stays on screen with "Loading the gloves…" or "Loading the knife…" and the progress bar, as a map or agent change does today. While it loads, the chooser and the actions are disabled; a further choice supersedes it. When it is drawn, the title becomes "<gloves> with <knife>".
- R9. A pair that is a combo in the library is drawn with the float and seed its card draws (spec 016) and shows its rating badge and "In the library", a link to its card (R11). Any other pair is drawn with each finish's lowest float and no seed (the viewer draws seed 0), Vanilla with neither, and shows no rating.
- R10. Whether a pair is a combo is decided from the published data only, before it is loaded: if either finish has no combos in `/data/combo-counts.json`, it is not one and no finish file is read; otherwise the file of the finish with fewer combos (the gloves' on a tie) is read through `useFinishCombos`, and the pair is a combo if that file holds one whose other item has the chosen type and finish. If the counts or the file can't be loaded, the pair is drawn as one outside the library.
- R11. "In the library" links to the combos page of the finish whose file was read, at `#<combo id>`; following it closes the window and leaves the page, and that page scrolls the card into view once its combos have loaded.
- R12. A pair that fails to load leaves the window open on the error strip ("This pair couldn't be drawn." for an unknown finish, the window's own texts otherwise), with "Try again" when the error is retryable, and the chooser enabled: choosing another finish loads it. A pair the viewer cannot draw is marked in its picker ("Not in 3D yet") for the rest of the visit.

**Data**

- R13. `export-website` writes a third file, `website/src/data/viewer-items.json`: for every glove and knife type and finish in `catalog.json`, the type's definition index and each finish's paint index, lowest float and highest float (API / data model). Only the 3D window's chunk imports it. CI's `export-website --check` covers it, and a website test fails if its types and finishes differ from `catalog.json`'s.

**Weight**

- R14. Loading `/` requests nothing new but the teaser image, lazily. The window, its pickers, `viewer-items.json`, the combos counts and finish files for the playground, and the viewer load only after the button (or "Load 3D view" for `/?3d=1`). The main chunk grows by at most 4 KB gzipped, not counting the image files.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| The section (owner's choice) | A teaser: the starting pair's screenshot, a heading, a line and one button; the playground itself is the 3D window | Pickers on the home page with the two finish pictures (the first draft): the visitor would choose between still pictures, then open 3D, then go back to pictures to change anything |
| Where the playground opens (owner's choice) | The existing 3D window, extended | Inline in the section: a second layout for the 3D view, cramped on phones, and none of the window's full screen, Back and phone layout |
| The starting pair (owner's choice) | Sport Gloves \| Hedge Maze with Karambit \| Vanilla, every time the button is clicked | The visit's last pair: the owner wants one known start |
| Choosing in the window (owner's choice) | "Gloves" on the left and "Knife" on the right, each opening a picker over its side of the view | Panels always beside the view: the view would be narrower for the whole visit |
| Picker contents | Search, type filters and a picture grid, as one panel per kind | Native `<select>`s for type and finish: no pictures, and the owner asked to replace a native select in this window before (spec 018, Implementation notes). Search alone: browsing a type's finishes is the fun part |
| Picker as a panel inside the window | An overlay inside the dialog, closed by Escape before the window is | A second `<dialog>`: two modal layers and a second focus trap for one panel |
| Search matcher | Moved out of `Search.tsx` into a shared function with its aliases, used by both | A second copy: two sets of aliases would drift |
| How a pair loads | `cs3d:load` in the same iframe, as a map or agent change does; the last frame stays until the new pair is drawn | A new iframe per pair: the screen would go back to a picture each time and reload the map |
| Teaser image (owner's choice) | A copy of the starting combo's screenshot, watermark included, in `src/assets/playground/` | Reading it from the published data: a 45 KB data file before a picture, and a broken section if that combo is ever unpublished. The copy changes only when someone replaces it |
| Where the teaser copy comes from (owner's choice) | The three published WebP versions of the starting combo's screenshot, copied once from the image host, so the teaser is exactly what the library shows | The owner exporting a new screenshot: a second picture of the same combo that could differ from the card's |
| A starting pair no longer in the library (owner's choice) | The playground still starts on it with the bundled teaser, drawn as a pair outside the library (no rating) | Following the library's top combo: the start, the teaser and the button's promise would change with every publish |
| Teaser as the window's first picture | The window shows the same screenshot until the first frame, then fades as today | The two finish pictures: a jump from the teaser to a different picture |
| Address (owner's choice) | `?3d=1` only, so Back closes the window | The pair in the address: the owner chose no sharing. No history entry: Back would leave the home page instead of closing the window, unlike every other 3D window |
| Library lookup | Counts first, then the smaller finish's existing data file through the existing query, before the pair loads | A new published file of all pairs: a publish and merge-deploy change (spec 026's schema check) for what two cached reads answer. Loading first and checking after: a library pair would be drawn with the wrong float and seed, then again |
| Where the indexes come from | A new `viewer-items.json` written by `export-website` from the same snapshot as `catalog.json`, in the same run, checked by CI, loaded with the window's chunk as `agents.json` is | Adding them to `catalog.json`: about 3 KB gzipped more in the main chunk for every visitor, for a feature used after a click. A hand-kept table: it would drift from the catalog |
| Float and pattern (owner's choice) | A library pair: its card's float and seed. Any other: each finish's lowest float and no seed, the rule a combo without its own range already follows (spec 016) | A float in the middle of the range: worn finishes then look scratched, and the lowest float is how a finish is usually pictured. A random seed: the same pair would look different on each try |
| Weight | The section's code and the image in the main bundle; the pickers in the window's lazy chunk | Lazy-loading the section: it is right after the hero and small, and it would pop in late |

**Generalising the window.** `params.ts` takes the viewer's fields (`ViewerCombo`) instead of a `PublicCombo`: `viewerCombo(combo)` stays for combos, and a new `pairViewerCombo(glove, knife, items)` builds a pair's fields from `viewer-items.json`. `ViewerWindow` takes a view (`{ id, name, rating: number | null, fields, placeholder, library link or none }`) and an optional playground mode that adds the chooser and lets the view change. A combos page builds its views from its combos exactly as today, so its window is unchanged. `ViewerHost` takes a function from the address to the view to open, so the combos page (`?3d=<combo id>`) and home (`?3d=1`) share the opening, Back and leaving-the-page logic. A pair's key in the visit's state is `pair:<glove type>.<finish>+<knife type>.<finish>`, so `cannotDraw` works unchanged; the open window's id stays `playground` while the pair changes. `WindowBody` already tracks the choice it requested and the one drawn, with a pending change and its progress; that state grows from map and agent to map, agent, gloves and knife.

**Errors after a swap.** The viewer clears the view when a load of other items fails (`kept` is false). The window then shows the error strip over an empty view, with the chooser still enabled (R12). Whether the viewer accepts a further `cs3d:load` after such an error isn't stated in `embed.md`: the implementation checks it against the viewer, and if it doesn't, the next choice starts a new attempt (a new iframe) as "Try again" does. Either way no change to the viewer is needed.

**Downloads on phones.** The warning stays "The 3D view downloads about 34 MB." Each new knife or gloves downloads its own model and textures on top; the implementation measures a typical swap and, if it is more than a few MB, the warning adds "and more for each knife or gloves you try" (recorded in Implementation notes).

**Scrolling.** `ScrollToTop` scrolls to the top when a path is first shown, so the combos page's scroll to a card (R11) runs after its combos have loaded.

**Viewer releases.** If a game update adds a finish to the catalog before the viewer has built it, that pair fails with "This pair couldn't be drawn." and is marked in its picker for the visit (R12).

**No new package.** Everything here is built with what the website already has (React, React Router, TanStack Query, Tailwind, lucide icons).

## API / data model

New file `website/src/data/viewer-items.json`, written by `export-website` (never by hand), about 20 KB (about 2 KB gzipped):

```json
{
  "source": { "commit": "<snapshot commit>" },
  "gloves": {
    "specialist": { "def_index": 5034, "finishes": { "crimson-kimono": [10033, 0.06, 0.8] } }
  },
  "knives": {
    "karambit": { "def_index": 507, "finishes": { "vanilla": [0, null, null], "doppler-ruby": [415, 0, 0.08] } }
  }
}
```

Each finish is `[paint index, lowest float, highest float]`, with `null` floats for Vanilla. It lists exactly the types and finishes `catalog.json` lists. The values above are today's snapshot's.

New bundled images: `src/assets/playground/start-640.webp`, `start-1280.webp` and `start-1920.webp`, from the starting combo's screenshot.

The home page's address gains `3d=1` while the playground window is open. No API route, data file or schema changes.

## Security

- S1. The playground reads only the site's own data files and the image host already allowed by the CSP; the CSP and `_headers` are unchanged, and the Privacy Policy's list of hosts needs no change.
- S2. The only value read from the address is `3d=1`; any other value of `3d` on home is dropped.
- S3. Nothing about the visitor's pairs is stored in the browser or sent anywhere.
- S4. The 3D window's message rules (spec 018) apply unchanged: events only from the viewer's origin and the open iframe, posts only to that origin.

## Acceptance criteria

1. Home renders the section between the hero and About Us with the picture, heading, line, the pair's name and the button; the image has the three WebP versions in `srcset`, a width and height and `loading="lazy"`; the prerendered `/` holds the heading, line and pair name in `#root` (Vitest).
2. Without WebGL2 the button is replaced by the WebGL2 line (Vitest).
3. The button opens the window titled "Sport Gloves | Hedge Maze with Karambit | Vanilla", showing the teaser screenshot until the first frame, with an iframe address whose fields are the library combo's (as its card opens it) when the data says it is one, and each lowest float with no seed when it isn't (Vitest with the fake API and fake viewer).
4. After a swap, closing and clicking the button again opens on the starting pair (Vitest).
5. Opening adds `?3d=1` as a new history entry and Back closes the window; `/?3d=1` shows the window on the starting pair with "Load 3D view" and no iframe before the click; `/?3d=other` is dropped (Vitest).
6. "Gloves" opens the gloves' picker; searching "hydra" shows only Hydra Gloves; the "Moto Gloves" filter shows only Moto finishes; choosing one closes the picker and sends one `cs3d:load` to the same iframe with the new gloves and the visitor's map and agent, shows "Loading the gloves…", disables the chooser until `cs3d:loaded`, then shows the new title (Vitest).
7. "Knife" does the same for knives; choosing a Vanilla knife sends `knife_paint` 0 and no knife float or seed (Vitest).
8. Escape in an open picker closes the picker only, and the focus returns to its button; a second Escape closes the window (Vitest).
9. A pair where either finish has no combos reads no finish file; a pair where both have combos reads exactly the file of the finish with fewer combos, once; a library pair shows its rating and "In the library" linking to `/<kind>/<type>/<finish>/combos#<id>`, and is drawn with its card's float and seed; a failed counts or file request draws it as a pair outside the library (Vitest).
10. Following "In the library" scrolls that card into view once the combos page has loaded (Vitest, `scrollIntoView` called on the card).
11. A swap answered with `unknown-knife-finish` shows "This pair couldn't be drawn.", keeps the chooser enabled, marks that finish "Not in 3D yet" in its picker, and a further choice loads (Vitest).
12. A choice made while a swap loads supersedes it: only the last one's title and fields remain (Vitest).
13. Every existing test of the 3D window and the combos pages passes, with changes only to how the window's own unit tests pass it a combo (Vitest).
14. `uv run python -m combo_api.catalog export-website` writes `viewer-items.json` with the shape of API / data model; `--check` fails when it is out of date (pytest); a website test fails if its types and finishes differ from `catalog.json`'s.
15. `npm run build`: the window with its pickers and `viewer-items.json` are outside the main chunk, whose gzipped size grows by at most 4 KB over `main` (a build on both, recorded in Implementation notes). In the preview server's network list, loading `/` requests only the teaser image (when scrolled near) and nothing of the window, its data or the viewer until the button.
16. Manual, on a phone-sized screen (375 × 812) and on desktop: the section reads well at both, the window opens on the starting pair, both pickers open over their side (over the whole view on the phone) with controls at least 44 px tall on the phone, and three swaps in a row load over the last frame without the view going back to a picture.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 13 | Vitest in `website/` (`src/pages/Home.test.tsx`, `src/viewer/*.test.ts(x)`, `src/meta/prerender.test.ts`), with the fake API and fake viewer |
| 14 | pytest in `api/tests/catalog/`; Vitest for the catalog cross-check |
| 15 | `npm run build` on this branch and on `main`, comparing the main chunk's gzipped size; the preview server's network list |
| 16 | Manual, in the browser at both sizes, against the real viewer |

Commands:

```bash
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
cd api && uv sync --locked && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run python -m combo_api.catalog export-website --check && uv run pytest
gitleaks git --no-banner --redact
```

## Open questions

None. The owner settled the wording, the teaser's source, the float and pattern, and the starting pair on 1 December; the answers are in Requirements and Design.

## Implementation notes

### Criteria and tests

Website tests run with `npm test` in `website/`; API tests are `api/tests/catalog/test_export.py::<test>`, run with `uv run pytest`.

| # | Covered by |
| --- | --- |
| 1 | `src/pages/Playground.test.tsx:98` (between the hero and About Us; heading with "combo" in the accent style, line, pair name, button; the image's three WebP versions in `srcset`, `sizes`, width, height, `loading="lazy"`, empty `alt`), `src/meta/prerender.test.ts:359` (heading, line and pair name in the prerendered `#root`) |
| 2 | `Playground.test.tsx:128` |
| 3 | `Playground.test.tsx:136` (the window's name, rating 10, "In the library", the iframe address equal to the combo card's, the teaser until the first frame), `:156` (outside the library: each lowest float, no seed, no rating or link) |
| 4 | `Playground.test.tsx:165` |
| 5 | `Playground.test.tsx:179` (`?3d=1` pushed, Back closes), `:189` (`/?3d=1`: "Load 3D view", no request and no iframe before the click), `:217` (`/?3d=other` dropped) |
| 6 | `Playground.test.tsx:226` (search "hydra", the Moto Gloves filter, one `cs3d:load` to the same iframe with the new gloves, "Loading the gloves…", choices disabled until `cs3d:loaded`, then the new title), `:276` (Enter picks the first match), `:285` (the visitor's agent kept in the load) |
| 7 | `Playground.test.tsx:285` (Butterfly Knife \| Vanilla: `knife_paint` 0, no knife float or seed, "Loading the knife…") |
| 8 | `Playground.test.tsx:321`; `:333` (the current finish marked, the picker's close button, a press outside it) |
| 9 | `src/viewer/library.test.ts:26` (no finish file when either finish has none), `:34` (the file of the finish with fewer combos, once), `:44` (the gloves' on a tie), `:51`, `:57` (a failed counts or file request: outside the library); `Playground.test.tsx:301` (a library pair drawn with its card's float and seed, its rating and link), `:136` (link to `/knives/karambit/vanilla/combos#7ri1g73as5km`) |
| 10 | `Playground.test.tsx:372` (`scrollIntoView` on the card's `article`) |
| 11 | `Playground.test.tsx:349` (`unknown-knife-finish`: "This pair couldn't be drawn.", choices enabled, "Not in 3D yet" on the finish, the next choice loads in a new iframe); `src/viewer/state.test.ts:13` and `:25` (the pair marked, a new attempt after any failure) |
| 12 | `Playground.test.tsx:260` (see Deviations, 1: no second choice can be made while a swap loads; an event of an older load changes nothing) |
| 13 | Every existing test of the window, the controls, the host and the combos pages passes unchanged: no existing test file was edited except `prerender.test.ts`, which gained the home page's playground lines. 478 tests in all |
| 14 | `test_export.py`: `test_viewer_items_export_lists_the_catalog_with_its_game_indexes`, `test_viewer_items_export_known_values`, `test_viewer_items_export_is_small`, `test_viewer_items_export_is_up_to_date_and_checked` (`--check` fails when out of date), `test_viewer_items_export_is_missing`; `src/viewer/pair.test.ts:12` (the website's cross-check against `catalog.json`) |
| 15 | Build of `main` (`eff4e7c`) and of this branch, below; the dev server's network list on `/` showed no data file, no playground chunk and no viewer request before the button |
| 16 | Manual, 1 December, against the hosted viewer (below) |

### Measurements

- **Main chunk** (criterion 15), `npm run build`, as Vite reports it: 136.57 kB gzipped on `main`, 137.84 kB on this branch (+1.27 kB, under 4 KB), and 137.91 kB with the view in the section (Deviation 10); with `gzip -9`, 136,337 and 137,594 bytes. The playground's own chunk (window, pickers, lookup and `viewer-items.json`) is 5.9 kB gzipped; the shared window chunk grew from 15.4 to 16.1 kB. `catalog.json`'s chunk is unchanged. The teaser files are 23,630, 69,942 and 126,052 bytes.
- **A swap's download** (Design, Downloads on phones), against the hosted viewer's current release: the files a swap adds to those of the pair before it, by their sizes on the asset host. Another finish of the same gloves (Specialist Gloves \| Crimson Kimono → Mogul): 4.5 MB. Another knife (Karambit \| Vanilla → Butterfly Knife \| Fade): 5.3 MB. Other gloves (Sport Gloves \| Hedge Maze → Specialist Gloves \| Crimson Kimono): 13.6 MB. More than a few MB, so the playground's warning on phones reads "The 3D view downloads about 34 MB, and more for each knife or gloves you try." (`Playground.test.tsx:203`). A card's window keeps its warning as it was.
- **Manual check** (criterion 16), on the dev server with the hosted viewer, at the browser pane's 1024 × 768 and at 375 × 812 with phone emulation: the section (text over the picture on desktop, under it on the phone, no sideways scroll), the window on the starting pair with the teaser until the first frame, each picker (over its side on desktop, over the whole view in 2 columns on the phone, controls at least 44 px tall), and swaps of the knife and the gloves loading over the last frame, three in a row without a picture in between. No console errors.

### Deviations

1. **Criterion 12 and R8 (1 December, owner's choice).** R8 disables the choices while a swap loads, and says a further choice supersedes it; criterion 12 asks for a choice made during a load. With the choices disabled, the window can't make one. The owner chose to keep them disabled, so criterion 12 is covered as R8 reads: no second choice while a swap loads, and only the latest load's events are read (`ComboViewer` ignores the events of a load the window has moved on from, as for map and agent changes).
2. **The lookup through the query client.** R9 and R10 say the finish file is read "through `useFinishCombos`". The playground reads it with `queryClient.fetchQuery` and the same query (`finishCombosQuery` in `src/api/queries.ts`, which `useFinishCombos` now uses too): the same key, cache, retry and count update, from an event handler rather than a hook.
3. **The choices wait for the lookup.** A choice first looks the pair up (usually from cache: the counts, and at most one data file), then loads it. During the lookup the choices are disabled and the view shows nothing new; "Loading the gloves…" starts with the load.
4. **After a failed swap, a new attempt.** The viewer clears the view when a load of other items fails. Rather than rely on its next `cs3d:load` after that (not stated in `embed.md`), the next choice starts a new attempt in a new iframe, the way "Try again" does (Design, Errors after a swap). The failed pair's pictures (its screenshot for a library combo) show under the error strip, and the name row names it.
5. **Before "Load 3D view".** The starting pair is looked up only once the 3D view is asked for (R14), so a window waiting for "Load 3D view" shows the teaser and the name, and the rating and "In the library" appear with the load.
6. **Picker details.** A picker opens on the current finish's type (the type filters scroll it into sight); typing searches every type of its kind. It is a labelled region inside the window, not a second dialog. A finish the viewer could not draw is disabled as well as marked. The choice buttons show the type above the finish name, so a phone's narrow button still shows the finish; their names stay "Gloves: <type> \| <finish>" and "Knife: …".
7. **How the window is shared.** `ViewerHost` became `WindowHost` (any page, any `?3d=` value) with `ViewerHost` on top for the combos pages; the open window closes through `useCloseViewer` (`open.ts`). `ViewerWindow` draws a target (`target.tsx`: name, rating, viewer fields, picture) that the playground can change (`BodyHandle.show`). `F` plays nothing while the focus is in a picker. `useScrollToCard` in `Combos.tsx` gives each card its combo id as `id`.
8. **The teaser image** (`website/src/assets/playground/start-640.webp`, `start-1280.webp`, `start-1920.webp`) is committed by the owner's explicit exception for this spec: the three published versions of combo `7ri1g73as5km`'s screenshot (version `1df20j9oqxya`), checked against the live data file of Sport Gloves \| Hedge Maze and copied byte for byte. No other screenshot, render or game file is in the repository.
9. **The manual check's port.** The hosted viewer accepts parent pages only on its listed ports, so the check ran the dev server on 5322 (the viewer's test-page port) with the hosted viewer as `VITE_VIEWER_ORIGIN`.
10. **In the section's own box, not a window (2 December, owner's choice).** The spec opens the playground in the 3D window over the page. After seeing it, the owner asked for no pop-up: "Try it in 3D" now turns the section's own box into the view, with the name row (Full screen and Close), the choices and the controls, and Close brings the teaser back. It is the window's shell and body drawn `inline` (`WindowShell` in `ViewerWindow.tsx`): no dialog, no dimmed or locked page, and Escape closes a picker or list but never the view. The view is 16:9 from 768 px wide and 3:4 below, so a picker has room on a phone. Everything else stays as specified: `?3d=1` as a history entry (Back closes it), `/?3d=1` waiting for "Load 3D view" (the box scrolls into sight, clear of the site's header), the warning, progress, errors and swaps. The section's heading stays for screen readers; the pair's name is its h3. The finish pages' "View in 3D" window is unchanged. The same day the gradient behind the teaser's text was made darker at the top, also at the owner's request.
11. **No pair name in the teaser (2 December, owner's choice).** R2 and criterion 1 put "Sport Gloves | Hedge Maze with Karambit | Vanilla" under the line, and R2 in the prerendered `/`. The owner had it removed from both: the teaser shows the picture, the heading, the line and the button. The view still names the pair above it.
12. **No name or rating above the view, wider pickers, no address (2 December, owner's choice).** The owner had the pair's name and the library combo's rating removed from above the view: a combo's rating rests on its float and seed, so it would mislead on a visitor's pair. The name stays for screen readers (the view's region is labelled by it); "In the library" stays. The pickers are twice as wide from 768 px (`min(52rem, 85%)` of the view instead of `min(26rem, 60%)`), so the picker is the focus and most type filters fit. The owner also wants a reload to start from the teaser, so the playground no longer uses `?3d=1` (R and criteria about the address, and Deviation 10's "`?3d=1` as a history entry"): opening and closing leave the address alone, Back leaves the page, and an old `?3d=` is dropped. The owner saw the page jump on a reload and on choosing: the box no longer scrolls itself into sight, and the focus moves (to the box, the picker's search, back to a choice button, to "Try again") with `preventScroll`.
13. **The playground fits the screen from 768 px wide (15 December, owner's choice).** The view was 16:9 at the column's full width whatever the screen's height, so on a 2259 × 1208 page the playground and the app bar took 1317 px, and choosing a finish meant scrolling up and down. Of two previews (the full width with a lower view, or a narrower 16:9 playground) the owner chose the full width. All of the playground, from Full screen and Close to the Map and Agent row, now fits between the app bar and the bottom of the screen with 16 px around it, and an open picker with it, since it covers the view alone.
    - **In CSS only** (`.playground-box` in `index.css`). The playground is a column with a largest height; the view shrinks in it, so a row of controls more or less never breaks the fit. It is 16:9 where that fits, and lower otherwise, down to 288 px; on a lower window the page scrolls. The hosted viewer keeps its vertical angle on a view wider than 16:9, so the hands are as big as in a 16:9 view of the same height and the map shows more at the sides. The view is at most 3:1 (a 3440 × 1300 page still fills the column); past that the playground is centred, but never under 68rem, which its controls need.
    - **Two heights, each in one place.** The app bar takes its height from `--app-bar`. `--playground-controls` is the height of all but the view, by the rows the controls take at each width; only the widest shape, the smallest height and the teaser use it.
    - **In line with the page (owner's request).** The box has no padding from 768 px wide, so the view and the controls start and end with the sections under it. The hero's panel fills the column too (spec 034).
    - **The teaser is as tall as the playground**, so nothing under it moves when the view takes its place. Where that is taller than its 16:9 picture, the picture keeps to the bottom, whole, and its sky goes on above it in one colour, so that the dark fade behind the heading still matches the page's background.
    - **The page moves once (owner's choice; changes spec 031's "nothing on the page moves" from 768 px wide).** At the first frame, if part of the playground is out of sight, the page slides until all of it shows (with reduced motion it jumps). It stays where it is if the visitor has scrolled past the playground meanwhile. If all of the playground is in sight when the window's size or zoom changes, it stays so: the hero above it changes height with the window, which pushed the playground off the screen. Nothing else moves the page, as before.
    - **Unchanged:** phones, held sideways too, the combo cards' window, full screen and the loaders.
14. **The row of types scrolls with a mouse, and the playground has a link (17 December, owner's request).** On Windows with a mouse the owner couldn't scroll a picker's types: the row only scrolls sideways, a wheel only up and down, and with the scroll bar hidden nothing showed that there was more.
    - **The wheel moves the row** while the mouse is over it (`TypeRow.tsx`), down for right and up for left, and the page stays still, at the row's ends too. A sideways swipe, Shift + wheel and a zoom are left to the browser, and so is the wheel when every type fits. A wheel counted in lines (Firefox) moves as far as one counted in pixels.
    - **An arrow at each end with more**, only where the main pointer is a mouse or trackpad. A click slides the row to the first type that wasn't fully in sight, so none is skipped (with reduced motion it jumps). The arrows lie over the row, where the types fade out, so the row keeps its place and height. They are no Tab stops: Tab goes through the types, each one clear of the arrows, as the current type is when a picker opens.
    - **In every picker:** gloves and knives in the playground, and Submit a Combo. Phones and tablets swipe the row as before.
    - **`/#playground`** opens the home page at the teaser, 16 px under the app bar, on phones too. The page is drawn after the browser looks for the id, so the section scrolls itself into sight, and stays there while what is above it changes height, until the visitor does anything. A reload opens there too, not where the visitor had scrolled to. The 3D view still waits for its button, and `/` opens at the top.

### Follow-ups

- The API's database-backed tests (`tests/catalog/test_routes.py`, `test_importer.py` and the other suites) were not run locally; CI runs the full API suite on the pull request.
- Choosing a float and pattern seed in the playground, for pattern-heavy finishes (Non-goals).
- Phone check on a real device: the manual check used the browser's phone emulation.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
