# 039: Submit a Combo

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** repo (website, deploy, api, admin)
**Branch:** 039-submit-a-combo

## Summary

The Submit a Combo form (spec 038) goes live: a visitor suggests gloves and a knife, and the suggestion takes the same way as a bug report, through the inbox Worker to the local API. The dashboard gets a Suggestions page beside Reports, which shows the suggested pairs, says which of them the owner already has, and lets the owner resolve each one. Bug reports get a status between new and done: in progress.

## Goals and non-goals

**Goals**

- A visitor can suggest a pair on the live site, and knows whether it arrived.
- The owner sees each suggested pair once, with everything written about it, and whether a combo of it exists in any status.
- Nothing a visitor sends is published, or becomes a combo, by itself.
- Bug reports keep arriving as they do now, those waiting in the inbox while this goes live included.
- The form is never live on a Worker that doesn't take combos.

**Non-goals**

- Adding a combo from a suggestion. The owner adds combos on the pages that exist for it, one at a time or as a batch (Design).
- Any change to the form's design or fields, or to the add, edit and batch pages.
- Any change to combos, publishing data or the public API schemas.
- Notifications outside the dashboard, and answering a visitor from it.

## Context

- `website/src/components/SubmitCombo.tsx`, `comboSubmission.ts`: the form. It opens on the dev server only and `deliverCombo` sends nothing. It shows no failures and has no hidden field. `TalkSection.tsx` drops it from a build.
- `website/src/api/client.ts`: `submit` posts a form to `/api/submissions/<kind>`. `FormKind` is `bug`.
- `website/src/forms/`: the window, the fields with the hidden one (`Trap`), and the draft, which gets a new id with each change.
- `deploy/inbox/src/kinds.js`: one check for each kind, today `bug`. `store.js` counts the limits over all kinds. Any other kind is 404, before anything is read.
- `deploy/src/combo_publish/inbox.py`: `check` asks the live address for what waits, without the token, and expects the Worker's 401. A publish and a merge deploy stop without it. It doesn't ask which kinds the Worker takes.
- `api/src/combo_api/submissions/`: the collector checks each item again. One it can't read stays at the Worker and is counted as unreadable. `submissions.kind` has a check that allows only `bug`.
- `api/src/combo_api/combos/models.py`: at most one combo for a pair, in any status. Finishes are never deleted from the catalog, and their slugs never change.
- `admin/src/pages/ReportsPage.tsx`, `HomePage.tsx`, `components/Layout.tsx`: the reports, a box with their number on Home, and the number in the navigation.
- `website/src/legal/credits.ts`: `COMBO_IDEAS_FROM`, the names credited for combo ideas. It's empty, and its section of the Credits page is hidden while it is. Nothing else exists for credit.
- `website/src/legal/privacy.ts` covers bug reports only. `terms.ts` has "Combo ideas you send us", written for email.

## Requirements

**The form**

- R1. Submit a Combo is a button on the live site, as Report a Bug is, and its whole row opens the form. The form keeps its design, fields and rules (spec 038, R29 to R32), and is in the page's main code, so it opens offline too.
- R2. Send combo sends the pair, the description and the contact. While it sends, the button says "Sending…" and a second press does nothing. "Thanks, your combo is in" shows only after the Worker has confirmed that the suggestion is stored.
- R3. Anything else shows why at the top of the form, and everything picked and typed stays:

  | What happened | What it says |
  | --- | --- |
  | Offline, no answer in 15 seconds, an error, or any answer that isn't the Worker's | "Your combo wasn't sent. Check your connection and try again. Nothing you picked or typed is lost." The button says "Try again" |
  | The visitor's hourly limit | "You've sent several combos in the last hour. Try again later, or email contact@combo.skin." |
  | The daily limit, a full inbox, or the hidden field filled in | "We can't take your combo here right now. Please email it to contact@combo.skin." |

- R4. Sending the same suggestion again after a failure stores it once. After a change it's another one.
- R5. The form gets Report a Bug's hidden field. It gets no note about privacy.
- R6. On an iPhone with the keyboard open, every field of the form, Send combo, and the picker's search and finishes can be reached, and the page behind doesn't move.

**Receiving**

- R7. The Worker stores a combo only if it comes from the site, has the right shape and is within the limits (API / data model). It doesn't know the catalog and doesn't check that the finishes exist. Nothing about the browser or the screen is sent with a combo or stored with it.
- R8. Each kind has its own limits, and neither uses up the other's:

  | | Bug reports (as today) | Combos |
  | --- | --- | --- |
  | From one visitor in an hour | 5 | 10 |
  | From everyone in 24 hours | 100 | 100 |
  | Waiting to be collected | 1,000 | 1,000 |

- R9. Everything else of receiving is as for a bug report: the visitor's code, refusals that don't count, the same id stored once, and 90 days for what nobody collects.

**Collecting**

- R10. The API collects combos with bug reports, in the same rounds and with the same rules (spec 038, R16 to R19).
- R11. A pair the catalog doesn't know, or a knife sent as gloves, is saved like any other. Suggestions shows it with the names as sent, "Not in the catalog" and no picture. Once the catalog knows both, it shows as any other pair, without anyone doing anything.
- R12. A combo is kept as long as a bug report: until 90 days after it was resolved, and 12 months after it was sent in any case.

**Suggestions**

- R13. Suggestions is a page of its own in the navigation, above Reports. It shows one entry for each suggested pair, the one with the newest message first, filtered by New, Resolved and All, starting on New. A pair is new while any of its messages is.
- R14. An entry shows both pictures and names, the day of its newest message, how many times the pair was sent if more than once, and "you have it" if the owner does. Beside the list, the open entry shows the pair larger, and every message with its date, description and contact. Below 1024 px it opens under its entry.
- R15. Each new entry has Resolve. It resolves the messages the page has loaded: one that arrived meanwhile keeps the pair new. A resolved entry has Mark new instead. A pair sent again after it was resolved is new again, with its earlier messages still there.
- R16. Each message has Delete, which asks first. The pair goes with its last message.
- R17. If the owner has the pair in any status (draft, published or unpublished), the open entry says so, with the combo's status and rating, and a link that opens it on its edit page. Back there returns to Suggestions. It's looked up when the page loads, so a combo added later shows too. Adding one resolves nothing.
- R18. The names of the gloves and the knife link to their pages in the dashboard, where Add knife, Add gloves and Start a batch are. Suggestions itself has nothing that creates a combo.

**Reports and the dashboard**

- R19. A bug report is new, in progress or done. Reports filters by New, In progress, Done and All, and shows how many are in progress on that filter. A new report has Mark in progress, Mark done and Delete; one in progress has Mark done, Mark new and Delete; a done one has Mark new and Delete. Reports the owner has now stay new or done as they are.
- R20. Being in progress doesn't change how long a report is kept.
- R21. Home has no box for reports or suggestions.
- R22. The navigation shows the number of new pairs beside Suggestions and the number of new reports beside Reports. One in progress isn't new. Both numbers update when a page opens and after each action, not on a timer.
- R23. Both pages say when submissions were last collected, have Collect now, and say why the last try failed, that collecting is off, or how many can't be read, as Reports does today. As Home no longer says that collecting fails, both navigation entries show "!" while the last try failed.

**Going live**

- R24. A publish and a merge deploy stop before deploying unless the Worker at the site's address takes every kind of form the site has. Asking stores nothing and needs no token.
- R25. `deploy/README.md` has the steps of Going live, how to turn one form off, and how to delete a suggestion on request.
- R26. The Terms and the Privacy Policy read as in Legal texts, with a new version of each.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Where suggestions are reviewed (owner's choice) | A page of its own, with the list and the open pair beside it | A tab on Reports: one number for two things, and long cards to scroll. On the pages of their finishes: spread over many pages, with no list of what was resolved |
| Adding a suggested combo (owner's choice) | Not from here: the owner uses the add or batch page, then presses Resolve | A button that opens the add page filled in and resolves the suggestion on saving: one suggestion often leads to a batch, and the link between a suggestion and a save would need rules for a changed pair, a failed save and a logout |
| Home (owner's choice) | Neither | A box for each |
| One entry for a pair | Grouped by the pair when read | One entry for each message: the same pair would be judged again and again. A table of pairs: more to keep right, for a few rows |
| Whether the owner has the pair | Asked of the combos each time the list loads | Saved when collected: wrong as soon as a combo is added or deleted |
| The pair in the database | The slugs as sent, matched to the catalog when read | Catalog ids: a pair the catalog doesn't know could not be saved. Leaving such a pair in the inbox: it would be deleted there after 90 days, and nobody could see what it was |
| The description's rule | Only the form asks why a pair that's on the site is sent. The Worker and the API take any combo without a description | Checking it again: the Worker doesn't know the combos, the API knows drafts the visitor can't see, and a visitor without the site's data isn't asked at all. A suggestion without a reason does no harm |
| In progress | A date beside `done_at` | A status column beside the dates: two places that could disagree |
| Limits | One set for each kind | One set for all: three combos would leave a visitor two bug reports, and a flood of one form would close the other |
| What a deploy asks the Worker | An empty request to each form's address: a Worker that knows the kind says the body is no JSON, one that doesn't says 404 | A list of kinds in an answer: the Worker would have to be trusted about itself, where this asks the route the form uses |
| Credit | By hand. The contact stays in view on Suggestions until the owner resolves the pair. The website's README says how: once the combo is published, add the name the person gave to `COMBO_IDEAS_FROM`. Never an email address: without a name, ask for one first | A name field: the owner decided against it (spec 038). Credit from the dashboard's data: much more to build for a list that is empty today |

### What stays from spec 038

The way there, the token, the collector's order of saving and removing, the locks, kept ids, backups and the rules of Security. Only `combo` is new in the places spec 038 left for it (its Names).

### When things are down or out of step

| What | What happens |
| --- | --- |
| The new Worker, with the site, the API and the dashboard of today | Bug reports work as before. No one can send a combo yet |
| The new site, before the Mac has the new API | Combos wait in the inbox, up to 90 days. Today's API can't read them, leaves them there and collects the bug reports; the Reports page counts them as unreadable |
| A new Worker's tables with the old Worker, for the moment between the two steps of a deploy | The old one goes on storing bug reports: what it counts is a bug's |
| The new site on a Worker without combos, which R24 prevents | Sending fails with R3's first message. Nobody is told that a combo is in |
| A publish from a checkout older than this spec | It asks only whether the inbox answers. The Worker is deployed first, so this matters only if that step was skipped |

### Going live

Every step is the owner's. Steps 1 to 3 come before the merge, from the branch's checkout.

1. **Settings.** Copy `deploy/inbox.toml` from the main checkout, and run `npm ci` in `deploy/`.
2. **Worker.** `inbox --dry-run`, then `inbox`: it adds the new limits' table changes and deploys the Worker. Bug reports keep arriving, and those waiting stay. Then `inbox --check`: it says that the inbox takes bug reports and combos.
3. **Dates.** The two legal versions have the day of the merge.
4. **Merge.** The merge deploy asks the Worker for both kinds and puts the form live.
5. **The Mac.** Make a backup with `backup`, update the main checkout, and rebuild the stack, which runs the migration. The dashboard and the API belong together: update both at once.
6. **A real combo.** Send one from the site. In the dashboard, Suggestions › Collect now, read it, and delete it.

To turn one form off, its row goes back to plain text in `TalkSection.tsx`. The Worker stays as it is. The merge isn't reverted: the database would keep a migration the code doesn't know.

### Legal texts

Shown as they will read. Both get a new version in `updated.json`, dated the day of the merge. As in spec 038 there's no 30-day notice: nothing a visitor already does gets a new rule.

**Privacy Policy, "In short", the third sentence:**

> If you report a bug, suggest a combo or email us, we have what you send.

**A new section after "When you report a bug", "When you suggest a combo":**

> If you send the Submit a Combo form, we receive the gloves and knife you chose, your description and your contact if you add them, and the date and time.
>
> - **Why:** to decide whether to add the combo to the site, to write to you about it if you left a contact, and to credit you if you ask.
> - **Legal basis:** our legitimate interest in finding good combos and answering messages sent to us (Article 6(1)(f) GDPR).
> - **How long:** Cloudflare stores the combo until our own computer collects it, for at most 90 days, and can restore it for 7 days after that. We then keep it until 90 days after we've dealt with it, and no longer than 12 months after you sent it; our computer deletes it the next time it's on. Copies in our database backups are deleted within 12 months after that.
> - **A name you asked us to credit** stays on our Credits page for as long as the credited combo is on the site, or until you ask us to remove it. That page is part of the site's public code on GitHub, so the name stays in the code's history after that.
> - **Your IP address** isn't stored with the combo. We limit how many combos one visitor can send in the same way as bug reports (see [When you report a bug](#bug-reports)).
>
> Sending a combo is up to you; nothing on the site needs it. Please don't put passwords, sensitive information or anyone else's personal data in it.

**"When you email us", How long, the second sentence:**

> A name you asked us to credit is kept as described under [When you suggest a combo](#combo-suggestions).

**"Who receives data", the first item, its first sentence** (the rest stays):

> **Cloudflare, Inc.** delivers the site, the images and the 3D viewer, receives bug reports and suggested combos and stores them in the European Union until we collect them, stores our database backups, and runs Web Analytics, as our processor under its Data Processing Addendum, which is part of our agreement with Cloudflare.

**The same list, a new item after Google:**

> **GitHub, Inc.** hosts the site's public code, and with it the names on our Credits page, under its own [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

**"Data outside the European Economic Area", the last sentence:**

> Valve and GitHub, also in the United States, handle the picture requests and the public code under their own policies.

**"Your rights", the second paragraph, its third and fourth sentences:**

> If you tell us the contact you gave with a bug report or a combo, or what you wrote and roughly when, we can find it. When we delete one, copies stay in our backups until those expire; we use backups only to restore our data.

**"Children", the second and third sentences:**

> If you're younger, please don't email us, send a bug report or suggest a combo. If we learn we've received an email, a report or a combo from someone under 16, we'll delete it.

**Terms, "What you can do here", a new item before "Report a bug with the form on the home page.":**

> Suggest a combo with the form on the home page.

**Terms, "Combo ideas you send us", the second and third paragraphs** (the first stays):

> If we feature your idea, we make our own screenshot and write our own text. We won't publish your pictures, your words or your contact without asking you first. By sending a combo, with the form or by email, you agree that we may use the idea on the site and in posts about the site, free of charge.
>
> If you'd like credit, tell us the name to use, such as your Steam name, in your email or in the form's description or contact, and we'll credit you on our Credits page when we feature your idea. You can ask us to change or remove that credit at any time. We don't promise to feature every idea or to reply to every message.

"Fair use of the site" already covers both forms.

## API / data model

### The Worker

**`POST /api/submissions/combo`**, from the site:

```json
{
  "id": "<random UUID>",
  "gloves": { "type": "sport", "finish": "vice" },
  "knife": { "type": "butterfly", "finish": "doppler-phase-2" },
  "description": "…",
  "contact": "…",
  "topic": ""
}
```

| Field | Limit |
| --- | --- |
| `gloves`, `knife` | Both required, each with exactly `type` and `finish`: lower-case letters, digits and hyphens, starting with a letter or a digit, 1 to 64 characters |
| `description` | 0 to 4,000 characters. Left out, or without anything to read, it's stored as null |
| `contact`, `topic`, the whole body, anything else | As for a bug report |

The answers are those of a bug report. The stored body has `gloves`, `knife`, `description` and `contact`, and nothing else. `POST /api/submissions/bug`, listing and removing don't change.

A second D1 migration adds `kind` to `attempts`, with `bug` for the rows that are there and as the default, and the indexes the limits of a kind need.

### The API

Migration `0010`: `kind` may be `bug` or `combo`, and `submissions` gets `started_at`, null for every row there is. No row changes. Its downgrade stops if there are combos, rather than delete them.

For a combo, `details` holds `gloves` and `knife` as sent, and `body` is empty without a description. `done_at` is when it was resolved.

| A report is | `started_at` | `done_at` |
| --- | --- | --- |
| New | null | null |
| In progress | set | null |
| Done | either | set |

| Route (all need an admin) | Does |
| --- | --- |
| `GET /admin/submissions/summary` | The number of new reports, of those in progress and of new pairs, and the state of collecting. Replaces `GET /admin/reports/summary` |
| `POST /admin/submissions/collect` | Collects now and returns the summary. Replaces `POST /admin/reports/collect` |
| `GET /admin/reports?status=new\|in_progress\|done\|all&before=<id>` | As today, with each report's `status` in place of `done_at` |
| `PATCH /admin/reports/{id}` with `{"status": "in_progress"}` | Sets the status. Setting the one it has keeps its date |
| `DELETE /admin/reports/{id}` | As today |
| `GET /admin/suggestions?status=new\|resolved\|all&before=<id>` | 50 pairs, newest message first. `before` is the newest message of the last pair shown |
| `POST /admin/suggestions/resolve` with `{"ids": [...], "resolved": true}` | Resolves 1 to 50 messages, or marks them new. Ids that are gone are ignored |
| `DELETE /admin/suggestions/{id}` | Deletes one message and keeps its id, as for a report |

```json
{
  "pairs": [
    {
      "gloves": {
        "type_slug": "sport", "finish_slug": "vice",
        "item": { "type_name": "Sport Gloves", "display_name": "Vice", "image_url": "…", "fallback_image_url": "…", "active": true }
      },
      "knife": { "type_slug": "butterfly", "finish_slug": "doppler-phase-2", "item": null },
      "combo": { "id": "…", "status": "draft", "rating": 9.2 },
      "count": 2,
      "messages": [
        { "id": "…", "description": "…", "contact": null, "received_at": "…", "resolved_at": null }
      ]
    }
  ],
  "more": false
}
```

`item` is null for a finish the catalog doesn't have among the gloves or the knives, and `combo` without one of that pair. `count` is every message of the pair. At most 50 messages of a pair are sent, new ones first and then the newest; resolving those brings the rest.

New error code: `suggestion_not_found`, for deleting. An id of the other kind isn't found on either kind's routes. `PublicCombo` and `ComboCounts` don't change, so merge deploys need no publish.

## Security

S1 to S11 of spec 038 hold for combos, word for word where they say report. In particular:

- S1. The Worker checks every limit on a combo, and the API checks it again before saving. The form's own checks are only for the visitor.
- S2. Everything a visitor sent is shown as text only, in the dashboard and nowhere else, the slugs of a pair the catalog doesn't know included. No link, image or HTML is made from it. The links and pictures of R14, R17 and R18 come from the catalog and the owner's combos.
- S3. No description, contact, pair, IP address or token is logged, by the Worker, the API or PostgreSQL, also when something fails. Logs have ids, counts and kinds of error.
- S4. No IP address is stored, and a visitor's code is never stored with a combo.
- S5. Nothing creates, changes or publishes a combo from a suggestion. No suggestion is in a public route's answer or in the published data.
- S6. Every new route requires an authenticated admin, and every new write the session's CSRF token.
- S7. The check of R24 sends no token and no text. The CSP doesn't change, and no workflow gets a credential.

## Acceptance criteria

**The form**

1. In a build, the Submit a Combo row has one button, named after its title, and clicking anywhere on the row opens the dialog "Submit a Combo".
2. A valid form sends one request to `/api/submissions/combo` with exactly the body above, also without a description or a contact. Two presses send one.
3. "Thanks, your combo is in" shows after a 201 `stored`, and the form is then empty. An HTML page with status 200, a 404, a 405 and a 500 each show the failure.
4. Offline, after 15 seconds without an answer, and for each limit, the message of R3 shows, and both picks, the description and the contact stay.
5. Sending again unchanged uses the same id; after another pick or an edit, a new one.
6. The hidden field is in the form, out of the tab order and hidden from screen readers. Filled in, it's sent.
7. The rules of spec 038 still hold: both tiles are required, a pair on the site needs a reason, and closing and opening again keeps everything. The form has no text about privacy.
8. At 390, 768 and 1440 px the form looks as in spec 038, its failures included, and nothing overflows.
9. In Safari on an iPhone with the keyboard open: both fields, Send combo, and the picker's search and last finish can be reached, the page behind stays still, and a combo can be sent.

**Receiving**

10. A valid combo is stored with exactly the fields above, and no browser, size, IP address or code.
11. Every field at its limit passes and one past it fails, as do a missing pair, half a pair, a slug with other characters, `screen`, `window`, an unknown field, a filled `topic`, and a wrong or missing `Origin`. Nothing refused is stored or counted.
12. Twelve combos at once from one visitor store 10. That visitor can still send 5 bug reports, and one who sent 5 bug reports can send 10 combos. The 101st combo in 24 hours and the 1,001st waiting are refused, and a bug report is still taken.
13. Every test of bug reports in `deploy/inbox/test/` passes unchanged, but for tables that now have `kind`.
14. A D1 database of spec 038 with waiting reports and counted attempts, migrated: the reports are listed as before, the attempts count for bug reports, and an insert as the old Worker makes it still works.

**Collecting**

15. The whole path: a combo and a bug report posted to the Worker in local mode are both in PostgreSQL after one collection, with the same text, and gone from D1.
16. A pair the catalog doesn't know, and a knife sent as gloves, are saved with those around them, and listed with `item` null. After the catalog gets the finish, the same suggestion has it.
17. A combo of a wrong shape among three others: those are saved and removed, it isn't, and the summary counts one.
18. Combos follow the rules of spec 038's criteria 19, 20 and 23: stopped anywhere, deleted and offered again, and too old.
19. Migration `0010` on a database of spec 038 with new and done reports keeps every row and its values. Its downgrade works without combos, and stops with one.

**The dashboard**

20. Three messages for one pair make one entry with a count of 3. Resolving it resolves the messages shown, and one that arrived after the page loaded keeps it new. A pair resolved and sent again is new, with both messages.
21. A pair with a draft, a published and an unpublished combo each says so, with its status, rating and a link to that combo; Back from there leads to Suggestions. After the combo is deleted, it doesn't. Adding a combo of a new pair resolves nothing.
22. Suggestions has no control that creates a combo. Its gloves and knife link to their pages; a finish not in the catalog has no link.
23. Filters, pages of 50 pairs, Mark new, and Delete after a confirmation work as described. An empty list says "No new suggestions."
24. A message with HTML, a `javascript:` link, a web address and right-to-left characters shows as that text, and the page has no link or element from it.
25. A report goes from new to in progress, to done and back to new, with the buttons of R19 in each. The number in progress is on its filter. A report done before this spec is still done, and kept no longer.
26. Home has neither box. The navigation shows both numbers apart, and "!" at both entries while the last try failed. Nothing is asked on a timer.
27. Both pages show each state of collecting, and Collect now updates both numbers.
28. At 390, 768 and 1440 px both pages look as chosen and nothing overflows, long text without spaces included.
29. Every new route refuses a request without a session, and a write without the CSRF token. A report's id isn't found on the routes for suggestions, and the reverse.

**Safety and release**

30. With a combo of marker texts sent, refused, collected and failing to save in PostgreSQL, no marker and no token is in the Worker's, the API's or PostgreSQL's output.
31. `publish` and `deploy-code build` stop before any deployment when the Worker at the site's address answers the 401 but doesn't know `combo`, or doesn't know `bug`, and the message names the form. `inbox --check` names the kinds it found. A test fails if the website has a form that the check or the Worker doesn't know.
32. The golden `_headers` file and the public API schemas are unchanged.
33. Both legal texts equal their fixtures, which differ from the last ones only as in Legal texts, and `updated.json` has a new version of each.
34. Lint, types, tests and build pass in all four sections, and `gitleaks` finds nothing.
35. On a separate local stack: a combo sent from the form in a browser is read on Suggestions, added through the dashboard's own add page, shown there as one the owner has, and resolved. A bug report sent beside it goes through all three statuses.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 7 | `TalkSection.test.tsx`, `SubmitCombo.test.tsx`, `client.test.ts`; 1 also in a build, opened in a browser |
| 8 | In a browser at the three widths |
| 9 | By hand in Safari on an iPhone simulator |
| 10 to 14 | `deploy/inbox/test/`, with `node --test` and wrangler's test harness |
| 15 | `api/tests/submissions/test_whole_path.py`, also in the `inbox` workflow |
| 16 to 18 | `api/tests/submissions/`, on a real PostgreSQL and a fake inbox |
| 19 | A migration test on a database at `0009` |
| 20 to 23, 25 to 27 | `api/tests/submissions/`, and `SuggestionsPage.test.tsx`, `ReportsPage.test.tsx`, `HomePage.test.tsx`, `App.test.tsx` |
| 24 | `SuggestionsPage.test.tsx` |
| 28 | In a browser at the three widths |
| 29 | `api/tests/combos/test_guard.py`, which lists every admin route, and `api/tests/submissions/` |
| 30 | Tests in `deploy/inbox/test/` and `api/tests/submissions/`, and the output of the stack in 35 |
| 31 | `deploy/tests/test_inbox.py`, with a stand-in for a Worker of spec 038 |
| 32 | `deploy/tests/test_headers.py`, and the OpenAPI file's diff |
| 33 | `legal.test.ts`, `LegalPages.test.tsx`, and the fixtures' diff |
| 34 | The commands below |
| 35 | By hand, on its own Compose project, ports and local Worker |

```bash
(cd website && npm run api:types:check && npm run lint && npm test && npm run build)
(cd admin && npm run api:types:check && npm run lint && npm test && npm run build && npm run check:bundle)
(cd api && uv run ruff format --check . && uv run ruff check . && uv run mypy && uv run python -m combo_api.openapi --check && uv run pytest)
(cd deploy && uv run ruff format --check && uv run ruff check && uv run mypy && uv run pytest && npm run test:inbox)
```

The steps of Going live can't be tested before the owner runs them. `inbox --check` and the real combo are their checks. Until then nothing is sent from the live form.

## Open questions

None. The owner's approval covers the choices in Design, the limits (R8), the "!" in the navigation (R23) and the Legal texts.

## Implementation notes

`combo` and `logs` are files of `deploy/inbox/test/`. `test_combos.py`, `test_suggestions.py`, `test_routes.py`, `test_migration.py` and `test_whole_path.py` are in `api/tests/submissions/`.

| Criterion | Covered by |
| --- | --- |
| 1 | `TalkSection.test.tsx:26`, `SubmitCombo.test.tsx:62`; a click in the row's corner in a build, in Chrome |
| 2 | `SubmitCombo.test.tsx:226` and `:246` |
| 3 | `SubmitCombo.test.tsx:246` and `:272` |
| 4 | `SubmitCombo.test.tsx:272`, `:292` and `:307` |
| 5 | `SubmitCombo.test.tsx:318` |
| 6 | `SubmitCombo.test.tsx:337` |
| 7 | `SubmitCombo.test.tsx:123` to `:190`, and `:350` |
| 8 | Chrome at 390, 768 and 1440 px: empty, offline, at each limit, and sent |
| 9 | Safari on an iPhone 17 Pro simulator with the keyboard open: the picker's search and last finish, both fields, Send combo, a failure, and a combo sent; `SubmitCombo.test.tsx:371` and `:391` |
| 10 | `combo:25` and `:46` |
| 11 | `combo:62`, `:94` and `:101` |
| 12 | `combo:128`, `:136`, `:156` and `:164` |
| 13 | `receive.test.mjs`, `collect.test.mjs` and `logs.test.mjs` |
| 14 | `combo:183` and `:206`; the old Worker's local database with the new one, by hand |
| 15 | `test_whole_path.py:165` |
| 16 | `test_combos.py:47`, `test_suggestions.py:197` |
| 17 | `test_combos.py:82` |
| 18 | `test_combos.py:103`, `:117` and `:132` |
| 19 | `test_migration.py:44` |
| 20 | `test_suggestions.py:69` and `:113`, `SuggestionsPage.test.tsx:40`, `:78` and `:99` |
| 21 | `test_suggestions.py:171`, `SuggestionsPage.test.tsx:125` |
| 22 | `SuggestionsPage.test.tsx:68` and `:141` |
| 23 | `test_suggestions.py:231`, `:254` and `:270`, `SuggestionsPage.test.tsx:161` to `:200` |
| 24 | `SuggestionsPage.test.tsx:235` |
| 25 | `test_routes.py:95`, `test_migration.py:44`, `ReportsPage.test.tsx:45` and `:67` |
| 26 | `HomePage.test.tsx:41` and `:66`, `SuggestionsPage.test.tsx:271`, `ReportsPage.test.tsx:208` and `:218` |
| 27 | `SuggestionsPage.test.tsx:258` to `:282`, `ReportsPage.test.tsx:170` to `:194`, `test_routes.py:195` |
| 28 | Chrome at 390, 768, 1024 and 1440 px, with text without spaces and a pair the catalog doesn't know |
| 29 | `api/tests/combos/test_guard.py`, `test_routes.py:135`, `test_suggestions.py:148` and `:270` |
| 30 | `logs:14`, `test_whole_path.py:165`, `test_combos.py:157`, `api/tests/test_compose.py:61`; the stack of 35, with saves that a trigger and a constraint refused |
| 31 | `deploy/tests/test_inbox.py:167`, `:209`, `:224` and `:238` |
| 32 | `deploy/tests/test_headers.py`; `PublicCombo`, `ComboCounts` and `Item` compared with `main` |
| 33 | `legal.test.ts`, `LegalPages.test.tsx`; the fixtures were made from Legal texts |
| 34 | Website 634 tests, dashboard 476, API 716, deploy 307, Worker 79; lint, types, builds and `gitleaks` pass |
| 35 | A Compose project, Worker, website and dashboard of their own: sent, read, added on the add page, shown as one the owner has, resolved; a report through its three statuses |

Notes:

- Going live was tried on the stack of 35 in its order, with the API and the Worker of spec 038 first. The new form on the old Worker said that nothing was sent, and kept everything. After the Worker's update the waiting report was still there. The old API collected it and counted the combo as unreadable. After the API's update the combo arrived, and both older reports kept their status.
- `GET /admin/suggestions` also gives each pair's `newest` message, its id and date: with 50 messages sent at most, the list can't tell it by itself. `POST /admin/suggestions/resolve` answers with how many messages changed.
- A row that breaks a constraint was in PostgreSQL's log with everything in it, for bug reports too. The checks before saving keep such a row from getting that far, but S3 allows no exception: the Compose stack's database now logs errors without their details. The next rebuild makes its container again; the data is in its volume.
- On an iPhone the keyboard covered the field that was tapped, as this form is longer than Report a Bug. The window now brings that field into view, and a failure too. Both forms have it, as it's in the window they share.
- Criterion 13: three places in the tests of bug reports changed, for the `kind` the attempts now have, the kind the limits are asked for, and an unknown kind that can't be called `combo` any more.
- Home's test and those of the Reports page changed with R19 to R23, and the summary and Collect now with their routes.
- The site's main code grows from 463 to 477 kB (147 to 151 kB compressed), as the form and the picker are now in it.
- Both legal versions are dated 15 December 2026, as two versions can't have one day. If they go live on another day, change the date in `updated.json` and in `LegalPages.test.tsx`; the hashes stay.

Not checked until the owner runs the steps of Going live: the migration and the Worker at Cloudflare itself.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
