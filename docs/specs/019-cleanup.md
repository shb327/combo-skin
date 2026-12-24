# 019: Cleanup and our own finish images

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** api, website, admin, repo
**Branch:** 019-cleanup

## Summary

Part A clears the follow-ups that specs 001 to 018 left open and that today's code still has: a few API races and lax inputs, an OpenAPI schema that describes fields the API no longer sends, CORS headers missing on unexpected errors, Compose containers that receive every API setting, combo counts in the header search and a "Has combos" filter on the type grids, the strip of page under Safari's toolbar on iOS 26, tests weaker than their criteria, and the npm audit advisories. Part B copies the catalog's finish and agent pictures from the game's image host into our own public bucket once, and points every picture at our copy, with the game's link kept as a fallback. Both are worth doing before the `deploy/` spec, which can then take the code as it is.

## Goals and non-goals

**Goals**

- Every still-open follow-up of specs 001 to 018 either fixed here or listed below as dropped, with the reason.
- The finish and agent pictures served from our own storage, with no change to what a visitor sees when our copy is missing.

**Non-goals**

- Everything the `deploy/` spec owns: response headers, the website's Content Security Policy (specs 015 and 016 named "the cleanup spec" for it; it moves to the `deploy/` spec with the other headers), the admin's `frame-ancestors` header, HSTS, `X-Robots-Tag`, production settings, Cloudflare Access, edge caching, the server, and creating the production image bucket and its domain.
- The viewer's mouse sway with `input=game`: a change in the viewer's own repository.
- Pattern groups, the credits page, analytics, two-factor login, combo variations, prices, the submissions inbox.
- Placing the 22 glove finishes that spec 005 added at the end of `display_order.json`: the owner's edit, at any time. The test that pins 22 changes with it.
- New dashboard features named in spec 010's follow-ups (a statistics endpoint, one catalog request per kind, counts per status).

## Context

### Part A: follow-ups still open

Every Open questions, Deviations, Decisions left open, Follow-ups and Audit findings item of specs 001 to 018 was checked against `main` at the merge of spec 018. The ones still open, by theme:

**API: races and inputs (specs 005, 006, 007, 009)**

- `api/src/combo_api/combos/admin_routes.py:112` (create) and `api/src/combo_api/combos/batches.py:117` (batch create) check that the pairing does not exist, then insert. Two requests that pass the check together hit the unique constraint (`combos/models.py:63`) and the second gets a 500, not 409 `combo_exists`. `IntegrityError` is caught nowhere in `combos/`. A collision of the random 12-character `public_id` (`combos/ids.py:10`) would also be a 500.
- Rows are locked in request order: publish and unpublish by `IN` without `ORDER BY` (`admin_routes.py:297`, `:331` for all drafts), batch updates one by one (`batches.py:97`). Two requests over the same combos in different orders can deadlock, and one gets a 500.
- `Rating` and `FloatBound` (`combos/schemas.py:61`, `:62`) are lax floats, so `"8.88"` as a string is accepted (201). `version` in update and batch bodies (`:118`, `:202`) and the remove query (`admin_routes.py:273`) has no upper bound.
- A batch with only `update` items on a retired glove finish is refused with 422 `finish_retired` (`batches.py:64` resolves the glove with `new=True`), although spec 009 R18 says existing combos on a retired finish can still be updated.
- `api/openapi.json:1946` `ValidationError` still lists `ctx` and `input`, which the 422 handler (`api/src/combo_api/main.py:148`) stopped sending in spec 007. The `Error` component is `{"detail": string}` with no enumeration of the codes, so the dashboard types its error handling as a string (specs 008, 009, 010).
- The catalog's `finishes` float range check (`catalog/models.py:43`, migration `0002_catalog`) has no `IS NOT NULL`, so a row with one bound passes. Spec 009 fixed the same gap on combos.
- `catalog/validate.py:109` reports `Duplicate type codename '…'` without naming either type. A type slug clash (`catalog/source.py:247`) names both types but gives no remedy, and type slugs have no override: `slug_overrides.json` is keyed `<def_index>:<paint_index>`, finishes only.

**API: errors, Compose and workers (specs 011, 015)**

- `AdminCors` and `PublicCors` (`main.py:205`) sit inside Starlette's outermost error middleware, so an unhandled exception is answered 500 with no `Access-Control-Allow-Origin` (and no `no-store`). The browser then reports a network error instead of a 500.
- `compose.yaml`: the `storage` service gets all of `api/.env` through `env_file`, though RustFS uses only the two storage credentials; the `db` service also gets all of it, though PostgreSQL uses only `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`.
- `screenshots/queue.py:99` `claim` does not look at the worker's live claims, so a worker that claims repeatedly holds several until their leases expire as failed attempts; each can then upload a body of up to 16 MiB held in memory (`screenshots/upload.py:37`).

**Website (specs 001, 014, 018)**

- The header search (`website/src/components/Search.tsx:166`, `:200`) lists finish names only, with no combo counts.
- `/gloves` and `/knives` (`website/src/pages/SearchGloves.tsx`, `SearchKnives.tsx`) show type totals since spec 014, but no "Has combos" filter; only type pages have one (`website/src/components/FinishGrid.tsx:15`).
- `website/index.html:6` has no `viewport-fit=cover`, and no CSS uses `env(safe-area-inset-*)`. The 3D window is a `<dialog>` sized `h-[100dvh]` (`website/src/viewer/ViewerWindow.tsx:123`); on iOS 26 Safari's floating toolbar sits over the page below the dynamic viewport, so a strip of the dimmed page shows under it.
- `website/docs/screenshots/search-gloves.png` predates the type totals of spec 014, and `combos.png` predates screenshots and View in 3D on the cards (its alt text in `website/README.md:46` still describes two pictures side by side). Spec 001 meant to show a glove finishes page but could not while finish images did not load; they load now.

**Dashboard (specs 008, 010)**

- When `/admin/me` fails because the API cannot be reached, the app shows the login page (`admin/src/auth/session.tsx:36`) and says "Cannot reach the API" only after a login is tried.
- After a delete refused with 409 `version_conflict`, the edit page enables its buttons before the combo has been read again (`admin/src/pages/EditComboPage.tsx:183`), so a quick second Delete sends the old version and gets another 409.

**Tests and records (specs 006, 007, 017, 018)**

- `api/tests/catalog/test_snapshot.py:160` retires entries that `display_order.json` lists, so its `unlisted` assertion cannot fail; spec 006 criterion 4's test (`tests/catalog/test_source.py:241`) retires and restores a finish only, not a type; `test_snapshot.py:154` asserts every entry is `retired: false`, so it fails on the first real retirement.
- The `no-store` check on admin routes (`api/tests/combos/test_guard.py:16`) is a hand-written list that misses the screenshot admin routes (`screenshots/admin_routes.py:40`, `:61`, `:89`, `:104`) and never reaches a successful 204 delete.
- Spec 017 criteria 14 to 17 (`admin/src/pages/FinishPage.test.tsx:277` to `:377`, `admin/src/combos/order.test.ts:16`): the scroll test does not show that scrolling waits for the list; the inline rating test checks "other values unchanged" on a combo with no description, conditions or agent, checks only the rating on Enter, and never asserts "Order changed."; the conflict test matches the time with `.*`; 9.95 is not tested.
- Spec 017's audit found four behaviours not recorded: end-of-list refusals say "No rating fits above X." and "No rating fits below X."; Save stays disabled while a conflict is shown, until "Use theirs" or "Keep mine"; the list's rating label is for screen readers only; a missing or invalid step blocks Save only for ticked rows after the first that follow the fill.
- Spec 018 criterion 7: only the Close test (`website/src/viewer/ViewerWindow.test.tsx:216`) checks that the iframe is blanked while still in the page and that later events change nothing; Escape (`:250`), a forwarded Escape (`:286`) and Back (`:325`) check the end state only, and Back does not check focus.

**Tooling**

- `npm audit` reports advisories in development tooling only (`npm audit --omit=dev` finds none in either app):
  - `minimatch` 7.0.0 to 11.0.0, moderate, through `typescript-eslint`, in `website/` and `admin/`. The latest `typescript-eslint` still depends on an affected version. npm's suggested fix is a downgrade to an older major of `typescript-eslint`.
  - `deepmerge` up to 4.3.1, low, through `@svgr/rollup` in `website/`, with no fixed release. npm's suggested fix is again a downgrade.
- Neither `@svgr/rollup` nor `vite-plugin-svgr` is used: no config or source file imports them. They come from the website's first commit, with 20 other runtime dependencies that nothing imports either (the six Chakra UI and two Emotion packages, `class-variance-authority`, `clsx`, `date-fns`, `motion`, `pica`, `react-router` (the site imports `react-router-dom`), `react-router-hash-link`, `tailwind-merge`, `tailwindcss-rtl`, `tw-animate-css`, `web-vitals`, `yet-another-react-lightbox`), 22 in all. The admin's runtime dependencies are all imported.
- `api/README.md:281` says to run `npm run api:types` in `admin/` after regenerating the OpenAPI snapshot; the website has the same script since spec 011.

### Checked and already closed, or dropped

Closed by later work:

- 001: the offline asset host (spec 005 moved finish images to the game's host); combo images missing from builds (spec 003); the README's "always load" (rewritten since; `website/README.md:18` is accurate); the root README merge conflict (resolved at merge).
- 002: the uv pin and uvicorn's log level (spec 004); `.git` in `.dockerignore` and the startup test per variable (spec 002, after its audit); the image budget (spec 015 raised it to 300 MB; the image is 278 MB).
- 003: the dev tunnel hostname (spec 004).
- 005: the 575 kB bundle (spec 006 put the catalog in its own chunk); refresh failing on a retired finish and slug reservation (spec 006, retired entries); 404 declared on the list routes and the inactive type's finish (spec 006); the thinner catalog tests (spec 006).
- 011: the doubled `Vary: Origin` header (spec 011, after its audit: `main.py:116` adds `Origin` only when no `Vary` line has it; `api/tests/test_cors.py:74`, `:125`); the link to the other item's combos (dropped by the owner in spec 013).
- 012 and 014: every audit finding but the ones above was fixed on their branches.
- 016: the empty frame after `cs3d:loaded` and Escape inside the viewer (spec 018: the screenshot fades out over 200 ms, and the viewer forwards Escape).

Dropped, with the reason (owner's choice, 2026-11-10):

- 003: the build guard matching any `/src/` text: narrow it only if a dependency ever trips it; none has.
- 005: the combos page header image without `loading="lazy"`: it is above the fold, so eager loading is right.
- 006: a knife type whose painted finishes all leave while its Vanilla stays (unlikely; `refresh` fails loudly if it happens); the refresh report's 12-character commit (cosmetic).
- 007: `last_seen_at` written once a minute (by design, also for workers); old local `.env` files (one-off); the timing test's noise (rerun if it ever fails); `require_admin` and routes returning their own `Response` (none does; the guard test change below covers the 204 path).
- 008: a test admin made without a terminal for CI: passwords are read only from a terminal on purpose, and tests use `accounts.create` directly; the logout 204 shown as aborted in developer tools (harmless); repeating criterion 30 in a desktop browser; the lint guard rails being pattern checks (the CSP is the backstop).
- 009: the wording of criterion 20 (`finish_retired` per Design is right); the batch reporting every 422 problem at once (harmless); the unrecorded 422 codes (listed by the enumeration below); tests weaker than criteria 8, 16, 24, 25, 28 and 30 (the audit's probes confirmed the behaviour and the code has not changed since).
- 010: "Keep mine" with no unsaved changes, the draft count asked for on each Home visit, a form unsaved after being changed back, and the image host accepted as text by the bundle check: recorded behaviour, harmless.
- 015: a well-formed unknown token with a bad body getting 422 (nothing runs); the claim order's "waiting since" moved by rating edits and publishing (a slight reorder of a queue that drains in minutes); a removal racing an upload leaving objects for `sweep`, which exists for that.
- 017: checking the drop fix in a browser; the `rebuild` after the merge (an owner's step, done).
- 018: bringing R15 and criteria 8, 14 and 18 in line with the agreed deviations (audited specs are not rewritten; the deviations are recorded there); a headed desktop Chrome pass; Vertigo cropped on an upright phone (a known limit).

### Part B: finish images today

- `api/src/combo_api/catalog/snapshot.json` has 670 finishes and 63 agents, each with an `image_url` on the game's image host, a 512 by 384 PNG of about 75 KB: about 55 MB in all. These images were found identical to the game's own item images.
- `import` copies `image_url` into `finishes.image_url` and `agents.image_url`. The API returns it unchanged as `image_url` on `Finish` (`catalog/routes.py:38`), `Item` and `Agent` (`combos/schemas.py:280`, `:251`).
- `export-website` writes it as `image` into `website/src/data/catalog.json` and `agents.json`. The website shows it directly on finish cards (`FinishGrid.tsx:106`) and the combos page header (`website/src/pages/Combos.tsx:44`), and through `pictureUrl` (`website/src/api/images.ts:20`, the game's host only) for a combo's fallback pictures (`ComboImage.tsx:39`) and the agent list (`ViewerControls.tsx:287`). None has an `onError` fallback.
- The dashboard shows pictures through `pictureUrl` (`admin/src/api/images.ts:18`, the game's host only) in `admin/src/combos/Picture.tsx`. Its CSP already allows `img-src 'self'`, the game's host and `VITE_IMAGE_ORIGIN` (`admin/vite.config.ts:19`), and `admin/scripts/check-bundle.mjs` expects the same.
- Spec 015 gave us a public bucket (RustFS locally, R2 in production) read at `IMAGE_BASE_URL` (`api/src/combo_api/settings.py:45`), the `Storage` protocol (`screenshots/storage.py`), the immutable cache header, and `sweep`, which only looks at keys under `combos/`. The website and dashboard know the bucket's origin as `VITE_IMAGE_ORIGIN`, used only for screenshots.
- `refresh` downloads the dataset with `urllib.request` (`catalog/source.py:93`); `httpx` is a development dependency only.

## Requirements

### Part A

API: races and inputs

- R1. Creating a combo whose pairing already exists answers 409 `combo_exists`, also when two requests race past the existence check, for a single create and for a batch. A `public_id` collision is retried with a new id, never a 500.
- R2. Publish, unpublish and batch updates lock their combos in one fixed order, so two concurrent requests over the same combos never deadlock.
- R3. A rating or float bound sent as a JSON string is refused with 422; JSON integers stay accepted. `version` above 2,147,483,647 is refused with 422.
- R4. A batch with only `update` items on a retired glove finish is accepted, as a single update is; a batch with any `create` item on it is still refused with `finish_retired`.
- R5. `api/openapi.json` describes 422 bodies as they are sent (`loc`, `msg`, `type` only) and lists every error code as an enumeration of `detail`. Both apps' generated types are regenerated, and the dashboard's error mapping is typed from it.
- R6. The database refuses a catalog finish with exactly one float bound.
- R7. A duplicate type codename names both types. A type slug clash says how to resolve it, and `slug_overrides.json` can override a type's slug by its definition index.

API: errors, Compose and workers

- R8. An unhandled exception on any route is answered 500 with `{"detail": "internal_error"}` and the CORS headers the route would have sent (and `no-store` on admin and worker routes); the traceback is logged.
- R9. In Compose, the `storage` container receives only its two credentials and `db` only its three PostgreSQL settings; the API containers still get all of `api/.env`.
- R10. A worker holds at most one live claim: a new claim from a worker closes its earlier live claims without counting an attempt.

Website

- R11. The header search's results show the finish's published combo count ("3 combos", "1 combo", nothing for none). The counts are requested when the search is first opened, not on page load. Changed by spec 042: a finish without combos says "No combos yet".
- R12. `/gloves` and `/knives` have the "Has combos" filter of the type pages, which hides types without published combos and is kept in the URL as `?has=combos`.
- R13. On iOS, with the 3D window open, nothing of the page shows under Safari's toolbar, and the window's controls stay clear of the toolbar, the home indicator and the notch, upright and sideways. The rest of the site keeps its content clear of the notch when sideways.
- R14. The website README's screenshots show today's site: home, search by gloves with type totals, a glove finishes page, and a combos page with screenshots; their alt texts match.

Dashboard

- R15. When the API cannot be reached on load, the login page says so at once, with Try again.
- R16. After a delete refused for a stale version, the edit page's buttons stay disabled until the combo has been read again.

Tests and records

- R17. The catalog snapshot tests can fail: one retires an unlisted finish and type, one retires and restores a whole type with the report, and the retired flag test checks the flag's type, not that every entry is false.
- R18. The admin `no-store` test covers every admin route, from the app's own route list, including the screenshot admin routes and a successful 204 delete.
- R19. Spec 017 criteria 14 to 17 and spec 018 criterion 7 are tested as written (Test plan), and the four behaviours spec 017 left unrecorded are recorded in Design below and locked by tests.

Tooling

- R20. `npm audit` in `website/` and `admin/` reports no advisory, or only ones with no fixed release recorded in Implementation notes, without downgrading any package.
- R21. The website lists only dependencies it imports.
- R22. `api/README.md` names both apps' `api:types` after regenerating the OpenAPI snapshot.

### Part B

- R23. A command copies the picture of every catalog finish and agent (retired ones included) from the game's image host into the public bucket, under a key derived from the picture's URL, skipping those already copied. Run again with nothing new, it downloads nothing.
- R24. The command copies only PNG images from `https` URLs on the game's image host, refuses redirects, oversized bodies and anything that does not decode as a PNG within the size limits, never overwrites an object, and reports what it copied, skipped and could not copy (exit 1 if any could not be copied). `--check` downloads nothing and exits 1 if any copy is missing.
- R25. The API's `image_url` on finishes, items and agents is our copy's URL (`IMAGE_BASE_URL` plus the key), and `fallback_image_url` is the game's URL.
- R26. The website shows every finish and agent picture from our copy, at `VITE_IMAGE_BASE_URL` plus the key from its catalog files, and the dashboard from the API's `image_url`.
- R27. If our copy fails to load, the picture loads once from the game's URL instead; if that fails too, the picture's place is left as it is today.
- R28. The bucket's base URL stays a setting in each app, so production points at its own image host with no code change. `sweep` never deletes the copies.

## Design

### Part A

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Pairing race | Catch `IntegrityError` around the insert's flush; when its constraint is the pairing's unique constraint, roll back and answer 409 `combo_exists` (in a batch, at that item's path, as the existence check does); when it is `public_id`'s, retry the insert with new ids, at most 3 times | `SELECT … FOR UPDATE` before the insert: locks nothing, as the row does not exist yet. A serializable transaction: retries for every write to fix two rare cases |
| Lock order | Lock with `ORDER BY id` in publish, unpublish and all drafts; batch updates lock all their rows in one ordered query before changing any | A lock timeout and retry: still a 500 on the first deadlock |
| Strict numbers | `Rating` and `FloatBound` become strict floats (pydantic's strict float accepts JSON integers); `version` gets `le=2147483647`, the column's range | `Decimal` fields: a wider change to every shape and to the dashboard's types for the same check |
| Retired glove in a batch | Resolve the glove with `new` only when the batch has `create` items | Changing R18: a single update already works, and the dashboard may offer the batch later |
| ValidationError and error codes | An OpenAPI override in `api/src/combo_api/openapi.py` replaces FastAPI's `ValidationError` component with the fields the handler sends, and gives the `Error` component's `detail` an `enum` of every code the routes declare (collected from their response descriptions' helper, so a new code cannot be left out); a test compares the enum with the codes the code raises. The dashboard's error mapping takes the generated union type | Leaving FastAPI's component: the schema lists fields that never come. One enum per route: nicer, but many schemas for a list of a few dozen codes |
| Catalog float check | Migration `0007_finish_float_check` replaces the check with the combos' form (`IS NOT NULL` on both bounds); `downgrade` restores the old one | Validation only: the snapshot is validated already, the database is the backstop the combos have |
| Type slug override | `slug_overrides.json` gains keys `type:<def_index>`; `normalise` applies them before checking clashes; the clash message says to add one | Editing `snapshot.json` by hand: the next `refresh` keeps it only by accident of the previous snapshot |
| Unhandled errors | A small middleware added innermost (inside both CORS layers) catches any exception, logs it with the route, and answers 500 `{"detail": "internal_error"}`, so the CORS wrappers and `no-store` apply as for any response | An `Exception` handler: Starlette runs it in its outermost error middleware, outside CORS, which is the current problem. Replacing Starlette's error middleware: more code for the same result |
| Compose settings (owner's choice) | Compose interpolation instead of `env_file` for `db` and `storage`: `compose.yaml` includes the services file with `env_file: api/.env` for interpolation (Compose's `include`), and the two services list their variables with `${NAME:?}`, so a missing value stops `up`; API containers keep `env_file`. Checked with `docker compose config` | `env -i` in the storage entrypoint: the process sees less, but the container's configuration still holds every value. A second env file per service: the same credentials in two files that can drift. A root `.env`: Compose would also pass it to every project command, and the repository's convention is `api/.env` |
| One claim per worker | `claim` first closes the worker's other live claims as released, not counted, in the same transaction; their late answers get 409 `claim_expired`, as for any closed claim. This also bounds upload bodies in memory to one per worker | Refusing a second claim with 409: a worker restarted mid-job would wait for its own lease to expire. A global upload limit: workers are few; one claim each is the real bound |
| Search counts | `Search.tsx` calls `useComboCounts` with `enabled` set once the search has been opened, so the counts request is made on first open and then shared with the type pages (same key, same 5-minute freshness). A result row shows the count after the name, in the strip's wording (`comboCount`), and nothing while counts load, fail or are zero | Counts on page load: the request on every page that spec 014 rejected. Showing "0 combos": noise in a six-row list |
| Type grid filter | `SearchGloves` and `SearchKnives` reuse the type pages' control and URL rule: a "Has combos" checkbox, shown once counts load, `?has=combos` with `replace`, hiding types whose total is 0; the empty message "No glove types have combos yet." with "Show all" | A different control or a per-visit state: the type pages' rule is already agreed |
| iOS safe areas | `viewport-fit=cover` in `index.html`. The window on phones is `position: fixed; inset: 0` with a height of `100lvh`, so it reaches under the toolbar; its header and controls are padded with `env(safe-area-inset-*)`. The site header and page gutters take `env(safe-area-inset-left/right)` as a minimum. `body` gets the page background, so any gap shows the site's colour | `100svh`: the gap under the toolbar would remain. Only the dark background on `body`: hides the strip's content but leaves controls under the home indicator |
| README screenshots | Taken at 1440 px wide from a local build against a local stack with sample combos and screenshots, re-encoded losslessly, each under 500 KB, as in spec 001; `glove-finishes.png` added | Keeping the old ones: they show a site that no longer looks like that |
| API unreachable on load | `session.tsx` keeps the reason when `/admin/me` fails without a response; the login page shows "Cannot reach the API." with Try again, which asks `/admin/me` again | A separate error page: the login form is still where the admin goes next |
| Edit page after a 409 | `busy` stays set until the refetch settles, then clears | A separate loading state: one more flag for the same buttons |
| Spec 017's unrecorded behaviours (recorded here) | As built, and now intended: refusals at the ends of the list say "No rating fits above X." and "No rating fits below X."; Save stays disabled while a conflict is shown until "Use theirs" or "Keep mine"; the rating field's label is visible to screen readers only (the column header names it); a missing or invalid step blocks Save only for ticked rows after the first that follow the fill. Each gets a test | Changing them to Design's first wording: the built texts read better at the ends and nobody asked for a change |
| `minimatch` advisory | An npm `overrides` entry in both apps for `minimatch` at the first fixed release for `@typescript-eslint/typescript-estree`; lint and tests must pass with it. If they do not, the override is dropped and the advisory recorded as waiting for `typescript-eslint` | `npm audit fix --force`: downgrades `typescript-eslint` to an older major. Ignoring it: an override is cheap and the advisory is real, if dev-only |
| `deepmerge` advisory and unused dependencies (owner's choice) | Remove the 22 unused website dependencies, including both svgr packages, which removes `deepmerge`, and the type packages of those removed (`@types/pica`, `@types/react-router-hash-link`). `npm run build`, lint and tests prove nothing used them | Keeping them: install time, lockfile churn and advisories for code the site never runs |
| npm audit in CI | Not added, as spec 008 decided: it depends on a live service and fails on advisories unrelated to a change | |

### Part B

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| When the copy runs (owner's choice) | A CLI command, `python -m combo_api.catalog copy-images [--check]`, in the API image, run by hand: once on a new stack (`docker compose run --rm api python -m combo_api.catalog copy-images`), and as the last step of the catalog refresh procedure in `api/README.md`, after `import`. The `deploy/` spec runs it after each deploy and `--check` in its smoke test | Part of `refresh`: `refresh` writes a committed file on a machine that may have no storage, and its output must not depend on storage. A Compose one-shot service: every fresh stack and every CI smoke run would download 55 MB from the game's host, and an outage there would fail `up`. Copying on demand from the API: outbound requests from the request path, and the static website cannot ask for them. A GitHub workflow: storage write credentials in CI |
| Key | `catalog/<first 32 hex characters of the SHA-256 of the game's URL>.png`, computed by one helper used by the command, the API and the export. The game's URLs change when an image changes, so a changed image gets a new key | A content hash: `refresh` or the export would have to download every image to know the key, and the export check in CI would need the network. Readable keys by slug: a changed image under the same key would be cached forever by the immutable header |
| What is copied (owner's choice) | Every finish and agent in `snapshot.json`, retired ones included, since the dashboard still shows them on old combos. The command reads the snapshot, not the database, so it needs storage settings but no catalog import | Only active entries: a retired finish's picture would come from the game's host forever |
| Object | The image's bytes as downloaded, `Content-Type: image/png`, the immutable cache header of spec 015. Copies whose URL left the snapshot stay (about 75 KB each); `sweep` keeps looking only under `combos/` | Re-encoding to WebP: smaller, but no longer the game's image, and the pictures are small already. Deleting stale copies: a page built before a refresh may still show them |
| Download | `urllib.request` in worker threads, as `refresh` does, four at a time, 20 s timeout, no redirects followed, at most 2 MiB read, a generic client name; the body must decode with Pillow as a PNG of at most 2048 by 2048. A failed image is retried once, then reported; the rest go on | `httpx`: a new runtime dependency for one command. Unlimited parallel requests: unkind to the host and to rate limits |
| API shape | `image_url` becomes our copy (`IMAGE_BASE_URL` plus the key, built at response time like screenshot URLs), and every shape with it gains `fallback_image_url`, the game's URL. The database keeps the game's URL in `image_url`; no migration | A new field for our copy, leaving `image_url` as the game's: every client would have to change which field it reads, and the obvious field would be the fallback. Storing our URL in the database: a domain change would rewrite rows, against spec 015's rule |
| Website catalog files | `catalog.json` and `agents.json` gain `"image_key"`; `"image"` stays the game's URL, the fallback. The website builds `VITE_IMAGE_BASE_URL + "/" + image_key` | Full URLs of our copy in the committed files: the local or production host would be committed. Fetching the catalog from the API: the static export of spec 005 |
| Website setting | `VITE_IMAGE_BASE_URL` (the public bucket's base URL, as the API's `IMAGE_BASE_URL`, default the local bucket) replaces the website's `VITE_IMAGE_ORIGIN`; the origin for the screenshot check is taken from it. The dashboard keeps `VITE_IMAGE_ORIGIN`, as it gets full URLs from the API | Two website settings that must agree: one can be changed without the other. Keeping only the origin: the local bucket is path-style, so the website could not build the URL |
| Which picture is shown (owner's choice) | Our copy first, always; `<img onError>` switches once to the fallback; if that fails, today's behaviour (the empty box, or the broken picture where there is no box). One small `CatalogImage` component in each app does it. `pictureUrl` in both apps accepts our image origin and the game's host only | Pointing only at copies known to exist: needs a "copied" flag in the database, and the static website cannot know it at build time. No fallback: a missing copy would leave an empty card |
| CSP | The dashboard's `img-src` already lists both origins; unchanged, and `check-bundle.mjs` with it. The website has no CSP yet; the `deploy/` spec's must list both origins in `img-src` | |
| Size (owner's choice) | One spec and one review, in two parts, about the size of spec 015. Part A can be built first; nothing in it waits on Part B | Splitting Part B into spec 020: two reviews and two branches for work that lands before the same `deploy/` spec |

## API / data model

### Part A

- `Error` component: `{"detail": <one of the error codes>}`, `detail` an `enum` of every code. `ValidationError`: `{"loc": [string | integer], "msg": string, "type": string}`.
- New code `internal_error` (500), on every route.
- Migration `0007_finish_float_check`: the `float_range` check on `finishes` becomes `(float_min IS NULL AND float_max IS NULL) OR (float_min IS NOT NULL AND float_max IS NOT NULL AND float_min >= 0 AND float_min < float_max AND float_max <= 1)`.
- `slug_overrides.json`: keys `type:<def_index>` beside `<def_index>:<paint_index>`, value the slug.

### Part B

- `Finish`, `FinishDetail`, `Item` and `Agent` gain `fallback_image_url: string`; `image_url` is our copy. Example: `"image_url": "<IMAGE_BASE_URL>/catalog/3f2a…9c.png"`, `"fallback_image_url": "<the game's URL>"`.
- `catalog.json` finishes and `agents.json` agents: `{"…", "image": "<the game's URL>", "image_key": "catalog/3f2a…9c.png"}`.
- Object key: `catalog/<32 hex>.png` in the public bucket.
- Command: `python -m combo_api.catalog copy-images [--check]`; prints `Copied <n>, already there <n>, failed <n>`, then each failed entry by name and reason; `--check` prints `Missing <n>` and the names.
- Settings: `website/.env.example` lists `VITE_IMAGE_BASE_URL`, commented out, with the local default, in place of `VITE_IMAGE_ORIGIN`.

## Security

- S1. The copy command only fetches `https` URLs on the game's image host, follows no redirects, reads at most 2 MiB, and stores only bytes that decode as a PNG within the size limits; it never overwrites or deletes an object.
- S2. The copy command writes only to the public bucket, under `catalog/`; nothing in this spec reads from or writes to the originals bucket.
- S3. Both apps accept picture URLs only on their image origin and the game's host; any other URL shows no picture.
- S4. A 500 body is the fixed `internal_error` code; tracebacks and exception text go to the log only.
- S5. The `db` and `storage` containers receive only the settings they use; no container gets a value it does not need, and no value appears in `compose.yaml`.
- S6. Admin routes still require an authenticated admin and send `no-store` on every response, now tested from the app's route list.
- S7. No dependency is downgraded to clear an advisory, and no new runtime dependency is added.

## Acceptance criteria

### Part A

1. Two creates of the same pairing started together (both past the existence check, held at the insert by a test hook) give one 201 and one 409 `combo_exists`; the same for two batches creating the same knife; a forced `public_id` collision on the first insert gives 201 with another id.
2. Two concurrent publish requests over the same two combos in opposite orders both succeed; the locking queries have `ORDER BY` (test against the database).
3. `"rating": "8.88"` and a float bound `"0.1"` are refused with 422 on create, update and batch; `8` and `8.5` are accepted; `version` 2147483648 gives 422 on update, batch and remove.
4. A batch with only `update` items on a retired glove finish gives 200 and updates them; with one `create` item it gives 422 `finish_retired` at that item.
5. `api/openapi.json`'s `ValidationError` has exactly `loc`, `msg` and `type`; `Error.detail` has an `enum` equal to the set of codes the API can return (test collects them); `npm run api:types:check` passes in both apps; the dashboard's error code type is the generated union (`npm run typecheck`).
6. After `alembic upgrade head`, inserting a finish with only `float_min` fails on `float_range`; downgrade and upgrade run cleanly.
7. `refresh` with a new type reusing a codename names both types; a type slug clash message names `slug_overrides.json`; a `type:<def_index>` override sets that type's slug.
8. A route that raises an unexpected exception (test route) answers 500 `{"detail":"internal_error"}`; on a public route with `Access-Control-Allow-Origin: *`, on an admin route from an admin origin with that origin's CORS headers and `no-store`; the log has the traceback.
9. `docker compose config` shows under `storage` only `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY` (or the RustFS names built from them) and under `db` only `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`; `docker compose up -d --wait` on a separate Compose project reaches healthy with `migrate`, `catalog` and `storage-init` exiting 0; `up` without one of those values fails with its name.
10. A worker that claims twice holds one live claim; the first job's answer gets 409 `claim_expired`; its combo's attempts are unchanged.
11. Opening the header search sends one `/combo-counts` request (none before); a result with combos shows "3 combos" or "1 combo"; one without shows no count; with counts failing or loading, the results show names only.
12. On `/gloves` and `/knives`, "Has combos" appears once counts load, hides types with a total of 0, sets `?has=combos`, is kept after a type page and Back and after a reload; with none, the empty message and "Show all" show.
13. `index.html` has `viewport-fit=cover` (test); manual in the iOS Simulator (iOS 26, Safari), upright and sideways: with the 3D window open no page content shows under the toolbar, and the window's buttons are clear of the toolbar, home indicator and notch; sideways, the home page's header and cards are clear of the notch. Screenshots of each kept with the Implementation notes' description (not committed if over 500 KB).
14. The four README screenshots exist at 1440 px wide, each under 500 KB, showing home, `/gloves` with type totals, a glove finishes page with its pictures, and a combos page with screenshots; their alt texts describe them.
15. With `/admin/me` failing as a network error on load, the login page shows "Cannot reach the API." and Try again; Try again with the API back shows the shell.
16. After a delete refused with 409 on the edit page, Delete stays disabled until the combo's refetch has answered; then a Delete sends the new version.
17. The snapshot tests of R17 exist; each fails when the behaviour it covers is broken in a scratch copy (recorded per test in Implementation notes).
18. The `no-store` test lists every admin route from the app (`iter_route_contexts`), includes the screenshot admin routes, and reaches a 204 delete.
19. Spec 017: the scroll test fails if `scrollTo` runs before the list renders; the inline rating test checks unchanged values on a combo with a description, conditions and an agent, checks the whole body on Enter, and asserts "Order changed."; the conflict test checks the formatted time; `ratingBetween` is tested at 9.95; each of the four recorded behaviours has a test. Spec 018: the Escape, forwarded Escape and Back tests each check the blank-while-connected, later events and focus.
20. `npm audit` in `website/` and `admin/` reports no advisory, or only the `minimatch` one recorded as waiting (Design); no package in `package-lock.json` has a lower major than on `main`.
21. Every runtime and development dependency in `website/package.json` is imported, configured or run by a script (a listed check); `npm ci`, lint, tests and build pass.
22. `api/README.md` names `npm run api:types` in both `admin/` and `website/`.

### Part B

23. Unit tests with `MemoryStorage` and a fake download: a first run copies every finish and agent of a small snapshot under `catalog/<32 hex>.png` with `image/png` and the immutable header; a second run downloads nothing; a key derived from a changed URL is new.
24. The command refuses, and reports by name: an `http` URL, another host, a redirect, a 3 MiB body, a JPEG, bytes that are not an image, a PNG of 4096 by 4096; it never overwrites an existing object; `--check` downloads nothing and exits 1 with one copy missing, 0 with none.
25. `GET /gloves/specialist`, `GET /knives/karambit/doppler-ruby`, the combo item routes and `GET /admin/agents` return `image_url` on `IMAGE_BASE_URL` under `catalog/` and `fallback_image_url` on the game's host; `api/openapi.json` and both apps' generated types include `fallback_image_url`.
26. `export-website --check` passes with `image_key` in both files and needs no network; the website's finish cards, combos page header, combo fallback pictures and agent list request our copy (tests check `src`).
27. In both apps, an image error switches the picture once to the fallback URL, and a second error does not loop (tests); a URL on another host shows no picture.
28. Local check on a separate Compose project: `copy-images` copies 733 pictures and exits 0, a second run copies none, `--check` exits 0; a copy answers 200 anonymously with `image/png` and the immutable header; the website (`npm run dev`) and the dashboard (`npm run preview`, under its CSP) load finish pictures from the bucket with no CSP violation; with one copy deleted, its card shows the game's picture; `sweep --dry-run` lists no `catalog/` key.

### Both parts

29. In `api/`: format, lint, mypy, `pytest`, the OpenAPI and export checks, and `docker build` pass, the image under 300 MB. In `admin/` and `website/`: `npm ci`, `api:types:check`, lint, tests and build pass (the website's build runs its type check); `typecheck` and `check:bundle` in `admin/`. The `api`, `admin` and `website` workflows pass on the pull request.
30. `gitleaks dir .` and `gitleaks git` over the branch report no leaks; no host other than the game's image host, `localhost` and public documentation is added to the repository.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 | `api/tests/combos/`: concurrent creates and batches against the test database, with a hook that holds both requests after the existence check; a forced id collision |
| 2 | `api/tests/combos/`: two concurrent publishes in opposite orders; the compiled queries contain `ORDER BY` |
| 3 | `api/tests/combos/`: string numbers, integers, decimals and the version bound on each body and the remove query |
| 4 | `api/tests/combos/test_batches.py`: update-only and mixed batches on a retired glove finish |
| 5 | `api/tests/test_openapi.py`: components and the enum against the raised codes; `npm run api:types:check` in both apps, `npm run typecheck` in `admin/` |
| 6 | `api/tests/test_migrations.py`: one-bound insert refused; round trip |
| 7 | `api/tests/catalog/`: codename and slug clash messages, a type override |
| 8 | `api/tests/test_errors.py` (new): a test route raising, on public, admin and worker paths; `caplog` for the traceback |
| 9 | `docker compose config` read by a test or script, and the Compose run, on a separate Compose project, recorded in Implementation notes |
| 10 | `api/tests/screenshots/test_queue.py`: two claims by one worker |
| 11 | `website/src/components/Search.test.tsx` (new) with the fake API |
| 12 | `website/src/pages/FinishFilter.test.tsx`, gloves and knives, with the fake API |
| 13 | A test reading `index.html`; manual in the iOS Simulator, recorded in Implementation notes |
| 14 | Manual: file sizes and widths listed in Implementation notes; README read |
| 15 | `admin/src/App.test.tsx` with the fake API failing |
| 16 | `admin/src/pages/EditComboPage.test.tsx` with a held refetch |
| 17 | `api/tests/catalog/test_snapshot.py`, `test_source.py`; mutation runs recorded |
| 18 | `api/tests/combos/test_guard.py` |
| 19 | `admin/src/pages/FinishPage.test.tsx`, `admin/src/combos/order.test.ts`, `admin/src/pages/BatchPage.test.tsx`, `website/src/viewer/ViewerWindow.test.tsx`; each strengthened test broken once in a scratch copy and seen to fail |
| 20 | `npm audit` in both apps, output in Implementation notes; a lockfile comparison against `main` |
| 21 | A script or test listing `website/package.json` dependencies and where each is used; `npm ci`, `npm run lint`, `npm test`, `npm run build` |
| 22 | Read `api/README.md` |
| 23, 24 | `api/tests/catalog/test_copy_images.py` (new) with `MemoryStorage` and a fake opener |
| 25 | `api/tests/catalog/test_routes.py`, `api/tests/combos/test_public.py`, `test_agents.py`; OpenAPI check |
| 26 | `export-website --check`; `website/src/pages/*.test.tsx` and `src/viewer` tests checking `src` |
| 27 | `website/src/components/CatalogImage.test.tsx` (new), `admin/src/combos/pictures.test.tsx` |
| 28 | Manual local check, recorded in Implementation notes |
| 29 | `api/`: `uv run ruff format --check .`, `uv run ruff check .`, `uv run mypy`, `uv run pytest`, `uv run python -m combo_api.openapi --check`, `uv run python -m combo_api.catalog export-website --check`, `docker build`. `admin/`: `npm ci`, `npm run api:types:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run check:bundle`. `website/`: `npm ci`, `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build`. CI on the pull request |
| 30 | `gitleaks dir . --no-banner --redact`; `gitleaks git --log-opts="origin/main..HEAD" --no-banner --redact`; a grep of added URLs |

## Open questions

None. On 2026-11-10 the owner approved the draft with every recommendation but one: the work stays one spec and one review, in two parts, rather than splitting Part B into a spec of its own. The answers are recorded in Design as the owner's choice: one review; the copy as a CLI command run by hand and by the `deploy/` spec; our copy first with one switch to the game's URL; the agents' pictures copied with the finishes; the drops as listed under "Dropped, with the reason"; and the two additions, removing the website's unused dependencies (R21) and covering `db` as well as `storage` (R9).

## Implementation notes

Built on `019-cleanup`, from `main` at the merge of spec 018.

### Agreed deviations

- **R10, an earlier claim is counted (2026-11-11, owner's choice).** R10 and the Design row "One claim per worker" close a worker's earlier live claims "without counting an attempt" when it claims again. A combo that crashes the renderer would then come straight back to the restarted worker, uncounted, for ever; an expired lease counts it today, so such a combo is failed after 3 tries. The owner chose to count it: the earlier claim is closed as a failed attempt with the new reason `abandoned` (the combo waits 1 minute, as after any first failure), and its late answers get 409 `claim_expired`. The dashboard shows "The screenshot worker asked for other work before answering." A worker's claims are taken one at a time (its row is locked for the claim), so concurrent claims from one worker still leave it at most one live claim.

- **R13, the page hidden behind the 3D window on phones (2026-11-11, owner's choice).** The Design row "iOS safe areas" sizes the window to `100lvh` so it reaches under Safari's toolbar. In the iOS Simulator (iPhone 17 Pro, iOS 26.3) neither `100lvh` nor `100dvh` reaches under the floating toolbar: a strip of the next combo card still showed below the window. The owner chose to hide the page while the window is open on a phone-sized screen: the window adds `viewer-open` to the root element while open, and `index.css` sets `#root` to `visibility: hidden` and the window back to `visible` below the "roomy" size, so only the site's background shows under the toolbar. Larger screens keep the dimmed page behind the window. The `viewport-fit=cover`, safe-area padding and body background of the Design row stay.

### Details settled while building

- **R1.** The insert runs in a savepoint (`queries.insert`), so a refusal leaves the request's transaction and its locks as they were. The test makes the existence check miss, as it would for a request that ran it before another stored the pairing; a third `public_id` collision in a row is a 500 `internal_error`.
- **R2.** `queries.lock` locks by `ORDER BY combos.id`; batch updates lock all their rows in that one query before the loop.
- **R4.** The refusal of a batch with a `create` item on a retired glove finish stays at `["body", "glove"]`, where it was: the glove is the retired item, not the knife item.
- **R5.** The codes are `combo_api.errors.ErrorCode`. The test collects every literal passed to `refuse` or `HTTPException` in the source and every backticked code in a response description, and compares both with the enumeration both ways. The dashboard's `ApiError.code` is the generated union; the fake API still sends unknown codes in tests, as a newer API could.
- **R7.** The clash message names the key to add (`type:<def_index>` of the new type).
- **R8.** `InternalErrors` is a plain ASGI middleware added before both CORS layers. `internal_error` is declared on every route through the app's `responses`, so `api/openapi.json` and both apps' types list a 500 everywhere; the schema tests of specs 007, 005 and 012 now expect it.
- **R9.** `compose.yaml` keeps the project name and includes `compose.services.yaml` with `env_file: api/.env`; project, volume and network names are unchanged (`docker compose config`). On the next `up` of an existing stack, `db` and `storage` are recreated once with their new environment; their volumes are kept.
- **R11.** The counts are read inside each result row, which exists only while the search is open, so leaving a type page still cancels its counts request (spec 014's test).
- **R12.** Filtered type cards are hidden, not removed, so each card's carousel keeps its place in the rotation.
- **R13.** The site header takes `env(safe-area-inset-left/right)` as a minimum below 768 px; the page gutters are wider than the insets above it.
- **R20.** The override is scoped: `"overrides": {"@typescript-eslint/typescript-estree": {"minimatch": "^11.0.1"}}`; it resolves to minimatch 11.0.8. Lint and the lint guard tests pass with it.
- **R21.** `scripts/dependencies.test.ts` lists every dependency and where it is used; tools used without an import are named with the reason.
- **Part B, website setting.** The old `VITE_IMAGE_ORIGIN` stops the website's dev server and build with a note to use `VITE_IMAGE_BASE_URL`.
- **Part B, pictures.** `CatalogImage` (website) and `Picture` (dashboard) try our copy, then the game's URL once; the dashboard's shows its empty box after both fail. `pictureUrl` (website) and `catalogPictureUrl` (dashboard) accept only our image origin and the game's host.
- **Part B, the fake APIs** send our copy as `image_url` and the game's URL as `fallback_image_url`.

### Criterion coverage

| # | Covered by |
| --- | --- |
| 1 | `api/tests/combos/test_races.py:42`, `:53`, `:73` and the batch and three-collision cases after them |
| 2 | `api/tests/combos/test_races.py:220` (a request waiting for a lock holds none, for ids and batches), `:237` (every locking query has `ORDER BY combos.id`) |
| 3 | `api/tests/combos/test_strict.py:47`, `:95` and the accepted-numbers case |
| 4 | `api/tests/combos/test_batches.py:205` |
| 5 | `api/tests/test_error_codes.py:45`, `:55`; `npm run api:types:check` in both apps; `npm run typecheck` in `admin/` |
| 6 | `api/tests/test_migrations.py:86` (both bounds alone); `test_upgrade_downgrade_upgrade` |
| 7 | `api/tests/catalog/test_validate.py:194`; `api/tests/catalog/test_source.py:348`, `:357` |
| 8 | `api/tests/test_errors.py:47` and the admin, worker and log cases after it |
| 9 | `api/tests/test_compose.py:61`, `:81`; Local checks |
| 10 | `api/tests/screenshots/test_queue.py:560`, `:585` (as agreed: the earlier claim counted as `abandoned`); `api/tests/screenshots/test_concurrency.py` (concurrent claims from one worker) |
| 11 | `website/src/components/Search.test.tsx:36` and the two cases after it |
| 12 | `website/src/pages/FinishFilter.test.tsx:126`, `:149` and the loading and failure case |
| 13 | `website/src/safeArea.test.ts:5`; `website/src/viewer/ViewerWindow.test.tsx:255` (the `viewer-open` class); Local checks (iOS Simulator) |
| 14 | `website/docs/screenshots/` (Local checks); `website/README.md` |
| 15 | `admin/src/App.test.tsx:396` |
| 16 | `admin/src/pages/EditComboPage.test.tsx:143` |
| 17 | `api/tests/catalog/test_snapshot.py:158`, `:225`; `api/tests/catalog/test_source.py:255`; each failed with its behaviour broken (retired finishes listed, retired types listed, type retirement not reported, a flag that is not a boolean) |
| 18 | `api/tests/combos/test_guard.py:62` (the sampled routes are the app's own), `:92` (a 204 delete) |
| 19 | Spec 017: `admin/src/pages/FinishPage.test.tsx:278` (the list is on the page when the position is restored), `:307` (all values, the whole body on Enter, "Order changed."), `:398` (the formatted time; Save disabled during the conflict, enabled after "Keep mine"), `admin/src/combos/order.test.ts:18` (9.95); the four behaviours: `FinishPage.test.tsx:498` (the end-of-list texts), `:361` (the label for screen readers only), `:398` (Save during a conflict), `admin/src/pages/BatchPage.test.tsx:350` (the step). Each failed with its behaviour broken (description and agent dropped from the save, the conflict time hidden, no rating above 9.95). Spec 018 criterion 7: `website/src/viewer/ViewerWindow.test.tsx:255` for Close, Escape, a forwarded Escape and Back; all four fail if the iframe is not blanked |
| 20 | `npm audit` in both apps: 0 vulnerabilities; lockfiles only upgraded (minimatch and its own dependencies), never downgraded |
| 21 | `website/scripts/dependencies.test.ts:55`; 22 dependencies removed |
| 22 | `api/README.md`, OpenAPI snapshot section |
| 23 | `api/tests/catalog/test_copy_images.py:74`, `:94` |
| 24 | `api/tests/catalog/test_copy_images.py:113`, `:143`, `:255`, `:269`, `:304`, `:309`, `:346`, and the retry case |
| 25 | `api/tests/combos/test_image_urls.py:23`, `:31`; OpenAPI check |
| 26 | `api/tests/catalog/test_export.py:18`; `website/src/pages/FinishCards.test.tsx:273`; `website/src/pages/Combos.test.tsx` (combo pictures); `website/src/viewer/ViewerControls.test.tsx` (agent list) |
| 27 | `website/src/components/CatalogImage.test.tsx:9`; `admin/src/combos/pictures.test.tsx:170`; `website/src/pages/Combos.test.tsx` (a copy off the host shows the game's picture) |
| 28 | Local checks |
| 29 | Results |
| 30 | Results |

### Local checks

On a separate Compose project, `combo-skin-019`, with its own ports, image tag and volumes, through an override file outside the repository and an `api/.env` made from `api/.env.example` with those ports; the owner's stack was not touched.

- **Criterion 9.** `docker compose up -d --build --wait` from the new files: `db`, `storage` and `api` healthy, `migrate`, `catalog` and `storage-init` exited 0 (both buckets present, the policy unchanged). `docker inspect` lists only `POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB` (besides the image's own) for `db`, and only `RUSTFS_ACCESS_KEY` and `RUSTFS_SECRET_KEY` (besides the image's own) for `storage`. Against the repository's files `docker compose config` keeps the project `combo-skin`, the volumes `combo-skin_db-data` and `combo-skin_storage-data` and the published ports.
- **Criterion 28.** `copy-images` copied 733 pictures in 24 s and exited 0; a second run printed "Copied 0, already there 733, failed 0"; `--check` printed "Missing 0" and exited 0. A copy answered 200 anonymously with `image/png`, `public, max-age=31536000, immutable` and 91,643 bytes. `sweep --dry-run` saw no object under `catalog/`. A website build against the stack (`vite preview`) showed all 19 Specialist finishes from the bucket; with Karambit | Fade's copy deleted, its card showed the game's picture and the other 34 cards their copies; `copy-images` then copied the 2 deleted copies back. The dashboard's build carries `img-src 'self' <game host> <the stack's image origin>`; in that page a copy loaded and an image from another host was blocked by the policy.
- **Criterion 13.** iOS Simulator, iPhone 17 Pro, iOS 26.3, Safari, against a production build: upright, with the 3D window open, only the site's background shows under the floating toolbar, and the window's name row and Inspect row stay clear of the Dynamic Island and the toolbar; sideways, the window's contents and the page's header and cards stay clear of the Dynamic Island and the home indicator, and nothing of the page shows. The first build (Design's `100lvh`) still showed the next card under the toolbar; see Agreed deviations. The header search, opened sideways, showed "3 combos" and "1 combo" beside its results.
- **Criterion 14.** The four screenshots were taken at 1440 px wide in headless Chrome with a temporary profile, from a production build reading the owner's local API (read only), so they show real combos and screenshots: `home.png` 179,932 bytes, `search-gloves.png` 306,051, `glove-finishes.png` 328,277 and `combos.png` (cropped to its first row of cards, 1440 by 812) 366,525, each re-encoded losslessly.

### Results

On the branch's last code commit, in the worktree (2026-11-11):

- `api/`: `ruff format --check` (129 files formatted), `ruff check`, `mypy` (120 files) pass; `pytest` 504 passed, none skipped; the OpenAPI and `export-website` checks pass; `docker build` 278,240,079 bytes.
- `admin/`: `npm ci`, `api:types:check`, lint, typecheck pass; 374 tests in 27 files pass; build and `check:bundle` pass; `npm audit` finds 0 vulnerabilities.
- `website/`: `npm ci`, `api:types:check`, lint pass; 342 tests in 18 files pass; build passes with no chunk-size warning; `npm audit` finds 0 vulnerabilities.
- `gitleaks dir .` and `gitleaks git` over the branch: no leaks.
- Criterion 29's CI runs wait for a push.

### Follow-ups

- Picture copies whose URL leaves the snapshot stay in the bucket (Design); a `sweep` of `catalog/` against the snapshot could remove them if they ever add up.
- The `deploy/` spec runs `copy-images` after each deploy, lists both image origins in the website's `img-src`, and sets `VITE_IMAGE_BASE_URL` for production.
- In the Simulator, the first tap on "View in 3D" after a page load did nothing and the second opened the window, both times it was tried. Worth a look on a real phone.

### Changes during the audit (2026-11-11)

The audit (see Audit) found these; each was fixed on the branch with a test, none changes a requirement.

- **The Compose config test** (`api/tests/test_compose.py`) now runs `docker compose config` without the API's settings in its environment: the `api` workflow sets them, and Compose prefers them to `api/.env`, so the missing-value case failed in CI (dacdd39).
- **`copy-images`** reports every error against its picture and goes on: a header past Pillow's decompression bomb limit is "larger than 2048 by 2048", any download error "could not be downloaded (<error type>)", a storage error "could not be stored (<error type>)". A picture is decoded in full after `verify`, so image data that does not inflate is refused. It downloads only from exactly the game's image host, with no port, user info or backslash. Failures are keyed by image key (07410da).
- **Criterion 24's tests**: the refusals of an `http` URL, a large body and a wrong content type are also checked as reported by name through `copy`, and 301, 302, 303, 307 and 308 through the real opener (07410da).
- **R10**: a claim with nothing else due now commits, so the abandoned earlier claim stays closed; the spec 015 lease test probes with a second worker, as the same worker asking again now abandons its claim (7356af6).
- **R7**: a type slug clash names the override key of the type that is not in the previous snapshot (60e4a70).
- **`api/README.md`**: `copy-images` loads the API's settings and connects only to storage (9584b05).
- **Dashboard**: the unused `pictureUrl` is removed; its refusal cases test `catalogPictureUrl` in `admin/src/api/pictures.test.ts` (14f7723).
- **R10 under concurrency (after the audit commit)**: `still_active` took only a share lock on the worker's row, so one worker's concurrent claims did not wait for each other; each one's `abandon` saw only committed claims, so two could both find nothing to abandon and leave the worker two live claims, and a later one abandoned claims that had committed meanwhile. A claim now locks the worker's row outright, so one worker's claims are taken one at a time; answers still share the lock, and a revoke waits for either. `test_concurrency.py` now sends its concurrent claims from one worker each (its intent: no combo given twice), and a new test holds three concurrent claims from one worker at the same point and finds one live claim and two abandoned (15f146f).
- **`website/src/pages/ImageClicks.test.tsx`**: the card-by-card press test, about 1.6 s locally (as on `main`), has a 20 s limit; it passed the 5 s default on one CI run (8d67e70).

## Audit

**Date:** 2026-11-11 · **Branch:** 019-cleanup · **Commit:** 15f146f (code; the audit commits change only this spec)
**Verdict:** Pass with follow-ups

The first pass, on commit e7ff670, found three blocking defects and some smaller ones, all fixed on the branch with tests before this verdict (Implementation notes, Changes during the audit): the Compose config test depended on the runner's environment and failed in CI; `copy-images` let errors other than `OSError` (a decompression bomb header, `http.client` errors, storage errors) end the whole run with no report (R24); and a PNG was only checked chunk by chunk, so one whose image data does not decode was stored (S1). This table was first written for commit 8d67e70; after it, CI's pull request run on the audit commit failed on the concurrent claims test, a real race in R10, fixed in 15f146f (see the first finding). The table holds for 15f146f.

All checks ran in the branch's worktree from a clean install (`uv sync --locked` into a new environment, `npm ci` in both apps), the API tests against a separate Compose project with its own ports and volumes, removed afterwards; no `.env` was read. The code was read against Requirements, Design, API / data model and Security a second time by a reviewer who had not written it. Where a manual step is listed, it was repeated for this audit, not taken from Implementation notes.

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Pairing race 409, batch 409, `public_id` collision retried | Pass | `api/tests/combos/test_races.py:42` and the batch, collision and three-collision cases after it; the race is simulated by making the existence check miss (follow-up) |
| 2 | Concurrent publishes in opposite orders; locking queries ordered | Pass | `test_races.py:220` (a waiting request holds no lock, for ids and batches), `:237` (`ORDER BY combos.id` on every combo lock); locks tested at the function level (follow-up) |
| 3 | Numbers as text refused, integers and decimals accepted, `version` bound | Pass | `api/tests/combos/test_strict.py:47`, `:95` and the accepted-numbers case |
| 4 | Update-only batch on a retired glove accepted; with a create refused | Pass | `api/tests/combos/test_batches.py:205`; the refusal stays at `["body", "glove"]` (recorded) |
| 5 | `ValidationError` fields, `Error.detail` enumeration, types | Pass | `api/tests/test_error_codes.py:45`, `:55`; `npm run api:types:check` in both apps; `npm run typecheck` in `admin/` |
| 6 | One float bound refused; migration round trip | Pass | `api/tests/test_migrations.py:86`; `test_upgrade_downgrade_upgrade` |
| 7 | Codename message, clash message, type override | Pass | `api/tests/catalog/test_validate.py:194`; `test_source.py:348`, `:368` (the new type's key, whatever the order; fixed in the audit), `:357` |
| 8 | Unhandled exception: 500 `internal_error`, CORS, `no-store`, log | Pass | `api/tests/test_errors.py:47` and the admin, worker and log cases |
| 9 | `db` and `storage` get only their settings; stack healthy; missing value stops `up` | Pass | `api/tests/test_compose.py:61`, `:81` (now independent of the runner's environment; fixed in the audit); `docker compose config` on the `combo-skin` project name: volumes `combo-skin_db-data` and `combo-skin_storage-data`, `db` gets `POSTGRES_DB`, `POSTGRES_PASSWORD`, `POSTGRES_USER` only, `storage` gets `RUSTFS_ACCESS_KEY`, `RUSTFS_SECRET_KEY` only, the API containers all of `api/.env`; a separate project came up healthy with `migrate`, `catalog` and `storage-init` exiting 0 |
| 10 | One live claim per worker | Pass | As agreed (recorded): `api/tests/screenshots/test_queue.py:560`, `:585`, and `api/tests/screenshots/test_concurrency.py:133` (three concurrent claims from one worker leave one live claim; failed 5 times in 5 before 15f146f, passes after), (with nothing else due the earlier claim is still abandoned; fixed in the audit) |
| 11 | Search counts: requested on open, wording, none while loading or failed | Pass | `website/src/components/Search.test.tsx:36` and the two cases after it |
| 12 | "Has combos" on `/gloves` and `/knives` | Pass | `website/src/pages/FinishFilter.test.tsx:126` and the empty and loading cases |
| 13 | `viewport-fit=cover`; iOS window and page | Pass | `website/src/safeArea.test.ts:5`; `website/src/viewer/ViewerWindow.test.tsx:255` (`viewer-open` on open, gone after every close); iOS Simulator (iPhone 17 Pro, iOS 26.3, Safari, a dev server on port 4173 reading the local API): upright, the window open shows only the site's background under the toolbar and its rows clear of the toolbar and Dynamic Island; sideways, the window clears the Dynamic Island and nothing of the page shows. The agreed deviation (the page hidden on phones) is recorded |
| 14 | README screenshots | Pass | `website/docs/screenshots/`: four PNGs at 1440 px wide, 179,932 to 366,525 bytes; alt texts in `website/README.md:42` to `:48` describe them |
| 15 | API unreachable on load | Pass | `admin/src/App.test.tsx:396` and the no-session case |
| 16 | Delete disabled until the combo is read again | Pass | `admin/src/pages/EditComboPage.test.tsx:143` |
| 17 | Catalog retirement tests can fail | Pass | `api/tests/catalog/test_snapshot.py:158`, `:225`; `test_source.py:255` |
| 18 | `no-store` on every admin route, from the app's list, a 204 delete | Pass | `api/tests/combos/test_guard.py:62`, `:92`; login, logout and `/admin/me` are covered by `api/tests/admins/test_require_admin.py:283` (follow-up) |
| 19 | Spec 017 criteria 14 to 17 and the four behaviours; spec 018 criterion 7 | Pass | `admin/src/pages/FinishPage.test.tsx:278`, `:307`, `:361`, `:398`, `:498`; `admin/src/combos/order.test.ts:18`; `admin/src/pages/BatchPage.test.tsx:350`; `website/src/viewer/ViewerWindow.test.tsx:255` |
| 20 | `npm audit` clean, nothing downgraded | Pass | `npm audit` in both apps: 0 vulnerabilities; the lockfile diff only removes packages or raises `minimatch` and its own dependencies |
| 21 | Every website dependency used | Pass | `website/scripts/dependencies.test.ts:55` |
| 22 | API README names both apps' `api:types` | Pass | `api/README.md`, OpenAPI snapshot section |
| 23 | Copies of every picture once, key from the URL | Pass | `api/tests/catalog/test_copy_images.py:74`, `:94` |
| 24 | Refusals reported by name; no overwrite; `--check` | Pass | `test_copy_images.py:113`, `:255` (bomb header, image data that does not decode), `:269` (any download error reported, not raised), `:304` (only the game's host itself), `:309` (http, size and content type reported by name through `copy`), `:346` (301, 302, 303, 307 and 308 refused by the real opener), `:143`; all added or tightened in the audit |
| 25 | API `image_url` and `fallback_image_url` | Pass | `api/tests/combos/test_image_urls.py:23`, `:31`; OpenAPI check |
| 26 | Export keys, website requests our copy | Pass | `api/tests/catalog/test_export.py:46`; `export-website --check`; `website/src/pages/FinishCards.test.tsx:273` |
| 27 | One fallback, no loop, other hosts refused | Pass | `website/src/components/CatalogImage.test.tsx:9`; `admin/src/combos/pictures.test.tsx:170`; `admin/src/api/pictures.test.ts:29` |
| 28 | Local copy, check, headers, apps, fallback, `sweep` | Pass | On the audit's Compose project: `copy-images` copied 733 and exited 0, a second run copied none, `--check` printed "Missing 0"; a copy answered 200 with `image/png` and `public, max-age=31536000, immutable`; `sweep --dry-run` saw no `catalog/` key. A website build against it loaded all 19 Specialist finishes from the bucket; with Mogul's copy deleted its card loaded the game's picture and the other 18 their copies. The dashboard build's policy is `img-src 'self' <game host> <the project's image origin>`; under it a copy loaded and an image from another host was blocked. All 733 snapshot URLs pass the tightened host rule |
| 29 | Lint, tests, build in all apps; CI | Pass | Table below; CI on the pull request (see below) |
| 30 | No leaks; no new hosts | Pass | gitleaks below; added URLs are `localhost`, `127.0.0.1`, placeholder `example.com` hosts, the game's public image host and public documentation |

| Check | Command | Result |
| --- | --- | --- |
| Lint | `api/`: `uv run ruff format --check .`, `uv run ruff check .`, `uv run mypy`; `admin/`: `npm run lint`, `npm run typecheck`; `website/`: `npm run lint` | Pass |
| Tests | `api/`: `uv run pytest` (522 passed); `admin/`: `npm test` (379 passed in 27 files); `website/`: `npm test` (342 passed in 18 files) | Pass |
| Build | `api/`: `docker build` (278,313,352 bytes, under 300 MB), `python -m combo_api.openapi --check`, `python -m combo_api.catalog export-website --check`; `admin/`: `npm run build`, `npm run check:bundle`, `npm run api:types:check`; `website/`: `npm run build` (no chunk-size warning), `npm run api:types:check` | Pass |
| CI | `api`, `admin` and `website` workflows on the pull request | Pass on 15f146f: `api` (jobs `check` and `docker`), `admin` and `website` (job `build`) succeeded on both the push and the pull request runs (43035471772, 43035478846; 43035471799, 43035479003; 43035472002, 43035478792). Earlier: the `api` job `check` failed on e7ff670 (the Compose test), one `website` run on dacdd39 (the press test's time limit), and the `api` pull request run on the audit commit 112179c (the R10 race, below) |
| Secret scan | `gitleaks git --log-opts="origin/main..HEAD"`, `gitleaks dir .` | Pass |
| Public exposure | manual review of `git diff origin/main...HEAD` and `git log`; `git check-ignore -v` on the local configuration paths; tracked-file check | Pass: no secrets, private hosts or paths; every commit authored by the owner with a one-line message and no trailers; local configuration ignored, no `.env` tracked |
| Design conformance | manual review, and an independent reading | Pass: the two agreed deviations (R10, R13) are recorded; the details found are fixed or listed below |

**Findings**
- (blocking, fixed) R10 under concurrency: `still_active` took a share lock on the worker's row, so one worker's concurrent claims did not wait for each other. Each claim's `abandon` saw only committed claims, so two could both find nothing to abandon and the worker held two live claims; a later claim abandoned claims that had committed meanwhile, putting their combos a minute out, so `test_concurrency.py::test_concurrent_claims_never_share_a_combo` (twenty claims with one worker's token) could see fewer than ten 200s. It failed on the pull request run of 112179c and passed on the push run. A claim now locks the worker's row `FOR UPDATE`, so one worker's claims are taken one at a time (answers keep the share lock; a revoke waits for both). The concurrent test now uses one worker per claim, and a new test holds three concurrent claims from one worker at the same point; the API suite then passed 3 times without and 3 times with the CI workflow's settings in the environment (15f146f).
- (blocking, fixed) `api/tests/test_compose.py` ran `docker compose config` with the runner's environment; the `api` workflow sets the API's settings there and Compose prefers them to `api/.env`, so the missing-value case passed `config` and the job failed. The test now leaves those variables out (dacdd39).
- (blocking, fixed) `copy-images` (R24): a PNG header past Pillow's decompression bomb limit, `http.client` errors (a broken chunked body, a bad status line, an invalid URL) and storage errors were not caught per picture, so the task group ended the whole run with a traceback and no summary. Every error is now reported against its picture and the other copies go on (07410da).
- (blocking, fixed) S1, "stores only bytes that decode as a PNG": `checked` only ran `verify`, which checks chunk checksums but never inflates the image data, so a PNG with corrupt data was stored. The picture is now decoded in full after `verify` (07410da).
- (fixed) S1, "the game's image host": the download accepted any `*.steamstatic.com` host, any port and user info, and a backslash that `urlsplit` and `urllib` read differently. It now requires exactly the game's host (07410da). The snapshot's validation still accepts any host under that domain; a URL elsewhere would be reported by `copy-images` as refused.
- (fixed) Criterion 24's refusals of an `http` URL, another host, a redirect and a large body were tested on `download` only, and the redirect only through `redirect_request` with 302. They are now also reported by name through `copy`, and 301, 302, 303, 307 and 308 are refused through the real opener (07410da).
- (fixed) R10: when nothing else was due, the claim's rollback undid the abandon, so the earlier claim stayed live until its lease expired. It is now committed (7356af6); the spec 015 lease test now probes with a second worker.
- (fixed) R7: in a clash between an existing and a new type listed first, the message named the existing type's override key, which has no effect. It now names the new type's (60e4a70).
- (fixed) `copy-images` keyed failures by display name, so two pictures with one name would merge in the report; keyed by image key now (07410da). `api/README.md` said the command needs storage settings and not the database settings; it loads the API's settings and connects only to storage (9584b05). The dashboard's `pictureUrl` was unused after Part B; removed, and its refusal cases moved to `catalogPictureUrl`, which had none (14f7723).
- (fixed, older than this branch) `website/src/pages/ImageClicks.test.tsx`'s card-by-card press test takes about 1.6 s locally, on `main` as here, and passed the 5 s limit on one of four CI runs, failing the five tests after it. It has a 20 s limit now (8d67e70).
- (follow-up) `copy-images` lists the bucket, then writes: two runs at the same moment could write the same key twice, with the same picture. A conditional write (`If-None-Match: *`) would make "never overwrites" hold across runs, once R2 and RustFS are both checked for it.
- (follow-up) Criterion 1's race is simulated by making the existence check miss, and criterion 2's by locking through the lock functions on two connections, not by two concurrent HTTP requests; the paths and the lock order are covered.
- (follow-up) The 500 from `InternalErrors` also carries `no-store` on public routes; R8 names admin and worker routes. Harmless, not recorded.
- (follow-up) First tap on "View in 3D" in the iOS Simulator: it does open the window, after a delay with nothing on screen while the window's code (a lazily loaded chunk) arrives; `main` behaves the same, so this branch is not the cause. Some feedback on that first open, or loading the chunk earlier, would help on a phone.

