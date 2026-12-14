# 038: Report a Bug, and the Submit a Combo form

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** repo (website, deploy, api, admin)
**Branch:** 038-report-a-bug

## Summary

The Report a Bug row at the end of the home page gets its form: a window with a description and an optional contact. The site has no server and the back office is never on the internet, so a report first lands in a small Cloudflare Worker with a D1 database. The local API collects it from there, and the dashboard gets a Reports page to read it on.

The Submit a Combo row gets its form too, with nothing behind it yet (added by the owner on 14 December 2026): its design is then in the code, beside the form it must match. Visitors don't see it until a later spec connects it.

## Goals and non-goals

**Goals**

- A visitor can report a bug without an account or an email, and knows whether it arrived.
- The owner reads, closes and deletes reports in the dashboard, and sees that there are new ones.
- No report is lost or saved twice, whatever stops halfway.
- Nothing on the internet can reach the back office: it only makes requests, as it does today.
- It stays within Cloudflare's free plan.
- The window, the Worker, the collector and the list can each take a second kind of submission.

**Non-goals**

- Anything behind the Submit a Combo form: sending, storing, collecting or reviewing a combo, and what the legal texts say about it. On the live site its row stays as it is (spec 036).
- Email or other notifications outside the dashboard.
- Attachments, and answering a report from the dashboard.
- A CAPTCHA (Design).
- Any change to combos, publishing data or the public API schemas.

## Context

- `website/src/components/TalkSection.tsx`: the two rows are plain text, with nothing behind them. `TalkSection.test.tsx` expects that of both.
- `website/src/viewer/ViewerWindow.tsx`: the site's only dialog, a native `<dialog>` opened with `showModal()`. It fills a phone's screen, stops the page behind from scrolling, and hides that page on phones, where iOS Safari's toolbar would show it (`index.css`, `viewer-open`).
- `website/src/components/Search.tsx`: how the site keeps contents above a phone's keyboard, with `visualViewport`.
- `website/src/focusLook.test.ts`, `inputZoom.test.ts`: no focus rings, and 16 px text in fields on phones.
- `website/vite.config.ts`, `src/api/devData.ts`: the dev server answers `/data/` from the local API. The client makes requests only to its own origin.
- `deploy/src/combo_publish/headers.py`: the CSP has `connect-src 'self'` and Web Analytics, and `form-action 'none'`. `legal.test.ts` fails when the CSP allows a host that the Privacy Policy doesn't name.
- `deploy/`: the pinned wrangler (4.156.2), run with a token from the Keychain and an empty home folder (`wrangler.py`). `settings.py` refuses a settings file with a setting it doesn't know. `publish` and the merge deploys (spec 026) upload static files only, and every merge to `main` goes live by itself.
- `api/src/combo_api/main.py`: nothing runs in the background today. `catalog/images.py` downloads with `urllib`, with no redirects. `db.py`: the engine logs a failed statement with its values.
- `admin/src/combos/queries.ts`: nothing refetches on its own, as every request keeps an idle session alive.
- `deploy/src/combo_publish/backup.py`: a nightly dump of the whole database. The newest 30 are kept, and the first of each of the last 12 months.
- `website/src/legal/privacy.ts`: says the site has no forms.

Checked in Cloudflare's documentation on 12 December 2026: the Workers free plan allows 100,000 requests a day, and D1's 100,000 rows written a day and 5 GB ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/)). D1's Time Travel is always on and keeps 7 days on the free plan ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)). A database is tied to a region only when it's created ([data location](https://developers.cloudflare.com/d1/configuration/data-location/)). A domain can't be added to a Pages project while a Worker has a route on it ([known issues](https://developers.cloudflare.com/pages/platform/known-issues/)). The documentation doesn't say that a route runs in front of a Pages domain, so the runbook checks it before the merge.

## Requirements

**The form**

- R1. Report a Bug is a button. The whole row opens the form, and the row keeps its look; keyboard focus shows its hover look.
- R2. The form is a window over the page: centred, 600 px wide from 768 px, and filling the screen below. It has What went wrong? and Contact (optional), and Send report. From 768 px it also has Cancel.
- R3. Only the description is required. Without it, the field is marked, gets the focus and a line under it ("Tell us what went wrong."), and nothing is sent.
- R4. While it sends, the button says "Sending…" and a second press does nothing.
- R5. "Thanks, your report is in" shows only after the Worker has confirmed that the report is stored.
- R6. Anything else shows why at the top of the form, and everything typed stays:

  | What happened | What it says |
  | --- | --- |
  | Offline, no answer in 15 seconds, an error, or any answer that isn't the Worker's | "Your report wasn't sent. Check your connection and try again. Nothing you typed is lost." The button says "Try again" |
  | The visitor's hourly limit | "You've sent several reports in the last hour. Try again later, or email contact@combo.skin." |
  | The daily limit, a full inbox, or the hidden field filled in | "We can't take your report here right now. Please email it to contact@combo.skin." |

- R7. Sending the same report again after a failure stores it once, even if the first try did arrive.
- R8. Close, Cancel, Escape and a click outside the window close it. What was typed is kept in memory for the visit and is there when the form opens again, until it's sent. Leaving or reloading the page with unsent text asks first.
- R9. The form works by keyboard alone. Focus starts in What went wrong?, or on the window's title on touch screens, so the keyboard doesn't open by itself. Focus stays in the window and goes back to the row on closing. Errors and the result are announced to screen readers.
- R10. On a phone with the keyboard open, every field and the Send button can be scrolled into view, and the page behind doesn't move. Nothing in the window is animated, so reduced motion changes nothing.
- R11. The form is in the page's main code, so it opens offline too.

**Receiving**

- R12. The Worker stores a report only if it comes from the site, has the right shape and is within the limits (API / data model). Control characters are removed and text is trimmed before it's measured.
- R13. Limits: 5 reports an hour from one visitor, 100 in 24 hours from everyone, and 1,000 waiting to be collected. They hold when reports arrive at the same moment. A refused report doesn't count.
- R14. A visitor is counted by a code made from the IP address (Design). The code is kept apart from reports and deleted within two days. The address itself is never stored.
- R15. A report that nobody collects is deleted after 90 days.

**Collecting**

- R16. The API collects when it starts and every 5 minutes while it runs. It saves a batch, and only then asks the Worker to remove it.
- R17. Stopping at any point loses nothing and saves nothing twice. A report that was deleted in the dashboard never comes back.
- R18. One report that the API can't read doesn't hold up the others. It stays at the Worker and is counted in the dashboard.
- R19. Without its two settings the API collects nothing, and everything else works as today. With only one of them it doesn't start, and names the missing one.
- R20. A report is deleted 90 days after it was marked done, and 12 months after it was sent in any case.

**The dashboard**

- R21. A Reports page lists reports, newest first, filtered by New, Done and All, starting on New. Each shows when it was sent, the description with its line breaks, the contact, the browser, and the screen and window size. All of it is plain text: nothing in it is a link.
- R22. A report can be marked done, marked new again, and deleted after a confirmation.
- R23. The navigation shows the number of new reports beside Reports, and Home has a box with it. Both update when a page opens and after each action, not on a timer, which would keep the session alive.
- R24. The page says when reports were last collected and has Collect now. If the last try failed, the page and Home say so and why: the inbox didn't answer, it refused the token, it answered something unexpected, or saving failed. With collecting off, the page says so.

**Going live**

- R25. A publish and a merge deploy stop before deploying if the Worker doesn't answer at the site's address, so the form can't go live without it.
- R26. `deploy/README.md` has the runbooks: setting up, replacing the token, updating the Worker, deleting a report on request, and turning the form off.
- R27. The Terms and the Privacy Policy read as in Legal texts, with a new version of each.

**The Submit a Combo form, not connected**

- R28. On the dev server the Submit a Combo row opens its form, as Report a Bug does. In a build the row is text with nothing behind it, as today, and the form isn't in the bundle.
- R29. The form is the same window, with the same fields, buttons, messages and behaviour (R2, R4, R8, R9, R10). It has two tiles, Choose gloves and Choose a knife, then Description (optional), Contact (optional) and Send combo. It asks for no name.
- R30. A tile opens the playground's picker in the window, in place of the form. Choosing, its close button, Escape and a click outside the window go back to the form, with the focus on the tile. A chosen tile shows the finish's picture, type and name, and opens the picker again on it. The picker's row of types has no scroll bar, here and in the playground, and here it scrolls from one edge of the window to the other.
- R31. Both tiles are required. Without one, the tile is marked, gets the focus, and a line under the tiles says what to choose.
- R32. If the pair is already on the site, a notice under the tiles says so, with a link to that combo in a new tab. The description then asks "Why submit it anyway?" and is required ("Tell us why, as we already have this one."). The form gives no examples of reasons. What was typed stays when the question changes. While the site's combos load, or if they can't, there is no notice.
- R33. Send combo sends nothing. It shows "Thanks, your combo is in", so that screen can be seen.

## Design

```text
Visitor ── POST /api/submissions/bug ──> Worker ──> D1 (waiting reports)
                                           ^  every 5 min: read, save, then remove
Mac                                        │
  dashboard ──> API ──────────────────────┘
                 └──> PostgreSQL ──> nightly backup
```

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| The form's look (owner's choice) | A window like the 3D one | A side panel in the banner's green, and a form laid out like an email |
| What the form asks (owner's choice) | A description and an optional contact | A name too: it makes the form longer, and a contact is enough to answer |
| Where reports land | A separate Worker on the route `combo.skin/api/*`. The browser sees its own site: no CSP change, no CORS | A Pages Function: it would ship with every publish and merge deploy, whose tokens and tooling would then carry server code, and a rollback could remove it. A subdomain: a new host in the CSP and the Privacy Policy, CORS and a preflight. It's the fallback if the route doesn't work in front of Pages |
| Storage | D1, tied to the EU | KV: no atomic limits. Queues: no list to look at, and a shorter life. Email: it isn't part of this |
| One visitor | HMAC-SHA-256 of the UTC date and the address (the /64 for IPv6), with a key derived from the Worker's secret. Counted in D1, in the same transaction that stores the report. The code changes each day, so a visitor's count starts again at midnight UTC | Cloudflare's rate limiting binding: only 10 or 60 seconds, and not exact. A plain hash: an IPv4 address can be found from it by trying them all |
| Spam | The limits, size limits and a hidden field | Turnstile: an outside script, two CSP entries and more privacy text, for spam that hasn't come. It can be added to the same window later |
| A filled hidden field | Refused, with the email address | Pretending it was sent: a visitor whose browser filled the field in would think we have the report |
| Never twice | The form makes a random id for each text it sends. The Worker and PostgreSQL each store an id once. A changed text gets a new id | Comparing texts: two people may report the same thing |
| Deleted stays deleted | PostgreSQL keeps the id alone for 100 days after a deletion, longer than the Worker keeps a report | Nothing: a deletion between saving and removing would bring the report back |
| Who collects | A task inside the API, with a database lock so only one runs | A LaunchAgent: it would need the token and database access of its own. Collecting when the page opens: the count would always be old |
| The token's scope | One random token. It can list and remove reports, and nothing else on the Worker accepts it | A Cloudflare API token on the Mac: it could do far more |
| Where the token lives | On the Worker, a secret that can't be read back. On the Mac, `api/.env`, with the API's other secrets | The Keychain: the API runs in a container and can't read it |
| Updating the Worker | A new `inbox` command of `combo_publish`, run by the owner, with its own Cloudflare token from the Keychain | Deploying it on merge: CI would need a stronger token. wrangler's login: the repository never uses it |
| Its settings | A file of its own, `deploy/inbox.toml` (gitignored) | `publish.toml`: the checkout that runs the nightly backup refuses settings it doesn't know, so adding one before the merge would stop the backups |
| Browser and screen | Sent; the Privacy Policy says so. The browser's own description (its `User-Agent`), and the size of the screen and the window | Asking for them in the form: it should stay two fields |
| Submit a Combo's form before its backend (owner's choice) | Built here, opened only on the dev server (`import.meta.env.DEV`, which a build removes with the code behind it) | Leaving it to a later spec: whoever builds it wouldn't see the design. Opening it on the live site: visitors would send combos that nobody gets |
| Whether a pair is on the site | The data file of the gloves' finish, which the pages already load and cache | A request of its own: there is nothing to answer it |
| Backups | Reports are in the nightly dump (owner's choice) | Leaving them out: deleting would be complete at once, but a broken disk would lose them |

### Names

The window is for reports, and everything behind it for submissions of a kind, today only `bug`. A second kind adds a validator in the Worker, a value to the `kind` check in PostgreSQL, and its own page. Only the form of a second kind is built now, not connected.

| Part | Where |
| --- | --- |
| Window, field and sending state, without anything about bugs | `website/src/forms/` |
| The form | `website/src/components/ReportBug.tsx` |
| The combo form, not connected | `website/src/components/SubmitCombo.tsx`, `comboSubmission.ts` |
| Worker, its tables and tests | `deploy/inbox/` |
| Deploying it, and the check of R25 | `deploy/src/combo_publish/inbox.py` |
| Collector, retention, admin routes | `api/src/combo_api/submissions/`, migration `0009` |
| Dashboard page | `admin/src/pages/ReportsPage.tsx`, `admin/src/reports/` |

### When things are down

| What | What happens |
| --- | --- |
| The visitor is offline, or the Worker or D1 fails | R6. Nothing typed is lost |
| The free plan's daily requests run out | The same. Only `/api/` is affected; the site's pages don't go through the Worker |
| The Mac is off for a week | Reports wait, up to 1,000 of them or 90 days. At the daily limit that's 10 days; after that the form gives the email address |
| Collecting stops after saving, before removing | The next round finds the ids stored, saves nothing and removes them |
| The token is wrong | The dashboard says the inbox refused it. Reports wait |
| The form is opened on a `pages.dev` address | Sending fails with R6's first message: the Worker answers only at the site's address |

### Keeping and deleting

| Place | How long |
| --- | --- |
| D1 | Until collected, at most 90 days, and 7 more days in its history, which can't be turned off |
| PostgreSQL | 90 days after it's marked done, at most 12 months after it was sent. The API deletes, so it happens when the Mac is next on |
| Backups | A deleted report is in the dumps made while it existed. The last of them goes 12 months after it was made, as the first dump of each month is kept that long |

So a copy can exist for up to about two years after a report was sent. To delete one on request, the owner deletes it in the dashboard, which is immediate, and tells the person when the last backup goes. Restoring a backup brings back reports deleted since it was made: retention removes the old ones again by itself, and the runbook says to repeat the deletions asked for since then.

### Development and CI

- The Worker runs on the Mac with the pinned wrangler, in local mode with a local D1, on `localhost:8787`. Its token comes from `deploy/inbox/.dev.vars`, copied from an example file.
- The website's dev server passes `/api/` on to it (`DEV_INBOX_URL`, that address by default). Nothing about it is built into the site.
- The API in Compose reaches it at `host.docker.internal`.
- The Worker's tests use Node's test runner and wrangler's own test harness, which run routes, D1 and the daily run locally. Nothing new is installed.
- A new workflow, `inbox`, runs the Worker's tests, and one test of the whole path: the Worker in local mode, PostgreSQL, and the API collecting from it. No workflow gets a new secret.

### Going live

Every step is the owner's. Steps 1 to 6 come before the merge, from the branch's checkout.

1. **Database.** Create a D1 database with the jurisdiction European Union. Stop if it asks for a paid plan.
2. **Cloudflare token.** A custom token: Account › Workers Scripts › Edit, Account › D1 › Edit, and Zone › Workers Routes › Edit, on the one account and the one zone. Add it to the Keychain as `combo-skin-inbox`.
3. **Settings.** Copy `deploy/inbox.example.toml` to `deploy/inbox.toml` and fill it in. Run `npm ci` in `deploy/`.
4. **Deploy.** `inbox --dry-run`, then `inbox`: it creates the tables, deploys the Worker and adds its route. Until step 5 the Worker refuses everything.
5. **Collecting token.** Make a random one and paste it into the Worker's settings as the secret `COLLECT_TOKEN`.
6. **Check.** `inbox --check`: the Worker answers at the site's address, refuses a request without the token and a report with a wrong shape, and the home page still loads. If Pages answers instead, stop: the route doesn't work in front of Pages, and the design goes to its fallback.
7. **Merge.** The merge deploy checks the Worker again and puts the form live.
8. **The Mac.** Put the address and the same token in `api/.env`, then rebuild the stack.
9. **A real report.** Send one from the site, press Collect now, read it, and delete it.

Replacing the token: steps 5 and 8 with a new one. Between them the dashboard says the inbox refused the token, and reports wait.

### Legal texts

Shown as they will read. Both get a new version in `updated.json`, dated the day of the merge. As in spec 036 there's no 30-day notice: nothing a visitor already does gets a new rule.

**Privacy Policy, "In short":**

> Combo Skin has no accounts, no ads and no cookies, and doesn't sell or share data for advertising. Like every website, the services that deliver it see your IP address when you visit. If you report a bug or email us, we have what you send. This policy explains each of these: what, why, on what legal basis and for how long.

**A new section before "When you email us", "When you report a bug":**

> If you send the Report a Bug form, we receive your description, your contact if you add one, the date and time, what your browser reports about itself (its name, version and operating system), and the size of your screen and browser window.
>
> - **Why:** to find and fix the problem, and to write to you about it if you left a contact.
> - **Legal basis:** our legitimate interest in fixing the site and answering messages sent to us (Article 6(1)(f) GDPR).
> - **How long:** Cloudflare stores the report until our own computer collects it, for at most 90 days, and can restore it for 7 days after that. We then keep it until 90 days after we've dealt with it, and no longer than 12 months after you sent it; our computer deletes it the next time it's on. Copies in our database backups are deleted within 12 months after that.
> - **Your IP address** isn't stored with the report. To limit how many reports one visitor can send, we turn it into a code that nobody can turn back without our key, and delete the code within two days. Cloudflare can restore it for 7 days after that. The legal basis is our legitimate interest in protecting the form from abuse (Article 6(1)(f) GDPR).
>
> Sending a report is up to you; nothing on the site needs it. Please don't put passwords, sensitive information or anyone else's personal data in it.

**"Who receives data", the first two Cloudflare items** (links stay):

> **Cloudflare, Inc.** delivers the site, the images and the 3D viewer, receives bug reports and stores them in the European Union until we collect them, stores our database backups, and runs Web Analytics, as our processor under its Data Processing Addendum, which is part of our agreement with Cloudflare. […]

**"Data outside the European Economic Area", the first sentence:**

> Cloudflare is based in the United States and may handle a request, or store our images and database backups, outside the EEA.

**"Your rights", the second paragraph:**

> We keep no request logs and can't tell who a visitor is from the statistics, so we usually can't find data about a visit. If you tell us the email address you wrote from, we can find your emails. If you tell us the contact you gave in a bug report, or what you wrote and roughly when, we can find the report. When we delete a report, copies stay in our backups until those expire; we use backups only to restore our data.

**"Children":**

> Combo Skin is meant for people aged 16 and over. If you're younger, please don't email us or send a bug report. If we learn we've received an email or a report from someone under 16, we'll delete it.

**Terms, "What you can do here", a new item before "Email us":**

> Report a bug with the form on the home page.

**Terms, "Fair use of the site", a new item after the first:**

> flood our forms, or get around their limits;

## API / data model

### The Worker

Every answer is JSON with `Cache-Control: no-store` and `nosniff`, and no CORS headers. Any other path under `/api/` is 404.

**`POST /api/submissions/bug`**, from the site:

```json
{
  "id": "<random UUID>",
  "description": "…",
  "contact": "…",
  "screen": { "width": 1440, "height": 900, "scale": 2 },
  "window": { "width": 1440, "height": 789 },
  "topic": ""
}
```

| Field | Limit |
| --- | --- |
| The whole body | 32 KiB, counted while reading |
| `description` | 1 to 4,000 characters |
| `contact` | 0 to 200 characters, one line |
| `screen`, `window` | Whole numbers from 0 to 100,000; `scale` from 0 to 10. Each may be left out |
| `topic` | The hidden field: must be empty |
| Anything else | Refused |

The browser's description is the request's `User-Agent`, cut to 400 characters.

| Answer | When |
| --- | --- |
| 201 `{"status": "stored"}` | Stored now, or this id is already stored |
| 403 `origin_not_allowed` | `Origin` isn't exactly the site's |
| 413 `too_large`, 415 `unsupported_media_type`, 400 `invalid_json` | |
| 422 `invalid`, with the names of the fields | |
| 422 `refused` | The hidden field is filled in |
| 429 `visitor_limit`, 429 `daily_limit`, 503 `inbox_full` | R13 |
| 503 `unavailable` | D1 failed, or the Worker has no token yet |

**`GET /api/submissions?after=<seq>`**, with the token: the oldest 50 after `seq`, and how many are waiting in all.

```json
{ "items": [{ "seq": 7, "id": "…", "kind": "bug", "received_at": "…", "body": { } }], "waiting": 1 }
```

**`POST /api/submissions/remove`**, with the token: `{"ids": [...]}`, at most 50. Ids that aren't there are fine. Both answer 401 `not_authenticated` without the token, and 403 to any request with an `Origin`.

```sql
CREATE TABLE submissions (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,          -- JSON
  received_at INTEGER NOT NULL -- Unix seconds
);
CREATE TABLE attempts (visitor TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX attempts_visitor_at ON attempts (visitor, at);
CREATE INDEX attempts_at ON attempts (at);
```

A daily run deletes submissions older than 90 days and attempts older than 24 hours.

### The API

Two settings, both empty in `.env.example`: `INBOX_URL`, an origin (`https`, or plain `http` on this machine), and `INBOX_TOKEN`, at least 32 characters.

| Table | Columns |
| --- | --- |
| `submissions` | `id` uuid (primary key), `kind` (`bug`), `body`, `contact` (may be null), `details` jsonb (browser, screen, window), `received_at`, `collected_at`, `done_at` (null while new) |
| `removed_submissions` | `id` uuid (primary key), `removed_at` |
| `submission_collection` | One row: `last_tried_at`, `last_collected_at`, `last_error`, `unreadable` |

| Route (all need an admin) | Does |
| --- | --- |
| `GET /admin/reports?status=new\|done\|all&before=<id>` | 50 reports, newest first |
| `GET /admin/reports/summary` | The number of new ones, and the state of collecting |
| `PATCH /admin/reports/{id}` with `{"done": true}` | Marks it done, or new again |
| `DELETE /admin/reports/{id}` | Deletes it and keeps its id (Design) |
| `POST /admin/reports/collect` | Collects now and returns the summary |

New error codes: `report_not_found`, `collecting_off`. `PublicCombo` and `ComboCounts` don't change, so merge deploys need no publish.

## Security

- S1. Every limit on a report is checked by the Worker, and again by the API before saving. The form's own checks are only for the visitor.
- S2. Only a page of the site can post: the `Origin` must match exactly and the body must be JSON, so another site's page is refused by the browser or the Worker. A program can pretend to be the site; the limits are what holds it.
- S3. Reports are shown as text only, in the dashboard and nowhere else. No link, image or HTML is made from one, and text direction in one can't affect the page around it.
- S4. No report text, contact, browser description, IP address or token is ever logged, by the Worker, the API or PostgreSQL, also when something fails. Worker logs are off. The API's engine hides statement values, and the collector logs ids, counts and kinds of error only.
- S5. An IP address is never stored. Its code is never stored with a report, returned by a route or collected.
- S6. The token is compared in constant time. It can only list and remove reports. It's never in git, the website, the dashboard, a URL, an answer or an error message.
- S7. The API sends the token only to `INBOX_URL`'s origin and follows no redirect. An answer is read up to 4 MB, within 10 seconds.
- S8. The Worker answers only on the site's route: no `workers.dev` address and no preview addresses. Without its token it refuses everything.
- S9. Admin routes require an authenticated admin, and writes the session's CSRF token, as today.
- S10. The Cloudflare token of the `inbox` command is read from the Keychain, reaches only wrangler's environment, and is on no command line. CI gets no new credential.
- S11. The CSP doesn't change.

## Acceptance criteria

**The form**

1. The Report a Bug row has one button, named after its title. Clicking anywhere on the row opens a dialog named "Report a Bug". In a build, Submit a Combo still has no link or button.
2. Sending without a description makes no request, shows the message of R3, marks the field invalid and focuses it. A contact alone isn't enough, and a description alone is.
3. A valid form sends one request to `/api/submissions/bug` with the body above. Two presses, or Enter and a press, send one.
4. "Thanks, your report is in" shows after a 201 `stored`. An HTML page with status 200, a 404, a 405 and a 500 each show the failure.
5. Offline, after 15 seconds without an answer, and for each limit, the message of R6 shows and the fields keep their values.
6. Sending again unchanged uses the same id; after an edit, a new one.
7. Closing in each of the four ways and opening again shows what was typed. After a sent report the form is empty. Leaving with unsent text asks first, and without any it doesn't.
8. Focus: What went wrong? on opening (the title on a touch screen), inside the window with Tab, Done after sending, and the row after closing.
9. At 390, 768 and 1440 px the window looks as chosen, nothing overflows, and the result and errors are announced. With a phone's keyboard open, Send can be reached and the page behind stays still.
10. `focusLook.test.ts` passes, and `inputZoom.test.ts` covers the new fields, the description too.

**Receiving**

11. A valid report is stored with exactly the fields above, and no IP address or code.
12. Each refusal of the table gives its code and stores nothing: every field at its limit passes and one past it fails, as do an unknown field, a wrong or missing `Origin`, another content type and a body over 32 KiB.
13. Ten reports at once from one visitor store 5. The 101st in 24 hours and the 1,001st waiting are refused. Another visitor isn't held up by the first one's limit, and after an hour the first can send again.
14. The same id twice stores one report and answers 201 both times.
15. Two addresses of one IPv6 /64 count as one visitor. The code of one address differs from day to day.
16. The daily run deletes a 91-day-old report and a 25-hour-old attempt, and keeps newer ones.
17. Listing and removing work with the token and give 401 without it or with a wrong one. With no token set on the Worker, every route gives 503.

**Collecting**

18. The whole path: a report posted to the Worker in local mode is in PostgreSQL after one collection, with the same text, and gone from D1.
19. Stopped after reading, after saving, and before the removal is answered, the next collection leaves one copy in PostgreSQL and none in D1.
20. A report deleted in the dashboard, then offered again by the Worker, isn't saved and is removed there.
21. An unreadable report among three: the other two are saved and removed, it isn't, and the summary counts one.
22. No answer, a 401, HTML with status 200, a redirect and an answer over the limit each set their error and lose nothing. A redirect's target gets no request.
23. A report marked done 91 days ago and one sent 12 months ago are deleted, and an id 101 days after its deletion. Newer ones stay.
24. With both settings empty the API starts and makes no request. With one, it stops and names the other, without a value.

**The dashboard**

25. The page, its filters, marking, deleting after a confirmation, the count in the navigation and on Home, Collect now and each state of R24 work as described.
26. A report with HTML, a `javascript:` link, a web address and right-to-left characters shows as that text, and the page has no link or element from it.
27. Every new route refuses a request without a session, and a write without the CSRF token.

**Safety and release**

28. With a report of marker texts sent, refused, collected and failing to save in PostgreSQL, no marker and no token is in the Worker's, the API's or PostgreSQL's output.
29. `inbox` runs the pinned wrangler with the token only in its environment, the site's route, no `workers.dev` and logs off. `--dry-run` changes nothing. A missing setting or credential stops it by name.
30. `publish` and `deploy-code build` stop, before any deployment, when the site's `/api/submissions` doesn't give the Worker's 401.
31. The golden `_headers` file is unchanged.
32. Both legal texts equal their fixtures, which differ from the last ones only as in Legal texts, and `updated.json` has a new version of each.
33. Lint, types, tests and build pass in all four sections, and `gitleaks` finds nothing.
34. On a separate local stack, a report sent from the form in a browser is read, marked done and deleted in the dashboard.

**The Submit a Combo form**

35. On the dev server, clicking anywhere on the row opens a dialog named "Submit a Combo". A build's row has no button, and its bundle has none of the form's text.
36. Each tile opens its picker; choosing shows the finish on the tile. Choosing, Close, Escape and a click outside go back to the form with the focus on the tile, and the window stays open.
37. Sending without gloves, without a knife or without both says which, and focuses the first missing one. With both, and no description or contact, it shows "Thanks, your combo is in" and makes no request.
38. A pair on the site shows the notice, with a link to the combo, and asks why; sending without a reason is refused, and the typed text survives the change. A new pair, and combos that can't be loaded, show no notice.
39. Closing and opening again shows the same picks and text; leaving the page with them asks first.
40. At 390, 768 and 1440 px the form and its picker look as designed, and nothing overflows.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 8 | `TalkSection.test.tsx`, `ReportBug.test.tsx` and tests in `website/src/forms/`; 8 also by hand |
| 9 | In a browser at the three widths; the keyboard in an iPhone simulator |
| 10 | The two tests named |
| 11 to 17 | `deploy/inbox/test/`, with `node --test` and wrangler's test harness |
| 18 | The `inbox` workflow's test of the whole path, also run locally |
| 19 to 24 | `api/tests/submissions/`, on a real PostgreSQL and a fake inbox |
| 25, 26 | `ReportsPage.test.tsx`, `HomePage.test.tsx`, `App.test.tsx` |
| 27 | `api/tests/submissions/`, and the existing test that every write route needs an admin |
| 28 | Tests in `deploy/inbox/test/` and `api/tests/submissions/`, and the output of the stack in 34 |
| 29, 30 | `deploy/tests/test_inbox.py`, `test_publish.py`, `test_deploy_build.py`, with the fake wrangler and Keychain |
| 31 | `deploy/tests/test_headers.py` |
| 32 | `legal.test.ts`, `LegalPages.test.tsx`, and the fixtures' diff |
| 33 | The commands below |
| 34 | By hand, on its own Compose project and ports |
| 35 to 39 | `TalkSection.test.tsx`, `SubmitCombo.test.tsx`, and a search of the built files |
| 40 | In a browser at the three widths |

```bash
(cd website && npm run api:types:check && npm run lint && npm test && npm run build)
(cd admin && npm run api:types:check && npm run lint && npm test && npm run build && npm run check:bundle)
(cd api && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run python -m combo_api.openapi --check && uv run pytest)
(cd deploy && uv run ruff format --check && uv run ruff check && uv run mypy && uv run pytest && npm run test:inbox)
```

The steps of Going live can't be tested before the owner runs them. `inbox --check` and the real report are their checks.

## Open questions

None. The owner's approval covers the choices in Design, the limits (R13), how long reports are kept (Keeping and deleting) and the Legal texts.

## Implementation notes

`receive`, `collect` and `logs` are the files of `deploy/inbox/test/`; `test_collector.py`, `test_inbox.py`, `test_routes.py` and `test_whole_path.py` are in `api/tests/submissions/`.

| Criterion | Covered by |
| --- | --- |
| 1 | `TalkSection.test.tsx:26`, `:47`, `ReportBug.test.tsx:45`; clicks on the arrow, the title, the line and the row's corner in Chrome, at 390, 843, 1160, 1440 and 1980 px |
| 2 | `ReportBug.test.tsx:57` |
| 3 | `ReportBug.test.tsx:81` and `:101` |
| 4 | `ReportBug.test.tsx:129` and `:155` |
| 5 | `ReportBug.test.tsx:155`, `:171` and `:181` |
| 6 | `ReportBug.test.tsx:198` |
| 7 | `ReportBug.test.tsx:218`, `:238` and `:261`; leaving also in Chrome |
| 8 | `ReportBug.test.tsx:218` and `:275`; the Tab order in Chrome |
| 9 | Chrome at 390, 768 and 1440 px, with the site's security headers; Safari on an iPhone 17 simulator with the keyboard open, and a report sent from it; `ReportBug.test.tsx:301` |
| 10 | `focusLook.test.ts`, `inputZoom.test.ts` |
| 11 | `receive:22` and `:52` |
| 12 | `receive:73`, `:86`, `:110`, `:114`, `:126` and `:141` |
| 13 | `receive:175`, `:199` and `:210` |
| 14 | `receive:165` |
| 15 | `receive:219` |
| 16 | `collect:90` |
| 17 | `collect:22`, `:44`, `:67` and `:102` |
| 18 | `test_whole_path.py:128` |
| 19 | `test_collector.py:60`, `:80` and `:107` |
| 20 | `test_collector.py:117` |
| 21 | `test_collector.py:154`, `test_routes.py:140` |
| 22 | `test_inbox.py:86` to `:130`, `test_collector.py:191` and `:202` |
| 23 | `test_collector.py:221` |
| 24 | `test_settings.py` (the three inbox tests), `test_collector.py:277` |
| 25 | `ReportsPage.test.tsx`, `HomePage.test.tsx:65`, `test_routes.py` |
| 26 | `ReportsPage.test.tsx:131` |
| 27 | `api/tests/combos/test_guard.py`, which lists every admin route |
| 28 | `logs:9`, `test_whole_path.py:128`, `test_collector.py:80`; PostgreSQL's own log by hand, with a save that a trigger refused |
| 29 | `deploy/tests/test_inbox.py:46` to `:155`; a dry run with the real wrangler |
| 30 | `deploy/tests/test_inbox.py:205` to `:228` |
| 31 | `deploy/tests/test_headers.py`; the file has no change |
| 32 | `legal.test.ts`, `LegalPages.test.tsx`, and the fixtures compared with Legal texts |
| 33 | Website 617 tests, dashboard 456, API 670, deploy 299, Worker 41; lint, types, builds and `gitleaks` pass |
| 34 | The Worker, API, website and dashboard together on ports of their own: sent, collected, read, marked done and deleted |
| 35 | `SubmitCombo.test.tsx:48`, `TalkSection.test.tsx:26`; a build searched for four of the form's texts, none found |
| 36 | `SubmitCombo.test.tsx:59`, `:80` and `:91`; with a real mouse and Escape in Chrome; the row of types also in WebKit with scroll bars always shown |
| 37 | `SubmitCombo.test.tsx:109` and `:124` |
| 38 | `SubmitCombo.test.tsx:138`, `:164` and `:173`; the live site's own combos in Chrome |
| 39 | `SubmitCombo.test.tsx:184` |
| 40 | Chrome at 390, 768 and 1440 px: empty, without a pair, choosing, on the site, without a reason, and sent |

Notes:

- The stack of criterion 34 ran directly on the machine, not in Compose, with PostgreSQL 14. So the API's image, `host.docker.internal` and PostgreSQL 18 were not tried there. CI builds the image and runs the tests on PostgreSQL 18. `tests/screenshots/test_s3.py`, which needs the storage service, was not run locally either.
- A `publish --preview` doesn't check the inbox (R25 is about what goes live): it's on a `pages.dev` address, where the form never works.
- The Worker reads the visitors' limits before it counts what waits, so a program that goes on asking can't use up D1's free reads.
- The website reaches the inbox through the same client as its data files, which until now could only read (`website/src/api/client.ts`).
- Both legal versions are dated 14 December 2026. If they go live on another day, change the date in `updated.json` and in `LegalPages.test.tsx`; the hashes stay.
- 14 December 2026, the owner's choice: the form no longer has a line about what else is sent, with a link to the Privacy Policy. The policy says it, and every page's footer links to it. R2, R8 and the Design row changed with it.

Not checked until the owner runs the steps of Going live: that the Worker's route answers in front of Pages, and that a database tied to the EU is free. The runbook stops at each if it isn't so.

Follow-up: connecting Submit a Combo, for its own spec: a `combo` kind in the Worker and the API (Names), what the dashboard does with a submitted combo, and the Privacy Policy. `comboSubmission.ts` is where the form would send, and `TalkSection.tsx` where the row opens.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
