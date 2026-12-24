# 041: Usage counts

**Status:** Audited
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** repo (website, deploy, api, admin)
**Branch:** 041-usage-counts

## Summary

The site counts what people open on it: item pages, combos, 3D views and the playground. Each count is a daily total for one thing, such as "this combo: 12 views on 24 December", and nothing says who. The inbox Worker adds the counts up, the local API collects them into PostgreSQL, and the dashboard gets a Stats page.

## Goals and non-goals

**Goals**

- The owner sees which combos, gloves and knives people look at and open in 3D, and whether they use the playground.
- Totals only. Nothing stored can tell one visitor from another, or tie two events together.
- No cookies, nothing stored on the visitor's device, no banner.
- Counting never slows a page, shows an error or stops a deploy.
- It stays within Cloudflare's free plan and can't use up what the forms need.

**Non-goals**

- Unique or returning visitors, sessions, paths through the site, time spent, device types, countries or referrers. Web Analytics keeps showing what it shows today.
- What was typed in the search.
- Reports and suggestions sent: the inbox has them.
- Exact numbers. Blockers, closed tabs and forged requests make them estimates.
- Any visible change to the site, apart from the Privacy Policy's text.

## Context

- `deploy/inbox/` (specs 038 and 039): a Worker on the site's `/api/*` with a D1 database in the EU. The owner deploys it with `combo_publish inbox`; a merge never does. Its logs are off.
- `deploy/src/combo_publish/inbox.py`: `require` stops a publish or a merge deploy when the inbox doesn't take what one of the forms sends (`FORMS`).
- `deploy/src/combo_publish/site.py`: `build_env` gives the build its settings. The site's own origin isn't one of them, though the settings and the manifest have it.
- `api/src/combo_api/submissions/`: the collector runs at the start and every 5 minutes, saves, and only then removes. `HttpInbox` treats a 404 as "unreachable".
- `website/src/pages/Combos.tsx`: a finish's page lists all its combos. On 24 December 2026 there were 2,874 published combos, up to 104 on one page.
- `website/src/viewer/ViewerWindow.tsx`: `OnViewerLoaded` is called when an attempt first draws its combo, "where counting 3D opens will go". Nothing uses it yet.
- `website/src/viewer/ViewerControls.tsx`: the page has its own map and agent menus and action buttons, so it knows those choices without asking the viewer.
- `website/src/components/Search.tsx`: the only search in the app bar. The playground's pickers have their own search field.
- `admin/`: no chart library. Nothing refetches on a timer, as that would keep an idle session alive.
- The screenshot worker draws combos in the 3D viewer and never opens the site. The prerender renders text without running the pages' effects.

**What the viewer tells the page.** It reports a drawn combo, map and agent. Every view is in first person, so there is no first-person choice to count. The page sends Inspect and the swings when its own buttons or F are used. The same actions done inside the view (F, or a click) are not reported: only Escape is passed on.

**Sharing.** The site has no Copy link button. Spec 018 left it out because the address bar holds the same link, so there are no copied links to count.

## What is counted

The owner approved this list on 24 December 2026.

| Event | Target | Counted when | Count it? |
| --- | --- | --- | --- |
| `item_view` | Kind, type and finish: `glove/sport/vice` | A finish's combos page is opened | Yes |
| `combo_view` | The combo's id | Its card was at least half in view for 1 second. Once each time the page is opened | Yes |
| `view_3d` | The combo's id | The 3D window drew the combo. Once per opening, not per retry | Yes |
| `map_pick` | The map's id | A map the visitor picked was drawn, in a combo's window or the playground | Yes |
| `agent_pick` | The agent's definition index | The same, for an agent | Yes |
| `playground_open` | none | The playground drew its first frame | Yes |
| `playground_pick` | As `item_view` | A finish chosen in the playground was drawn | Yes |
| `search` | none | A search was closed, or a result chosen, after something was typed | Yes |
| Searches with no result | none | The last text typed found nothing | No, but easy to add |
| 3D asked for but not drawn | The combo's id | The window was closed or failed first | No, but easy to add |
| Inspect and swings | The action | | No: the page sees only its own buttons, so the number would mislead |
| Shared `?3d=` links opened | | | No: a reload or Back looks the same |
| The text searched for | | | No: people can type anything, personal data included |

**A combo view** can't mean "it was on the page": then all of a page's combos would have the same count as the page. It means that someone probably looked at the card.

**Kinds.** An item is a glove or a knife. A combo is one of each, so it is counted by its id alone, whichever page it was seen on. The 3D views of a glove or a knife are those of all its combos.

## Requirements

**The site**

- R1. The events above are kept in the page's memory and sent together when the page is hidden (another tab, another app, closing or leaving), or once 50 are waiting.
- R2. Sending is one `navigator.sendBeacon` call. Its result is ignored. An event that can't be sent is dropped, never kept or tried again.
- R3. Nothing is written to or read from cookies or the browser's storage.
- R4. An event is its name and target. No time, page address, referrer, browser, screen, language or identifier goes with it.
- R5. Events are sent only when the page's origin is the one the site was built for. So nothing is sent from a `pages.dev` address, nor from a dev server or a local build unless the setting names that address.
- R6. Nothing is counted while the page is hidden, when `navigator.webdriver` is true, or when the browser sends Global Privacy Control.
- R7. If counting fails in any way, the page works as before and shows nothing.
- R8. Apart from the Privacy Policy and the built files' names, the prerendered pages, the sitemap, the JSON-LD, the design and the Content-Security-Policy stay as they are.

**The Worker**

- R9. It adds 1 to today's total of each event it accepts. The day is its own, in UTC. It stores totals and nothing else.
- R10. It accepts a request only from the site's origin, as JSON of at most 8 KiB, with 1 to 50 events, all of them known and well formed. Otherwise it stores none of them.
- R11. One request adds at most 1 to any total: repeated events count once.
- R12. It refuses a browser that names itself a bot, a crawler or headless. It reads that from the request and doesn't keep it.
- R13. It stops counting for the day at 70,000 rows written or 10,000 different totals, and marks the day as full. The forms keep working.
- R14. A day nobody collects is deleted after 90 days.
- R15. The forms' routes, tables, limits and answers don't change.

**Collecting**

- R16. The API collects counts when it starts, every hour while it runs, and on request. Submissions stay at every 5 minutes. A failure of one doesn't stop or mark the other.
- R17. Totals of unfinished days are saved too, so today shows up within an hour, or at once with Collect now. Saving a day again changes nothing.
- R18. A day is removed from the Worker only when it's saved and ended at least an hour ago.
- R19. The API ignores targets that aren't in its catalog, combos or agents. Map ids are checked by their form only.
- R20. PostgreSQL keeps the totals for good, also those of a combo that is later deleted.
- R21. With a Worker that doesn't count yet, the Stats page says so, and submissions are collected as before.

**The dashboard**

- R22. Stats is a page of its own, last in the navigation. It's not on Home.
- R23. The range is 7, 30 (the default) or 90 days, or all time. Everything on the page follows it.
- R24. Five boxes show the totals of item page views, combo views, 3D views, playground opens and searches. Choosing one shows it in the chart: per day, or per week once the range is over 120 days. Pointing at a bar shows its number.
- R25. Three lists show the top 10 combos, gloves and knives, by views or by 3D views. Each entry links to its page in the dashboard. It takes two lines, the finish and then the item (for a combo, its gloves and then its knife), each cut short with an ellipsis if it doesn't fit, with the full name on hover.
- R26. Three lists show the 5 most picked finishes in the playground, maps and agents.
- R27. The page says when counts were last collected, has Collect now, and says what is wrong if the last try failed. It marks unfinished and full days.

**Going live**

- R28. A publish and a merge deploy never stop because of the counts.
- R29. The Privacy Policy reads as in Privacy Policy, with a new version dated the day of the merge.

## Design

```text
Page ── sendBeacon /api/counts ──> inbox Worker ──> D1: one row per day, event and target
                                       ^  every hour: read, save; remove days that are over
Mac: dashboard ──> API ────────────────┘
                    └──> PostgreSQL ──> nightly backup
```

### Which Worker

| | A route in the inbox Worker | A Worker of its own |
| --- | --- | --- |
| New for the owner | Nothing: the same database, token, settings and `inbox` command | A database, a Worker, a settings file, a collecting token, two more values in `api/.env` and another deploy command |
| Free-plan limits | Shared with the forms | Also shared: Cloudflare counts requests and D1 rows per account |
| A mistake in the counting code | Could reach the forms, as they deploy together. The forms' tests run on every change | Can't reach the forms |
| Many counts at once | They use the forms' database, which runs one query at a time | The forms' database isn't touched |
| The collecting token | The API's present one, which can also read submissions | Could be limited to counts |

**Recommended: a route in the inbox Worker.** A second Worker wouldn't protect the forms from the limit that matters, the account's daily one. R13 does. The counting code gets its own files and tables, so it can move later.

### Decisions

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Storage | D1 counters | Analytics Engine: it stores each event with its time, samples, and keeps them for 3 months. KV: no safe way to add 1 |
| When to send | One request when the page is hidden | One per event: up to 20 times the requests. For a moment, one request holds several events of one visitor; the Worker adds them to separate totals and forgets the request |
| How often to collect (owner's choice) | Every hour, and on Collect now | Every 5 minutes, as submissions: 12 times the requests and reads for numbers that nobody needs that fresh |
| Collecting twice | The API saves a day's total so far, not what was added, and never lowers one | Reading and resetting the counters: a stop between the two loses or doubles counts |
| The hour before removing (R18) | A request that began before midnight can still finish | Removing at once: a late count would start the day again from 1 |
| Table shape | The key is the table itself (`WITHOUT ROWID`) | An ordinary table: measured locally, it writes 2 rows for a new total instead of 1 |
| Made-up targets | The Worker checks the form, the API the existence | The catalog in the Worker: every new combo would need a deploy |
| Only on the live site (R5) | A build setting, `VITE_SITE_ORIGIN`, given by the publish and merge deploys. Unset, nothing is sent | A switch per environment: a forgotten one would count test visits |
| The deploy check | `inbox --check` also says whether the Worker counts, but `require` doesn't ask | Stopping a deploy: a lost form is a broken promise to a visitor, a lost count isn't |
| The chart | A small SVG in the dashboard's own code, one measure at a time | A chart library: a dependency for one bar chart. Several measures in one chart: combo views would flatten the rest |
| Days | UTC, as D1's limits | The owner's time zone: the days would change length twice a year |

### Consent

The rule is Art. 5(3) of the ePrivacy Directive, in Poland Art. 399 of the Electronic Communications Law. Spec 023 has the sources.

- **Left out because it would need consent:** visitor or session ids, unique and returning visitors, anything stored on the device, and device, screen, language or referrer details.
- **What remains is a judgement call, not a certainty.** The page's script makes the browser send what was opened. On the strict reading of the EDPB's Guidelines 2/2023, that alone can need consent, and Polish law has no exception for statistics. Spec 023 records the same about Web Analytics, and the owner accepted it. These counts send less than Web Analytics does.
- **In our favour:** the events come from the visitor's use of the page, not from data on the device. They hold no identifier and become totals at once.
- **If a lawyer or the regulator reads it the strict way,** the counts have to go, or wait for consent.
- **GDPR.** The IP address reaches Cloudflare with every request, as for any page. Our code doesn't read it for counts. The legal basis is legitimate interest. Global Privacy Control works as an automatic objection (Art. 21(5)).

### Abuse

R10 to R13 bound what can be added. Nothing about a visitor is stored for it.

A program can still pretend to be the site and inflate a total, 1 per request. Stopping that needs a limit per visitor, and so the IP address:

| Option | What it uses | Verdict |
| --- | --- | --- |
| None | Nothing | **Recommended to start with.** A forged total is a nuisance, and a jump shows in the chart |
| A Cloudflare rate limiting rule on `/api/` | Cloudflare counts requests per IP address for 10 seconds. The free plan has one such rule. No code, and we store nothing | The one to turn on if numbers look forged. It also protects the forms and the daily requests |
| The inbox's visitor code (spec 038) | A code made from the address, in D1 for up to two days | No: it stores something per visitor, which these counts promise not to do |

A flood of requests can use up the account's 100,000 a day and stop the forms until midnight UTC. That is already so today.

### Free plan

Limits per account and day, checked on 24 December 2026: 100,000 Worker requests ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)), and 100,000 rows written and 5 million read in D1 ([D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)).

Rows written = one per event + one per request. An assumed visit opens 3 item pages, looks at 15 combos and does 2 other counted things, in 2 requests: **22 rows**. The first weeks will show the real figure.

| Visits a day | Rows written | Share of the limit | Requests |
| --- | --- | --- | --- |
| 100 | 2,200 | 2% | 200 |
| 300 | 6,600 | 7% | 600 |
| 1,000 | 22,000 | 22% | 2,000 |
| 3,000 | 66,000 | 66% | 6,000 |
| About 3,200 | 70,000 | Counting stops for the day (R13) | 6,400 |

Today the site has about 15 to 40 visits a day (Web Analytics, the week to 24 December 2026): 330 to 880 rows, under 1% of the limit. Ten times that is 150 to 400 visits: 3,300 to 8,800 rows, 3% to 9%.

- **Removing** a collected day writes one row per total: at most about 3,600 on a normal day (every finish and combo seen once), and never more than 20,000 a day (API / data model).
- **Worst case:** 70,000 counted and 20,000 removed leave 10,000 rows. The forms need under 2,000.
- **Collecting** counts makes 2 requests a round for the first 1,000 totals and 1 for each 1,000 more: about 50 a day today, and at most 264 with 10,000 totals in the day. It reads at most about 250,000 rows a day, 5% of the limit. Submissions keep their 288 requests a day.
- **Storage:** 10,000 totals take about 0.7 MB (measured locally), so 90 full days take about 66 MB of the database's 500 MB.
- **If traffic outgrows it,** combo views are the first to cut: count a card only after a longer look.

### When things are down

| What | What happens |
| --- | --- |
| The Worker is missing, older or failing, or the visitor is offline or blocks it | The events are dropped. The site works as today |
| The day is full | Counting stops until midnight UTC. The Stats page marks the day |
| The Mac is off | Days wait in D1 for up to 90 days |
| Collecting stops between saving and removing | The next round saves the same totals and removes the day |
| A database backup is restored | Days already removed from D1 since that backup are lost |

### The Stats page

Designs with sample numbers. The 30 days, with a bar pointed at:

![Stats, 30 days](../design/usage-counts/stats-30-days.webp)

- [All time, by 3D views](../design/usage-counts/stats-all-time-3d.webp)
- [On a phone, 7 days](../design/usage-counts/stats-phone.webp)
- [Nothing counted yet](../design/usage-counts/stats-empty.webp)

### Privacy Policy

A new version in `updated.json`, dated the day of the merge.

**"Visitor statistics", after its present text:**

> We also count for ourselves how often things on the site are used: views of each item page and combo, combos opened in 3D, maps and agents picked, use of the playground, and searches made (not what was typed). Your browser sends these to our site in small batches, usually when you leave or hide the page. We add no cookie, ID or details of your device, and store nothing in your browser for it. Cloudflare receives your IP address with a batch, as with any request, but we don't use or store it. Each batch is only added to daily totals, such as "this combo: 12 views on 24 December", and isn't kept. We can't tell who did what or whether two views came from the same person. We leave out programs that say they are bots.
>
> - **Why:** to learn which combos and features people like, and improve the site.
> - **Legal basis:** our legitimate interest in understanding how the site is used (Article 6(1)(f) GDPR). If your browser sends the Global Privacy Control signal, we don't count anything from it.
> - **How long:** Cloudflare stores the daily totals in the European Union until our own computer collects them, for at most 90 days, and can restore them for 7 days after that. We keep the totals, which say nothing about any person, for as long as we run the site.

**"Who receives data", Cloudflare's item:** "receives bug reports and suggested combos and stores them in the European Union until we collect them" becomes

> receives bug reports, suggested combos and our usage counts and stores them in the European Union until we collect them

The Terms don't change.

### Going live

Every step is the owner's. No step needs the Cloudflare dashboard: the database, its token and the route are there already.

1. **Worker**, before the merge, from the branch's checkout. Copy `deploy/inbox.toml` from the main checkout and run `npm ci` in `deploy/`. Then `inbox --dry-run`, and `inbox`: it adds the tables and deploys the Worker. Its last line says that the inbox takes counts.
2. **Date.** Set the Privacy Policy's new version to the day of the merge.
3. **Merge.** The merge deploy puts the site live, and it starts counting. No publish is needed.
4. **The Mac.** Pull `main` in the main checkout and rebuild the stack: `docker compose up -d --wait --build`. Until then the counts wait in D1.
5. **Check.** Open a combo's page and a 3D view on the site, go to another tab, then Stats › Collect now.
6. **A day later,** in the Cloudflare dashboard: Storage & databases › D1 SQL database › the inbox's database › Metrics. Compare the rows written with the table above.

A publish from the Mac before step 4 would build a site that doesn't count, until the next merge or publish. Nothing else breaks.

**Only if numbers look forged:** the domain › Security › Security rules › a rate limiting rule for paths starting with `/api/`, per IP address.

**To stop counting:** revert the merge's website part. The totals already collected stay.

## API / data model

### The Worker

**`POST /api/counts`**, from the site:

```json
{ "events": [["item_view", "glove/sport/vice"], ["combo_view", "0a1b2c3d4e5f"], ["playground_open"]] }
```

| Target | Form |
| --- | --- |
| A finish | `glove` or `knife`, then two slugs of `[a-z0-9-]`, at most 64 characters each |
| A combo | 12 characters of `[0-9a-z]` |
| A map | 1 to 32 characters of `[a-z0-9_]` |
| An agent | A whole number from 1 to 999,999 |
| `playground_open`, `search` | None |

| Answer | When |
| --- | --- |
| 204 | Counted |
| 403 `origin_not_allowed`, 403 `automated` | Another origin; a bot |
| 413 `too_large`, 415 `unsupported_media_type`, 400 `invalid_json`, 422 `invalid` | R10 |
| 429 `daily_limit` | The day is full |
| 503 `unavailable` | D1 failed, or the Worker has no token yet |

The rest needs the collecting token, and refuses any request with an `Origin`:

- **`GET /api/counts`**: the days there are, `{"days": [{"day": "2026-12-24", "over": false, "full": false}]}`. `over` is true an hour after the day ended.
- **`GET /api/counts/<day>?after=<event>,<target>`**: 1,000 totals in the key's order, `{"counts": [["combo_view", "0a1b2c3d4e5f", 12]], "more": false}`.
- **`POST /api/counts/remove`** with `{"day": "2026-12-23"}`. 409 `not_over` for a day that isn't over. 429 `daily_limit` when the removal would pass 20,000 rows in a day; the API then asks again later without reading the day again. A day that isn't there is fine.

```sql
CREATE TABLE counts (
  day TEXT NOT NULL,           -- UTC, 2026-12-24
  event TEXT NOT NULL,
  target TEXT NOT NULL,        -- empty for an event without one
  n INTEGER NOT NULL,
  PRIMARY KEY (day, event, target)
) WITHOUT ROWID;
CREATE TABLE count_days (
  day TEXT PRIMARY KEY,
  written INTEGER NOT NULL,    -- rows written by counting
  totals INTEGER NOT NULL,     -- different totals
  removed INTEGER NOT NULL,    -- rows removed on this day
  is_full INTEGER NOT NULL
) WITHOUT ROWID;
```

A request's totals and its day's row change in one transaction. The limits are read just before it, so requests at the same moment can pass them by a little. The daily run deletes days older than 90 days, within the same 20,000.

### The API

No new settings: `INBOX_URL` and `INBOX_TOKEN` are used. Migration `0011`:

| Table | Columns |
| --- | --- |
| `usage_counts` | `day` date, `event`, `target`, `n` bigint; the first three are the key |
| `usage_days` | `day` date (key), `is_full`, `is_final` (saved after it was over), `collected_at` |
| `usage_collection` | One row: `last_tried_at`, `last_collected_at`, `last_error` |

All kept for good. `target` isn't a foreign key, so deleting a combo keeps its totals.

| Route (needs an admin) | Does |
| --- | --- |
| `GET /admin/stats?range=7\|30\|90\|all` | The totals, each day's five numbers, the lists, and the state of collecting |
| `POST /admin/stats/collect` | Collects counts now; 409 `collecting_off` without an inbox |

`last_error` has the inbox's codes and one more, `not_counting`: the Worker is older than this spec. The public schemas don't change, so merge deploys need no publish.

## Security

- S1. Every bound on an event is checked by the Worker, and the totals again by the API before saving.
- S2. The collecting routes need the token, compared as today. The admin routes need an authenticated admin.
- S3. The Worker stores no IP address, no code made from one, no `User-Agent` and no time finer than a day for counts. It logs nothing.
- S4. Targets are shown as text, and only after they match a known item. A map's id is shown only if it has the right form.
- S5. All SQL takes its values as parameters.
- S6. Tests use local D1 and placeholder tokens. No workflow gets a new secret.

## Acceptance criteria

1. Opening a finish's page counts one `item_view`. Opening and closing its 3D window adds none.
2. A card half in view for 1 second counts one `combo_view`, however often it's scrolled past. A shorter look, or a hidden page, counts none.
3. `view_3d` is counted when the combo is first drawn in an opening. Failing, cancelling and retrying add none.
4. A map or agent the visitor picked is counted once drawn. The one a window opens with, and a refused one, aren't.
5. The playground counts one `playground_open` per opening, and one `playground_pick` per chosen finish that was drawn.
6. A search with text counts one `search` when it's closed or a result is chosen. An empty one counts none, and the text is in no request.
7. Events go in one `sendBeacon` when the page is hidden, or at 50. With `sendBeacon` missing, returning false or throwing, nothing is shown, logged or tried again.
8. Nothing is sent when the origin differs from `VITE_SITE_ORIGIN` or it's unset, when `navigator.webdriver` is true, or with Global Privacy Control.
9. The site's counting code uses no cookie and no browser storage, and a request body holds only `events`.
10. The Worker adds 1 per distinct event, also when requests arrive together, on its own UTC day.
11. Each refusal under API / data model stores nothing.
12. At 70,000 rows written or 10,000 totals the day is marked full and refuses more, while a report and a combo are still stored.
13. The Worker's D1 holds only the columns above after counting, and its output has no target or address.
14. The collecting routes refuse a missing or wrong token and any `Origin`. A day that isn't over isn't removed, nor more than 20,000 rows a day.
15. The daily run deletes days older than 90 days and keeps the rest.
16. The inbox's existing tests pass unchanged.
17. Collecting twice, or stopping between saving and removing, leaves the same totals. A total never goes down.
18. Counts and submissions fail apart: with either one failing, the other is collected and shows no error.
19. Unknown items, combos and agents aren't saved. A total stays when its combo is deleted.
20. A Worker without the counts route gives `not_counting`, and submissions are still collected.
21. `GET /admin/stats` gives the right totals, days and lists for each range, and 401 without an admin.
22. The Stats page matches the designs at 1440 and 390 px. The range, the boxes, the order of the lists and Collect now work. Unfinished and full days are marked.
23. A publish and a merge deploy go on with an inbox that doesn't count. `inbox --check` says whether it does.
24. `build_env` gives the build the site's origin. `_headers` is unchanged.
25. The prerendered pages, sitemap and JSON-LD of a build are the same as `main`'s, apart from built files' names and the Privacy Policy's page.
26. The Privacy Policy has the approved text and a new version, and still says there are no cookies.
27. The whole path: events posted to the real Worker in local mode are in PostgreSQL after collecting.
28. By hand, on a separate local stack: item pages, a 3D window and the playground opened in a browser show the right numbers on the Stats page.
29. After going live: a visit shows up in Stats, a `pages.dev` address sends nothing, and a day's rows written are near the estimate.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 9 | Vitest in `website/` |
| 10 to 16 | Node's test runner in `deploy/inbox/test/`, on wrangler's local harness |
| 17 to 21 | pytest in `api/tests/usage/` |
| 22 | Vitest in `admin/`, and screenshots |
| 23, 24 | pytest in `deploy/tests/` |
| 25 | A script comparing two builds' folders, on the same data |
| 26 | `legal.test.ts`, against the text above |
| 27 | pytest, in the `inbox` workflow |
| 28 | By hand, with wrangler's local mode and local D1 |
| 29 | By the owner, after the release |

```bash
cd api && uv sync --locked && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run python -m combo_api.openapi --check && uv run python -m combo_api.catalog export-website --check && uv run python -m combo_api.patterns export-website --check && uv run pytest
cd deploy && npm ci && npm run test:inbox && uv sync --locked && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run pytest
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
cd admin && npm ci && npm run api:types:check && npm run lint && npm test && npm run build && npm run check:bundle
gitleaks git --no-banner --redact
```

## Open questions

None. The owner's answers on 24 December 2026:

1. The list is as marked.
2. The counts rest on the same judgement call as Web Analytics, and that is accepted (Consent).
3. They go to a route in the inbox Worker.
4. Browsers that send Global Privacy Control are left out.
5. There is no limit per visitor to start with (Abuse).
6. The rule for a combo view stays as it is at today's traffic (Free plan).

## Implementation notes

No deviations from the requirements or the design.

- 2026-12-24: on approving the Stats page's design, the owner added that a name cut short shows in full on hover. R25 says so now.

| Criterion | Covered by |
| --- | --- |
| 1 | `website/src/usage/pages.test.tsx`, "an item page" |
| 2 | `pages.test.tsx`, "a combo card" |
| 3 | `pages.test.tsx`, "a 3D window": "counts a view when the combo is first drawn…", "counts nothing for a failure…" |
| 4 | `pages.test.tsx`, "a 3D window": "counts a picked map and agent once drawn…", "doesn’t count a refused pick…" |
| 5 | `pages.test.tsx`, "the playground" |
| 6 | `pages.test.tsx`, "the search" |
| 7 | `website/src/usage/count.test.ts`, "sending" |
| 8 | `count.test.ts`, "nothing is counted"; `pages.test.tsx`, "counts nothing on a site that wasn’t built to" |
| 9 | `count.test.ts`, "keeps nothing in the browser" and "sends once…" (the body) |
| 10 | `deploy/inbox/test/counts.test.mjs`: "every kind of event adds 1…", "one request adds at most 1…", "requests that arrive together are all counted" |
| 11 | `counts.test.mjs`: "anything else is refused, and stores nothing", "programs that say so are not counted…" |
| 12 | `counts.test.mjs`: "a day is full at 70,000 rows written, and the forms go on", "a day is full at 10,000 totals…" |
| 13 | `counts.test.mjs`, "only totals are stored, and nothing is logged" |
| 14 | `counts.test.mjs`: "collecting needs the token…", "only a day that is over is removed", "at most 20,000 rows are removed a day" |
| 15 | `counts.test.mjs`, "the daily run deletes days nobody collected in 90 days" |
| 16 | `deploy/inbox/test/`: `receive`, `combo`, `collect` and `logs`, unchanged |
| 17 | `api/tests/usage/test_collector.py::test_collecting_again_saves_the_total_so_far`, `::test_stopping_anywhere_loses_and_repeats_nothing` |
| 18 | `test_collector.py::test_counts_and_submissions_fail_apart` |
| 19 | `test_collector.py::test_unknown_things_are_not_saved`, `test_known.py`, `test_routes.py::test_a_total_outlives_its_combo` |
| 20 | `test_collector.py::test_a_worker_that_does_not_count_yet_is_named` |
| 21 | `api/tests/usage/test_routes.py` |
| 22 | `admin/src/pages/StatsPage.test.tsx`, `admin/src/stats/bars.test.ts`; screenshots at 1440 and 390 px beside the designs |
| 23 | `deploy/tests/test_inbox.py::test_the_check_says_whether_it_counts`; `test_a_publish_and_a_merge_deploy_go_on_without_the_counts` |
| 24 | `deploy/tests/test_publish.py` and `test_deploy_build.py` (the build's settings, the golden `_headers`) |
| 25 | A script, on 2026-12-24: `main` and the branch built on the same data. Of 1,382 files each, 705 of them pages, only `privacy.html` and built files' names differ |
| 26 | `website/src/legal/legal.test.ts`, "are the approved wording of specs 023, 036, 038, 039 and 041" |
| 27 | `api/tests/submissions/test_whole_path.py::test_counts_travel_from_the_worker_to_postgresql` |
| 28 | By hand on 2026-12-24, in Chrome with a local Worker, database, API, site and dashboard: two item pages, a 3D window, an agent, the playground with a finish, and a search. After Collect now every number on Stats rose by what was done |
| 29 | By the owner, after the release |

- The viewer has only the Vertigo map so far, so picking another map couldn't be tried by hand for criterion 28. The tests cover it.
- The counts have only a map's id. Stats makes the name from it (`de_vertigo` is Vertigo), with Dust II as the one exception.
- The date in `updated.json`, 2026-12-24, stands in for the day of the merge (Going live, step 2).

## Audit

**Date:** 2026-12-24 · **Branch:** 041-usage-counts · **Commit:** a0f54ee
**Verdict:** Pass with follow-ups

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | One `item_view` per page opened, none for the 3D window | Pass | `pages.test.tsx`, "an item page", `npm test` |
| 2 | A combo view after a second half in view, once | Pass | `pages.test.tsx`, "a combo card" (999 ms and 49% count nothing) |
| 3 | A 3D view at the first draw of an opening | Pass | `pages.test.tsx`, "a 3D window" |
| 4 | Picked maps and agents, once drawn | Pass | `pages.test.tsx`, "counts a picked map and agent…", "doesn’t count a refused pick…" |
| 5 | Playground opens and picks | Pass | `pages.test.tsx`, "the playground" |
| 6 | Searches, without their text | Pass | `pages.test.tsx`, "the search" |
| 7 | One beacon when hidden or at 50, silent when it fails | Pass | `count.test.ts`, "sending" |
| 8 | Nothing sent elsewhere, automated or with Global Privacy Control | Pass | `count.test.ts`, "nothing is counted" |
| 9 | No cookie or storage, only `events` in a body | Pass | `count.test.ts`, "keeps nothing in the browser", "sends once…" |
| 10 | The Worker adds 1 per distinct event, also together | Pass | `counts.test.mjs`, `npm run test:inbox` |
| 11 | Each refusal stores nothing | Pass | `counts.test.mjs`, "anything else is refused…", and the 429 in "a day is full…"; the 503 by a script for this audit |
| 12 | A full day refuses counts and takes the forms | Pass | `counts.test.mjs`, both "a day is full…" tests |
| 13 | Only totals stored, nothing logged | Pass | `counts.test.mjs`, "only totals are stored, and nothing is logged" |
| 14 | Collecting needs the token; removal has its limits | Pass | `counts.test.mjs`, "collecting needs the token…", "only a day that is over…", "at most 20,000 rows…" |
| 15 | Days nobody collected go after 90 days | Pass | `counts.test.mjs`, "the daily run…" |
| 16 | The inbox's own tests unchanged | Pass | Only `counts.test.mjs` is new; one line of `support.mjs` accepts an empty answer |
| 17 | Collecting twice or stopping changes no total | Pass | `test_collector.py::test_stopping_anywhere_loses_and_repeats_nothing` (4 places), `::test_collecting_again_saves_the_total_so_far` |
| 18 | Counts and submissions fail apart | Pass | `test_collector.py::test_counts_and_submissions_fail_apart`; also seen on the local stack |
| 19 | Unknown targets not saved; totals outlive a combo | Pass | `test_collector.py::test_unknown_things_are_not_saved`, `test_routes.py::test_a_total_outlives_its_combo` |
| 20 | An older Worker gives `not_counting` | Pass | `test_collector.py::test_a_worker_that_does_not_count_yet_is_named` |
| 21 | The stats of each range, for an admin only | Pass | `test_routes.py::test_each_range`, `::test_the_days`, `::test_the_lists`, `::test_only_an_admin` |
| 22 | The Stats page as designed | Pass | `StatsPage.test.tsx`, `bars.test.ts`; screenshots at 1440 and 390 px beside the designs, no sideways scroll, every cut name with its full text |
| 23 | Deploys go on without counts; `--check` says so | Pass | `test_inbox.py::test_a_publish_and_a_merge_deploy_go_on_without_the_counts`, `::test_the_check_says_whether_it_counts` |
| 24 | The site's origin in the build, `_headers` unchanged | Pass | `test_publish.py`, `test_deploy_build.py`; no change in `deploy/tests/golden/` |
| 25 | Prerendered pages, sitemap and JSON-LD as `main`'s | Pass | The script of Implementation notes; the website's code hasn't changed since |
| 26 | The approved Privacy Policy text | Pass | `legal.test.ts`; each paragraph also compared with this spec by a script |
| 27 | The whole path with the real Worker | Pass | `test_whole_path.py::test_counts_travel_from_the_worker_to_postgresql` |
| 28 | By hand on a local stack | Pass | 2026-12-24: numbers on Stats before and after a visit, and the local D1. No map could be picked |
| 29 | After going live | Open | The owner's, after the release |

| Check | Command | Result |
| --- | --- | --- |
| API | The Test plan's commands: format, lint, types, exports, 760 tests | Pass |
| Deploy and Worker | The Test plan's commands: 319 tests, 92 Worker tests, lint, types | Pass |
| Website | The Test plan's commands: 728 tests, types, lint, build | Pass |
| Dashboard | The Test plan's commands: 502 tests, types, lint, build, bundle check | Pass |
| Secret scan | `gitleaks git` on the branch, `gitleaks dir` on a clean export | Pass |
| Public exposure | Manual review of the diff and the commits | Pass |
| Design conformance | Manual review | Pass |

**Findings**

- (follow-up) Before the merge, set the Privacy Policy's date in `website/src/legal/updated.json` to that day (Going live, step 2).
- (follow-up) Criterion 29, after the release.
- (follow-up) The counts route's 503 (no token yet, or the database fails) has no test of its own. The forms' tests cover the shared code, and a script showed that the route answers 503, and stores nothing without a token.
- (follow-up) Once the viewer has a second map, pick it on the site and check "Maps picked" on Stats.
