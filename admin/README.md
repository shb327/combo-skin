# Combo Skin admin

[![admin](https://github.com/shb327/combo-skin/actions/workflows/admin.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/admin.yml)

The admin dashboard for Combo Skin: a Vite, React and TypeScript app where the owner and the admins they create manage the site. It logs in against the API in [`api/`](../api) and talks to it only through a client typed from the API's OpenAPI snapshot. It has login, the session, and the screens that enter and manage combos (see [Screens](#screens) and [`docs/specs/`](../docs/specs)).

## Prerequisites

- [Node.js](https://nodejs.org/) 24 and npm 11.
- The API running locally, for logging in: see [`api/README.md`](../api/README.md). It needs [Docker](https://docs.docker.com/get-started/) with Compose v2.

## Getting started

From the repository root, start the API with the example settings. They allow this app's origin, `http://localhost:5174`, in `ADMIN_ORIGINS`, and turn off the Secure cookie flag for plain http:

```bash
cp api/.env.example api/.env
docker compose up -d --wait
```

Create an admin account. The command asks for the password twice at a hidden prompt:

```bash
docker compose exec api python -m combo_api.admins create <username>
```

Then run the app:

```bash
cd admin
npm ci
npm run dev
```

Open http://localhost:5174 and log in. Use `localhost`, not `127.0.0.1`: the session cookie belongs to the API at `localhost:8000`, and the browser sends it only to the same site.

If login says it cannot reach the API, check that the API is running, and that `ADMIN_ORIGINS` in `api/.env` lists `http://localhost:5174`. An `api/.env` copied before admin login existed lacks that line; copy the admin lines from `api/.env.example` and restart the API.

## Screens

- **Home**: the two directions, By gloves and By knife; the number of combos and how many glove and knife finishes still have none; then how many drafts exist across all finishes, with **Publish all drafts** (asks first; unpublished combos stay unpublished), then a link to the knife order, which is not in the navigation, and **Configure**, which opens the Screenshots page. The Screenshots box counts the combos in each screenshot state. The navigation reads Home, By gloves, By knife, Screenshots, Suggestions, Reports, Stats, with the number of new pairs and of new reports beside Suggestions and Reports, and "!" at both while the last try to collect failed.
- **By gloves** (`/gloves`): search for a glove finish by any words of its type and name ("kimono spec"), or browse: the glove types are listed under the search, and each type's page (`/gloves/<type>`) lists its finishes with their float range and how many combos and drafts each has. A finish's page shows its combos: knife, rating, conditions and status, with filters by status and knife finish and sorting by rating or last change. The sort and filters are kept in the address (`?sort=updated&status=draft&knife=doppler-ruby`, defaults left out), so a combo's Back link and the browser's Back return to the same view, scrolled to where it was. Each combo's rating can be changed in the list and saved with its **Save** button or Enter; leaving the field saves nothing and marks it "Not saved", and Escape restores the stored rating. A combo changed by another admin meanwhile is not overwritten: the list shows their change with **Use theirs** and **Keep mine**. An edited combo keeps its place until **Sort again**. Sorted by rating, a combo can be dragged by its handle (mouse, press and hold on a touch screen, or Space, Up and Down, Space on the keyboard): it gets the rating halfway between its new neighbours, rounded down to the hundredth, or 0.05 above the first or below the last; where no rating fits (8.62 and 8.61), nothing changes and the list says so. From there, **Add knife** creates one combo, and **Start a batch** enters many.
- **Batch**: pick a knife finish name (Ruby, Blue Steel, ...). Every knife type that has it is listed in the knife order, ticked; a knife type already paired with these gloves shows as "already exists", unticked, and can be ticked to update its rating and description; it keeps its current description unless you type one. The top rating fills the next knives a **Step** lower each (0.05 unless changed, from 0.01 to 1.00), never below 0; any rating can be typed by hand, and the knives below follow it. **Own rating** beside a knife's rating makes that box the knife's own rating: it moves no other knife, and pressing it again returns the knife to its previous rating. Until **Refill from top**, the knives can be put in another order for this batch only, without changing the shared knife order: drag a knife by its handle (mouse, press and hold on a touch screen, or Space, Up and Down, Space on the keyboard; Escape cancels), or choose its position; **Refill from top** sets the order, and **Change order** opens it again. The order, step and lock are kept with the batch's other unsaved values. Float ranges, pattern seeds, the screenshot agent and the description apply to every knife, and each knife can have its own (a knife's own agent can be "Default" while the batch has another). Save creates everything as drafts, all or nothing, then offers to publish the new combos.
- **By knife** (`/knives`, `/knives/<type>`): the same for knives, searched or browsed by type, adding gloves one at a time.
- **Edit** (`/combos/<id>`): the combo's screenshot (its 1280 pixel version), its screenshot state and, after a failure, why, as fixed text; **Ask for a new screenshot** (no confirmation: nothing public changes until the new one arrives). Rating, float ranges, pattern seeds, screenshot agent and description, saved with the version that was read. If someone else saved first, the page shows their values and yours, and you keep yours or take theirs. Publish, unpublish, and delete a draft or unpublished combo.
- **Knife order** (`/knife-order`): move knife types up, down or to a position, then save. Shared by every admin.
- **Screenshots** (`/screenshots`): the default agent, used by every combo without its own screenshot agent, with how many combos use it. Choosing another asks first; once saved, the page says how many combos get a new screenshot. **Screenshot workers**: the workers (name, created, last seen, revoked); **Create worker** with a name shows its token once, in a read-only field with **Copy** ("Shown once"); the token is kept only in the page's own state, never in the unsaved changes store or browser storage, and is gone when you leave the page. **Revoke** asks first, naming the worker; its token stops working at once. **Failed screenshots**: combos whose screenshot failed three times for their current values, with links to them and **Ask again for all failed**.
- **Suggestions** (`/suggestions`): the combos suggested on the website (spec 039), one entry for each pair, the one with the newest message first: New, Resolved or All. Beside the list, the open pair shows everything written about it, as plain text. If there is a combo of the pair, in any status, it says so and links to it. The gloves and the knife link to their pages, where combos are added; nothing here adds one, and adding one resolves nothing. **Resolve** covers the messages shown, so a pair that is sent again is new again; **Mark new** undoes it; **Delete** removes one message after a confirmation. A pair the catalog doesn't know shows with the names as sent, and as any other once the catalog has it.
- **Reports** (`/reports`): the bug reports sent from the website (spec 038), newest first: New, In progress, Done or All. Each shows when it was sent, the text, the contact, the browser and the screen and window size, all as plain text; nothing in it is made a link. **Mark in progress**, **Mark done**, **Mark new**, and **Delete** after a confirmation. Both pages say when submissions were last collected from the inbox, with **Collect now**, and why the last try failed. The counts follow each page that opens, not a clock, which would keep the session alive.
- **Stats** (`/stats`): how the website is used (spec 041), as daily totals in UTC, for 7, 30 or 90 days or all time. Five boxes show the item page views, combo views, 3D views, playground opens and searches; the chosen one is in the chart, by day, or by week when the range is over 120 days. Point at a bar for its number. A paler bar is still being counted, and "!" marks a day on which the inbox reached its limit and stopped counting. **Most popular** lists the top 10 combos, gloves and knives, by views or by 3D views, each linked to its page here; **In the 3D views** lists what is picked most in the playground, and the maps and agents. A name that doesn't fit is cut short, and shows in full on hover. The page says when the counts were last collected, with **Collect now**, and why the last try failed. Counts are collected apart from submissions, so "!" in the navigation says nothing about them. **Make a report** asks for a period (the last 7, 30 or 90 days, or two dates, all before today) and opens a one-page summary of it (`/stats/summary`, spec 047): the totals with their change from the period before, the size of the library, a chart, and the top combos, gloves and knives. **Save as PDF** opens the browser's print dialog. The report can also say where the visits come from: copy them from Cloudflare Web Analytics into the dialog's four boxes, one name and number to a line (`Germany 412`, or `1.3k`), or leave them empty. They are kept only in that tab's history entry, and never sent anywhere. This is not the **Reports** page, which has the bug reports from the site.

**Screenshot agents.** Every combo form has a screenshot agent: the agent whose arms hold the knife and gloves in the combo's screenshot. It shows the chosen agent's picture and name, or "Default" with the default agent's. Focusing its search opens the whole list: "Default" first, then Counter-Terrorists and Terrorists; type any words of a name (`darryl`, `nswc`) to narrow it, pick with the keyboard, or choose **Use default**. An agent the API refuses (for example one retired since the list loaded) is marked at the picker.

**Special patterns.** Where pattern groups exist for an item's finish and type (Blue Gem and Gold Gem on Case Hardened, ...; spec 020), **Add special pattern** appears beside its pattern seeds on the add and edit pages. It opens a list of each group with that type's example seed, "Blue Gem · 387"; Enter or Space opens it, Tab moves through it, Escape closes it. Picking one sets the seeds to that seed and shows the group by name, with **Remove**, which clears the group and keeps the seeds. The seeds can still be changed; the group stays, but needs at least one seed. The combo lists name it: "Knife Blue Gem · 387". In a batch, **Add special pattern** in the batch-wide knife values lists the groups of the knife finish, and gives every new knife its own seed of the group, shown on its row ("Blue Gem · 601"); a new knife the group does not cover is unticked and moved to the end of the batch, so the knives it covers come first, and says so ("Unticked: no Gold Gem for this knife", with a count and the names under the group); no rating changes. Ticked again by hand, it says "No Gold Gem for this knife", takes any pattern and stays where it is; **Remove** ticks again the knives the group unticked, at the end, and a new pick decides again. Knives with their own knife values are not unticked. A knife's own knife values start from its seed and group and can change both; clearing them returns it to the batch-wide group. Combos that already exist keep their patterns. The groups themselves come from the API's groups file and cannot be changed here.

**Screenshot states** show as text badges, never colour alone, in every finish page's list and on the edit page: None (no screenshot yet), Waiting (an older screenshot is shown, a new one is due), Done, Failed, and Rendering beside None or Waiting while a screenshot worker is drawing it.

Ratings are typed with a dot or a comma and shown with two decimals; the Up and Down arrow keys step by 0.05. Float values take up to 4 decimals and must lie inside the finish's own range.

**Unsaved changes** are kept in memory, never in browser storage. When the session ends (60 minutes idle, or its 12-hour limit) with a form or batch unsaved, logging in again as the same admin in the same tab brings back every value, with a notice and a way to discard them. Leaving a form for another page keeps its values too. They are lost on a reload or a closed tab, which the browser warns about first; logging out asks before discarding them, and logging in as another admin discards them.

## Scripts

Run from `admin/`.

| Script | Does |
| --- | --- |
| `npm run dev` | Dev server at http://localhost:5174. Fails if the port is taken, instead of moving to another one the API would not allow |
| `npm run build` | Type check, then production build into `dist/` |
| `npm run typecheck` | Type check only (`tsc -b`) |
| `npm run lint` | ESLint |
| `npm test` | Vitest, once |
| `npm run preview` | Serves `dist/` at http://localhost:5174 |
| `npm run api:types` | Regenerates `src/api/schema.d.ts` from `../api/openapi.json` |
| `npm run api:types:check` | Exits 1 if `src/api/schema.d.ts` is out of date |
| `npm run check:bundle` | Checks `dist/` after a build: robots and Content Security Policy tags, nothing loaded from another host, no unexpected absolute URLs |

## Configuration

The app reads two settings, at build time:

| Variable | Default | Meaning |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:8000` | The API origin: `http` or `https`, a host and an optional port, with no path or trailing slash. Plain `http` only for `localhost`. An invalid value stops `npm run dev` and `npm run build` with an error naming the variable |
| `VITE_IMAGE_ORIGIN` | `http://localhost:9000` | Where combo screenshots and our copies of the catalog's pictures load from: the public bucket's origin, with the same rules. The default is the local storage service of the Compose stack. Screenshots on any other origin are not shown; a picture whose copy fails to load shows the game's picture instead |

Set it in the environment or in `admin/.env.local` (see [`.env.example`](.env.example)). Every `VITE_` variable is public: Vite writes its value into the built JavaScript. Never put a secret in one.

The built `index.html` carries a Content Security Policy that allows connections only to the app's own origin and this API origin, so a build talks only to the API it was built for, and images only from the app, the game's image host and `VITE_IMAGE_ORIGIN` (`img-src 'self' https://community.akamai.steamstatic.com <VITE_IMAGE_ORIGIN>`). `npm run check:bundle` expects exactly this policy. The dev server has no policy, because hot reload injects inline scripts.

## API types

`src/api/schema.d.ts` is generated by [openapi-typescript](https://openapi-ts.dev/) from the API's committed snapshot, `api/openapi.json`, and committed. Do not edit it by hand. Request and response types come only from it, and [openapi-fetch](https://openapi-ts.dev/openapi-fetch/) uses it to type each call.

After the API changes and `api/openapi.json` is regenerated (`uv run python -m combo_api.openapi` in `api/`), regenerate the types in the same pull request:

```bash
npm run api:types
```

The `admin` workflow runs `npm run api:types:check` and fails if they are out of date. Neither command needs the API running or the network.

## Tests

```bash
npm test
```

Tests use Vitest with jsdom and Testing Library, next to the code as `*.test.ts(x)`. They run against a fake API (`src/test/fakeApi.ts`, with a small catalog and combo store in `src/test/fakeCatalog.ts`): a `fetch` function that answers the login, catalog and combo routes with bodies typed from the schema and records every request. Login against the real API is checked by hand (see Getting started), because an admin can only be created at an interactive terminal.

Lint guard rails, tested in `src/lint.test.ts`: only `src/api/client.ts` may make network requests; nothing may use `localStorage`, `sessionStorage`, IndexedDB or `document.cookie`, render HTML from strings, or call `console.log`. The rules also catch these through other objects (`window.document.cookie`) and refuse aliases of browser globals (`const d = document`), so they cannot be sidestepped by accident.

## Project structure

| Path | Contents |
| --- | --- |
| `index.html` | Page shell, with the robots meta tag |
| `vite.config.ts` | Vite and Vitest configuration, the API origin check, the Content Security Policy |
| `eslint.config.js` | ESLint, with the guard rails |
| `scripts/api-types.mjs`, `scripts/check-bundle.mjs` | API types generation and check; the build check |
| `src/combos/` | Shared pieces of the combo screens: value parsing and checks, the batch rating fill and rows, the search combobox (finishes and agents), the screenshot agent picker, special patterns, screenshot state badges and texts, the edit page's screenshot panel, workers and failed screenshots, mapping API refusals to fields, server state with TanStack Query, the unsaved changes store, and the form components |
| `src/main.tsx`, `src/App.tsx` | Entry point; routes |
| `src/index.css` | Tailwind, the website's colour tokens, Montserrat |
| `src/api/` | `schema.d.ts` (generated), `client.ts` (the only network code), `errors.ts` (messages), `origin.ts` (origin checks), `images.ts` and `screenshots.ts` (the picture and screenshot hosts) |
| `src/stats/` | The Stats page's parts: the chart and its bars, the lists, map names, server state; in `summary/`, the report made from them: its dialog, periods, typed visits and printed sheet |
| `src/submissions/` | The parts of Suggestions and Reports, and how collecting goes, which Stats shows too |
| `src/auth/` | Session provider and hook, the route guard, the return path after login |
| `src/components/` | Layout with header and navigation; page titles |
| `src/pages/` | Login, Home, finish search with the type grid, type pages and finish pages for both directions, add, batch, edit, knife order, screenshots, suggestions, reports, stats, the stats' printed summary, Not found |
| `src/test/` | Fake API, render helper, test setup |
