# 036: Redesign "Let's talk"

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website
**Branch:** 036-lets-talk-redesign

## Summary

The home page ends with three email cards, each showing its own address. This replaces them with a partnership banner and two rows, Submit a Combo and Report a Bug, which lead nowhere until each gets its own form. Partnership is the only one that uses email, and no address is written in the section. The Terms and the Privacy Policy change to match.

## Goals and non-goals

**Goals**

- One clear call to action, for partnerships, that reaches `contact@combo.skin` without showing the address.
- Submit a Combo and Report a Bug stay visible in their final look, and can each take a form later without another redesign.
- The Terms and the Privacy Policy name only addresses that are still in use.

**Non-goals**

- The two forms, and where they send their data. Each is its own spec.
- Setting up or testing the mailbox.
- Changing the privacy contact in `website/src/legal/operator.ts`.
- Changing spec 023 or the finished Going live steps in `deploy/README.md`, which name the old addresses. Both are records.

## Context

- `website/src/pages/Home.tsx`: the `contactOptions` array (Report a Bug, Submit a Combo, Partnership, each with an icon, a line and an address) and the last `<section>`, headed "Have feedback? Let's talk", which renders each as a `mailto:` card with the address at the bottom. The cards are mostly empty on desktop, and Partnership's address sits higher than the other two, as its line is shorter.
- `website/src/components/PlaygroundSection.tsx`: a home section in its own component, labelled by its heading. Its `PRIMARY` and `SECONDARY` classes are the site's button looks.
- `website/src/components/Hero.tsx`: the "Browse by" links, whose arrow tile turns green on hover and keyboard focus.
- `website/src/index.css`: no focus ring anywhere. A control the keyboard focuses shows its hover look (`focusLook.test.ts`).
- `website/src/legal/terms.ts`: names `bugs@`, `combos@` and `partners@combo.skin` in "What you can do here", "Fair use of the site" (security reports) and "Combo ideas you send us".
- `website/src/legal/privacy.ts`: "When you email us" names `bugs@`, `combos@`, `partners@` and the privacy contact.
- `website/src/legal/updated.json`, `legal.test.ts` and `fixtures/`: each text needs a version with its date and SHA-256, and is compared with its approved wording.
- `website/src/pages/legal/LegalPages.test.tsx`: expects "24 November 2026" as both texts' date.
- No test covers the home page's last section. Copying to the clipboard is new to the website; the site's `Permissions-Policy` doesn't restrict it.

## Requirements

- R1. The home page's last section is headed "Want to work together? Let's talk" and says "We're looking for skin marketplaces and CS2 creators to work with."
- R2. "Email us" is a link that opens the visitor's mail app with a message to `contact@combo.skin`.
- R3. "Copy address" copies `contact@combo.skin`. The button then says "Copied" for 2 seconds, on a grey fill. If the browser refuses or has no clipboard, it says "Couldn't copy" for the same time. Either result is announced to screen readers. The change of label doesn't move anything on the page.
- R4. Under the banner are two rows: "Submit a Combo", "Got a great pair? We'd love to feature it.", and "Report a Bug", "Found something broken? Let us know." Each has an arrow. Neither is a link or a button or takes keyboard focus, and a click does nothing. Under the pointer a row shows the hover look of the hero's "Browse by" links.
- R5. No email address is written in the section's visible text.
- R6. The section works from 390 to 1440 px wide: nothing overflows or overlaps, and "Want to work together?" is on one line from 768 px. The rows are side by side from 1280 px and stacked below.
- R7. Keyboard focus shows each button's hover look. The only thing that moves is a row's arrow, 3 px under the pointer, and it stays still with reduced motion.
- R8. The Terms read as in Design, Legal texts: partnership email goes to `contact@combo.skin`, security reports go to `contact@combo.skin`, and "Combo ideas you send us" keeps its rules but names no address.
- R9. The Privacy Policy's "When you email us" names `contact@combo.skin` and the privacy contact only.
- R10. Both texts have a new version, dated the day of the change. The earlier versions stay in `updated.json`.
- R11. `bugs@`, `combos@` and `partners@` appear nowhere under `website/`.

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| The section's look (owner's choice) | A full-width banner in the site's green highlight (a 10% accent fill with a solid accent bar on the right), with the two rows under it | Three picture cards: the biggest one would do nothing until its form exists. Three equal rows beside the heading: quieter, and partnerships don't stand out. One panel with a topic switch: two of its three topics would open on "not open yet" |
| The two rows before their forms (owner's choice) | In their final look, with arrows, and nothing behind them. They stay plain text in the page's code, so the keyboard and screen readers don't meet a control that does nothing | Dimmed and marked "Soon": the first version of this spec, dropped by the owner after seeing it built. Hiding them: visitors wouldn't learn that they are coming |
| Taking a form later | A row becomes a link or a button, with the same look. Each form's spec does that | Links to pages that don't exist yet: they would show "not found" |
| Reaching the address without writing it | A `mailto:` link labelled "Email us", and "Copy address" for visitors without a mail app | Only the link: it does nothing visible without a mail app. Hiding the address from the page's source too: the Terms name it, so there is nothing to protect |
| "Copy address" feedback | The button's own label, with room kept for the longest one, and a polite live region | A toast: the site has none |
| Where the address lives | `website/src/contact.ts`, one constant used by the section and both legal texts | A field in `operator.ts`: that file is the legal operator and the privacy contact, and it stays as it is |
| The code | `website/src/components/TalkSection.tsx`, as `PlaygroundSection` does; `Home.tsx` only renders it | Keeping it in `Home.tsx`: the copy button has state of its own |
| Security reports (owner's choice) | `contact@combo.skin` | The privacy contact: it would mix reports with rights requests, which have a one-month deadline. GitHub's private reporting: it needs a GitHub account |
| Combo ideas (owner's choice) | The rules stay and no address is named until the form exists | `contact@` for now: combos would go by email again. Removing the section: an idea sent anyway would have no rules |
| A notice on the site about the new Terms | None. Only contact addresses change, not anyone's rights or duties | A 30-day notice: the Terms promise one for changes that matter to the visitor |

### Layout

| Width | Banner | Rows |
| --- | --- | --- |
| Below 768 px | Heading on three lines, text, then both buttons | Stacked, without icons |
| 768 to 1279 px | Heading on two lines, text, then both buttons | Stacked, with icons |
| From 1280 px | Heading on two lines; the buttons at the right, level with the text | Side by side |

### Legal texts

Terms, "What you can do here", the email item:

> Email us: about working together (contact@combo.skin), or about privacy, these terms or a complaint (privacy@combo.skin).

Terms, "Fair use of the site", the last paragraph:

> If you find a security problem, tell us at contact@combo.skin. We're grateful for reports and won't pursue anyone who reports in good faith and doesn't harm the site or its visitors.

Terms, "Combo ideas you send us", the first paragraph. In the last one, "reply to every email" becomes "reply to every message":

> A pairing of two skins is an idea, and ideas belong to no one: someone else may suggest the same pair, and we may already have it.

Privacy Policy, "When you email us", the first paragraph:

> If you write to contact@combo.skin or privacy@combo.skin, we receive your email address, your name if you include it, your message and anything you attach.

The rest of that section stays: it still holds for anyone who writes, or has written, about a bug or a combo. "No forms" in "In short" stays true until the first form, whose spec changes it.

## API / data model

None. `updated.json` gains one version for each text.

## Security

- S1. The section sends nothing by itself: no request, no new host in the CSP, no storage.
- S2. The clipboard is only written, only on a click, and only with the contact address.
- S3. The Terms keep naming a place for security reports.

## Acceptance criteria

1. The home page has a region named "Want to work together? Let's talk" with the text of R1 and an "Email us" link to `mailto:contact@combo.skin`.
2. "Copy address" writes `contact@combo.skin` to the clipboard, says "Copied", announces it, and says "Copy address" again after 2 seconds.
3. With a clipboard that refuses, or none, the button says "Couldn't copy", then "Copy address" again after 2 seconds.
4. The region has "Submit a Combo" and "Report a Bug" with their lines and an arrow each, and its only link and button are "Email us" and "Copy address".
5. The region's text contains no "@".
6. Both legal texts equal their updated fixtures, which differ from the previous ones only as in Legal texts.
7. `updated.json` keeps both first versions and adds one for each text whose hash matches. Both pages show the new date.
8. No file under `website/` names `bugs@`, `combos@` or `partners@`.
9. At 390, 768, 1024, 1280 and 1440 px the page has no horizontal scroll, the layout is as in Layout, and pressing "Copy address" moves nothing.
10. With the keyboard, Tab goes from "Email us" to "Copy address" and then to the footer, and each shows its hover look.
11. With reduced motion, the section looks the same and nothing in it moves, also under the pointer.
12. `npm run lint`, `npm test` and `npm run build` pass in `website/`, and the build has no `data:` images or fonts.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 5 | `website/src/components/TalkSection.test.tsx`, on the whole home page |
| 6, 7 | `website/src/legal/legal.test.ts` and `website/src/pages/legal/LegalPages.test.tsx`; the fixtures' diff |
| 8 | A test in `legal.test.ts` over both texts, and `git grep -nE '(bugs\|combos\|partners)@' -- website` finds nothing |
| 9, 10, 11 | In a browser, at the five widths |
| 12 | `npm run lint`, `npm test`, `npm run build` in `website/`, with the build checks of `.github/workflows/website.yml` |

## Open questions

None.

## Implementation notes

| Criterion | Covered by |
| --- | --- |
| 1 | `TalkSection.test.tsx:20` |
| 2 | `TalkSection.test.tsx:56`, and `:75` for a second click |
| 3 | `TalkSection.test.tsx:87`, with a clipboard that refuses and with none |
| 4 | `TalkSection.test.tsx:26` |
| 5 | `TalkSection.test.tsx:43` |
| 6 | `legal.test.ts:51`, and the fixtures' diff: five changed lines, as in Legal texts |
| 7 | `legal.test.ts:92` and `:96`; `LegalPages.test.tsx:38` |
| 8 | `legal.test.ts:56`; the search finds nothing |
| 9 | The built site in Chrome at 390, 768, 1024, 1280 and 1440 px, and at 375 px |
| 10 | The same, with the Tab key |
| 11 | The same five widths with reduced motion: no animation runs, a click moves nothing, and a row's arrow stays still under the pointer |
| 12 | Lint, 569 tests and the build pass; the workflow's build checks find nothing |

Notes:

- On phones the two buttons have less padding, as "Copy address" keeps room for "Couldn't copy": they share one line from 375 px, and wrap onto two on a narrower phone.
- Changed on 12 December 2026, after the owner saw the built section: arrows instead of "Soon" (R4 and R7, Design, criteria 4 and 11), and a grey fill while "Copy address" shows its result (R3).
- The owner also asked for the title in the hero title's exact size, line height and letter spacing at every width, and for a circled plus on Submit a Combo, to match Report a Bug's icon.
- Outside this spec, at the owner's request: in About Us, the label (24 to 28 px), its icon (20 to 24 px) and the text beside it (16 to 17 px) are larger. The title's lines have the phone's spacing at every width, so its highlight no longer touches the line below, and the roadmap no longer lists "live inspects", which the 3D view already does.
- `Search.test.tsx` found the search results as the last list on the page. The section's rows are a list too, so it now looks inside the header.
- The new legal versions are dated 12 December 2026. If they go live on another day, change the date in `updated.json` and in `LegalPages.test.tsx`; the hashes stay.

Follow-ups, for the specs of the two forms: make the row a link or a button (Design, Taking a form later), say in the Terms how to send a combo, and change "no forms" in the Privacy Policy's "In short".

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
