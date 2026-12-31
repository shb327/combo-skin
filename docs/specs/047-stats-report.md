# 047: A report on the Stats page

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** admin, api
**Branch:** stats-report

## Summary

The Stats page shows the site's numbers, but there is no way to hand them to someone. This adds a "Make a report" button: the owner picks a period, and gets a one-page summary of it to save as a PDF with the browser.

## Goals and non-goals

**Goals**

- One A4 page with the period's numbers, readable in black and white.
- Honest numbers: days that weren't counted, aren't final or stopped early are said to be so, and nothing is compared with a period that wasn't counted in full.
- Where the visits come from, if the owner types it in.

**Non-goals**

- Any page or file on the public site. The PDF stays on the owner's computer.
- Reading anything from Cloudflare. Its numbers are typed in by hand.
- Keeping reports, or the visits that were typed in.
- Any other change to the Stats page.
- The dashboard's Reports page, which has the bug reports from the site.

## Context

- `admin/src/pages/StatsPage.tsx`, `admin/src/stats/`: the Stats page (spec 041), for the last 7, 30 or 90 days, today included, or all time.
- `api/src/combo_api/usage/routes.py`: `GET /admin/stats` adds the counts up. `usage_days` says which days are final (`is_final`) and on which counting stopped early (`is_full`). Counting began on 24 December 2026.
- `admin/src/pages/ReportsPage.tsx`: the inbox of bug reports, at `/reports`. The names are close, so in code and addresses this report is a **summary**.
- Spec 041 leaves out visits, countries, devices and referrers on purpose. Cloudflare Web Analytics has them. It counts visits (page views that came from another site or a direct link), and not people.

## Requirements

- R1. The Stats page has a "Make a report" button at the end of its range picker's row, and is otherwise unchanged.
- R2. The button opens a dialog that takes the last 7, 30 or 90 days, or two dates. A period ends yesterday (UTC) at the latest, so it has whole days only.
- R3. The dialog names the chosen period, and says which period it's compared with, or that there is none, or that counting started later.
- R4. The dialog takes the visits in four boxes: all visits, top countries, devices and top traffic sources, one name and number to a line. Left empty, the report has no visits section. What can't be read is refused, with the reason beside the box.
- R5. The report has the logo, the site's address and the period; the five totals, each with its change from the period before; the size of the library; a chart of combo views; the top 3 combos with their pictures, and the top 5 gloves and knives, each by views and by 3D views; the visits if given; and the day it was made.
- R6. The change is shown only when counting had begun by the first day of the period before.
- R7. The report marks the days before counting began and the days that aren't final, and names the days on which counting stopped early.
- R8. "Save as PDF" opens the browser's print dialog. What prints is one A4 page without the page's own buttons, and the file is named after the period.

## Design

The approved mockups, in words. The sheet is white with near-black text under a black band that holds the logo on the left, and the period and "Site summary · combo.skin" on the right. Below it: the five totals in a row, with ▲ or ▼ and a percentage under each; a thin box with the library; the chart, with dark green bars and the highest one's number; two columns of top combos; four columns of top gloves and knives; the visits, as a total and three lists of percentages; and a line saying how the counts are made. Without visits, the chart is taller.

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Making the PDF | A page styled for print, saved with the browser | A PDF library: a new dependency, and the page would be drawn twice |
| Visits | Typed in by hand | Read from Cloudflare: needs a token, and the documentation doesn't describe this data in the API |
| "Visits" | The word Cloudflare uses | "Visitors": nobody counts people |
| The period | Whole days, ending yesterday | Today too, as on the Stats page: a report with half a day in it misleads |
| Comparing | Only with a period counted in full | With what there is: the growth would come from the missing days |
| A past day that wasn't collected yet | Counts as not final | Showing its zeros as if nobody came |
| The numbers | A route of its own, sharing the queries of `GET /admin/stats` | More parameters on that route: its ranges include today, and it has nothing to compare |
| The typed visits | Go to the report's page in the browser's history entry | The address: it's logged and shared. Browser storage: the dashboard keeps nothing there |
| Said without colour | Stripes, words, ▲ and ▼ | Colour alone: lost in black and white |
| Names | `StatsSummary`, `/admin/stats/summary`, `/stats/summary`, `admin/src/stats/summary/` | "Report": taken by the bug reports |

## API / data model

`GET /admin/stats/summary?first=2027-01-23&last=2027-02-21`, both days included. 422 unless `first` is not after `last`, `last` is before today (UTC) and the period is at most 366 days.

| Field | What it is |
| --- | --- |
| `first`, `last`, `made_on` | The period, and today |
| `counted_from` | The first day ever counted, or null |
| `totals`, `days` | As in `GET /admin/stats` |
| `before` | The totals of as many days just before, or null if they weren't all counted |
| `library` | `combos` (published), `gloves` and `knives` (finishes in the game) |
| `combos`, `gloves`, `knives` | As in `GET /admin/stats` |

`GET /admin/stats` also answers `counted_from`. No change to the database.

## Security

- S1. The route requires an authenticated admin, as the other stats routes do.
- S2. The typed visits are never sent anywhere, and are shown as text.
- S3. The dashboard's Content Security Policy doesn't change, and no package is added.

## Acceptance criteria

1. Without a session, `GET /admin/stats/summary` answers 401. It answers 422 to a period that is backwards, reaches today or is over 366 days.
2. It adds up exactly the days of the period, gives every day in order, and lists the most popular combos, gloves and knives of the period only.
3. For a period that starts before counting did, `before` is null and `counted_from` says when counting began. With nothing counted at all, every number is 0.
4. `before` has the totals of the same number of days just before, and is null if counting began after the first of them.
5. A day is unfinished if it isn't final, or is over but wasn't collected since. A full day is marked.
6. `library` counts published combos, and the finishes that are in the game.
7. The Stats page's "Make a report" button opens the dialog on 30 days ending yesterday. Each length and two dates give the right period, and a period that is backwards or reaches today can't be made.
8. The dialog says what the period is compared with, that there's nothing to compare with, or when counting started.
9. Typed visits show on the report as a total and percentages. With all four boxes empty the report has no visits section, and a line that can't be read, lists without a total and a list that adds up to more than the total are refused with a reason.
10. The report shows everything in R5, with the change of each total: up, down, none, or nothing to compare.
11. The report says when counting started, marks days that aren't final and names full days.
12. "Save as PDF" opens the print dialog once the pictures are there; the page's title names the period. An address with a wrong period says so and links to Stats.
13. A real PDF is one A4 page, with and without visits, for 7, 30, 90 and 366 days, and is readable in greyscale.
14. The Stats page's other tests pass unchanged, and `/reports` is untouched.
15. The lint, type checks, tests and build of `admin/` and `api/` pass, with `check:bundle` and both snapshots up to date.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 6 | `api/tests/usage/test_summary.py` |
| 7 to 12 | `admin/src/pages/SummaryPage.test.tsx` and `admin/src/stats/summary/*.test.ts` |
| 13 | Printed from Chrome against a local stack with sample counts, then measured and looked at |
| 14, 15 | In `api/`: `ruff format --check .`, `ruff check .`, `mypy`, `python -m combo_api.openapi --check`, `pytest`. In `admin/`: `npm run api:types:check`, `npm run lint`, `npm test`, `npm run build`, `npm run check:bundle` |

## Open questions

None.

## Implementation notes

No deviations. Details settled while building:

- Typed numbers may be short ("1.3k"). Such numbers are rounded, so a list is refused only when it adds up to over 5% more than the total.
- Over 120 days the chart is by week, as on the Stats page, and says how many days its last bar has.

| Criterion | Covered by |
| --- | --- |
| 1 | `api/tests/usage/test_summary.py`: `test_only_an_admin`, `test_the_periods_it_takes`; `api/tests/combos/test_guard.py` |
| 2 | `test_exactly_the_period`, `test_the_lists_and_the_library` |
| 3 | `test_nothing_counted_yet`, `test_what_it_is_compared_with`, `test_the_stats_page_knows_when_counting_began` |
| 4 | `test_what_it_is_compared_with`, `test_a_quiet_period_before_is_still_one` |
| 5 | `test_the_days_marks`, `test_days_before_counting_are_not_unfinished` |
| 6 | `test_the_lists_and_the_library` |
| 7 | `admin/src/pages/SummaryPage.test.tsx:27`, `:41`; `admin/src/stats/summary/period.test.ts` |
| 8 | `SummaryPage.test.tsx:58`, `:68` |
| 9 | `SummaryPage.test.tsx:75`, `:113`; `admin/src/stats/summary/visits.test.ts` |
| 10 | `SummaryPage.test.tsx:113`, `:148`, `:160` |
| 11 | `SummaryPage.test.tsx:169`, `:180`, `:188`, `:197`, `:207`, `:216` |
| 12 | `SummaryPage.test.tsx:226`, `:244`, `:252` |
| 13 | Printed by Chrome from the built dashboard against a local stack: 30 days with visits, and 7, 30, 90 and 366 days without, are one A4 page each with nothing cut off; the totals equal the database's; the 30 days read well in greyscale |
| 14 | `admin/src/pages/StatsPage.test.tsx` and `ReportsPage.test.tsx`, unchanged |
| 15 | `api/`: 788 tests pass and 4 are skipped, which need the packages of `deploy/`. `admin/`: 550 tests pass. `website/`, which only gets the new API types: 783 tests pass. Lint, type checks, the API snapshot and the types made from it, the build and `check:bundle` pass |

Not checked: browsers other than Chrome.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
