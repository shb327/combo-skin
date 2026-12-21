# 022: Link previews and search

**Status:** Implemented
<!-- Lifecycle: Draft → Approved → Implemented → Audited -->

**Section:** website (with the publish command in deploy)
**Branch:** 022-link-previews

## Summary

Every route of the published site gets its own HTML file, with its own title, description and link-preview image. A link shared on Discord, Telegram and similar apps shows the page's preview, and search engines can read each page's content. The site gets a 404 page, a sitemap and `robots.txt`.

This spec is Part B of the draft of spec 021. It moved here unchanged when the owner approved that draft and its split on 22 November. Spec 021 keeps the publish pipeline.

## Goals and non-goals

**Goals**

- A real HTML page per route, with its title, description, canonical URL and Open Graph and Twitter tags.
- A preview image per combos page that changes whenever its screenshot changes.
- Titles that stay right after in-app navigation.
- A 404 page with a real 404 status, a sitemap and `robots.txt`.

**Non-goals**

- Per-combo pages. A combo stays `?3d=<id>` on its finish page (spec 021, Design, Per-combo pages). They come later with a share control.
- Server rendering or hydrating the React app (Design). JSON-LD was a non-goal too, until the search pass (Implementation notes, 12).
- Everything spec 021 owns: the publish command, data files, images, headers, credentials, backups and runbooks. Its non-goals apply here too.

## Context

- Spec 021 (Approved) deploys the website with its data files (`/data/combo-counts.json` and `/data/<kind>/<type>/<finish>.json`) from one commit, uploads images to `img.combo.skin`, and generates `_headers`. Until this spec, the site has no `404.html`, so Pages answers every path with `index.html` (spec 021, Design, Routing).
- `website/src/App.tsx` has the routes `/`, `/gloves`, `/gloves/:gloveId`, `/gloves/:itemId/:finishId/combos`, and the same for knives, with no catch-all. No page sets `document.title`, and `index.html` has one title for every page.
- `website/src/components/comboText.ts` holds the card wording (pattern seeds with the group name, floats). `src/data/catalog.json` holds 8 glove types with 94 finishes and 20 knife types with 576 finishes.
- The site's CSP (spec 021, R18) allows no inline script and `style-src 'self'`.
- The coming-soon page has a 1200 × 630 `og.jpg` made from an HTML source with Chrome.

## Requirements

- R1. Every route has its own HTML file in the deploy: `index.html`, `gloves.html`, `knives.html`, `gloves/<type>.html` (8), `knives/<type>.html` (20), and `gloves/<type>/<finish>/combos.html` (94) and the knife ones (576). That is 701 pages for today's catalog, made from the built `index.html` by a website script (`npm run prerender`) that the publish command runs. Pages serves each at its path with no trailing slash and no redirect.
- R2. Each page has its own `<title>`, `<meta name="description">`, `<link rel="canonical">` on the site origin, and Open Graph and Twitter tags (`og:site_name`, `og:type`, `og:title`, `og:description`, `og:url`, `og:image` with its width, height and type, `twitter:card`). A combos page with combos uses a 1280 × 720 JPEG made from its best-rated combo's 1920 version, at `https://img.combo.skin/og/<combo id>/<version id>.jpg`, so a changed screenshot always gets a new preview URL. The publish command makes and uploads it like the other images (spec 021, R15). A combos page without combos uses the finish's picture copy with `twitter:card` `summary`. Other pages use a site preview image (`/og.jpg`, 1200 × 630, made like the coming-soon page's, without "coming soon").
- R3. Inside `#root` each page holds plain HTML of its content until the app replaces it: the heading, the count line, and on combos pages each combo's other item, rating, pattern and float text and description, with links to the type and kind pages. All text from data (names, descriptions, pattern group names) is escaped. The page has no inline script or style.
- R4. The app sets `document.title` on every route with the same function the prerender uses, so titles match after in-app navigation.
- R5. A catch-all route shows "Page not found" with links to home, gloves and knives. `404.html` (with `noindex`) is in the deploy, so unknown paths answer 404.
- R6. Combos pages without combos, and `404.html`, carry `<meta name="robots" content="noindex">`.
- R7. `/sitemap.xml` lists home, `/gloves`, `/knives`, every type page and every combos page with combos, on the site origin. `/robots.txt` allows everything and names the sitemap (it kept crawlers out of `/data/` until 21 December; Implementation notes, 19).

## Design

| Decision | Chosen | Alternatives rejected, and why |
| --- | --- | --- |
| Per-combo pages (owner's choice, spec 021) | Finish pages only. A shared `?3d=<id>` link shows its finish's preview with the best combo | `/combos/<id>` pages: visitors have no way to get those links yet; they need a share control first |
| Route files | `<path>.html`, which Pages serves at `<path>` without a redirect | `<path>/index.html`: Pages redirects `<path>` to `<path>/`, which changes every URL the site has |
| Page content for crawlers | Plain HTML inside `#root`, replaced when the app mounts. No hydration | Server rendering the React app at publish time: the app touches `window`, Swiper and WebGL checks at import; a large change for content crawlers mostly read from the tags. JSON-LD: needs an inline script, so a CSP hash (wrong: a JSON-LD block never runs, so the CSP doesn't apply; added in Implementation notes, 12) |
| Preview image format | JPEG 1280 × 720 from the watermarked 1920 version, keyed by combo and version | The WebP versions directly: some apps still don't show WebP previews. A 1200 × 630 crop: it can cut the watermark |
| Titles | Home "Combo Skin: CS2 knife and glove combos"; combos pages "`<type> \| <finish>`: `<n>` knife combos – Combo Skin" (or glove combos); type and kind pages "`<type>` finishes – Combo Skin" and "Gloves – Combo Skin"; a description under 160 characters naming the best-rated pairings. One TypeScript function used by the app and the prerender | Titles in the publish command's Python: two copies of the wording |
| Where the prerender lives | A website script in TypeScript, sharing the title function and `comboText.ts` with the app, run by the publish command after the build with the data folder as input | Python in `deploy/`: the wording would drift from the cards |
| Not-found pages | The app's catch-all route, with `404.html` made from `index.html` like the other pages | A separate static page: a second look to keep in step |

**Limits:** about 1,425 files per deploy with these pages, of Pages' 20,000. About 0.1 GB of preview JPEGs at 2,000 combos (spec 021, Free-tier limits).

## API / data model

No API changes. New public bucket keys: `og/<combo id>/<version id>.jpg`, `Content-Type: image/jpeg`, `Cache-Control: public, max-age=31536000, immutable`, pruned with the other images (spec 021, R17).

## Security

- S1. Text from data is escaped wherever the prerender writes it: titles, meta tags and body (R3).
- S2. Pages hold no inline script or `style` attribute, so spec 021's CSP stays as it is.
- S3. `noindex` stays on every `pages.dev` address (spec 021, R20).

## Acceptance criteria

1. `npm run prerender` (Vitest on a small catalog and data): one file per route at the paths of R1, each with the title, description, canonical and Open Graph tags of R2 and the content of R3; for today's catalog it writes 701 pages.
2. A description `<script>alert(1)</script>` and a group name `A "&" <B>` appear escaped in the title, meta tags and body; no page has an inline script or `style` attribute.
3. A combos page with combos has `og:image` `https://img.combo.skin/og/<id>/<version>.jpg` with width 1280 and height 720, and the publish uploads that JPEG; a new screenshot version gives a new URL; a page without combos uses the finish's picture, `twitter:card` `summary`, and `noindex`.
4. In-app navigation sets `document.title` to the prerendered title of the route (Vitest).
5. An unknown path renders "Page not found" (Vitest); on the preview URL, `curl -sI` of an unknown path gives 404 and of `/gloves/specialist` gives 200 with no redirect.
6. `sitemap.xml` is valid XML listing exactly the pages of R7; `robots.txt` allows everything and names the sitemap (Implementation notes, 19).
7. Manual: a combos page URL on the preview address, pasted in a private Discord and a private Telegram chat, shows the page's title, description and screenshot.

## Test plan

| Criterion | How it is checked |
| --- | --- |
| 1 to 6 | Vitest in `website/` (pytest in `deploy/` for the JPEG upload in 3); `curl -sI` on the preview URL for 5 |
| 7 | Manual, in Discord and Telegram |

Commands:

```bash
cd website && npm ci && npm run api:types:check && npm run lint && npm test && npm run build
cd deploy && uv sync --locked && uv run ruff check && uv run ruff format --check && uv run mypy && uv run pytest
gitleaks git --no-banner --redact
```

## Open questions

None. The owner approved this part with the rest of spec 021's draft on 22 November.

## Implementation notes

### Criteria and tests

Website tests are in `website/src/meta/` and run with `npm test`; deploy tests are `deploy/tests/<file>::<test>`, run with `uv run pytest` in `deploy/`.

| # | Covered by |
| --- | --- |
| 1 | `prerender.test.ts:215` (a file at every path of R1, plus `404.html`, the sitemap and `robots.txt`), `:222` (today's catalog: 701 route pages of R1, and the three documents), `:242` (title, description, canonical, Open Graph and Twitter tags), `:265` (the titles of Design), `:285` and `:299` (best-rated pairings, under 160 characters), `:314`, `:337` and `:360` (the content in `#root`), `:373` to `:388` (the rest of the page kept; a bad page or manifest stops it). `test_previews.py`: `test_the_publish_prerenders_the_site_folder_it_deploys` (after the build, on the folder that is deployed), `test_a_failing_prerender_stops_the_publish_before_any_upload`. On today's live data the real build writes 705 HTML files (Deviations, 2). |
| 2 | `prerender.test.ts:418` (`<script>alert(1)</script>` and `A "&" <B>` escaped in the title, meta tags and body), `:441` (no inline script, `<style>` or `style` attribute); `test_limits.py::test_a_page_with_an_inline_script_or_style_fails` (the site check refuses one, for both paths) |
| 3 | `prerender.test.ts:457` (`og:image` on the image host, 1280 × 720 JPEG), `:472` (a new version is a new URL), `:490` (no combos: the finish's picture, `summary`, `noindex`), `:481`, `:502` and `:510` (the site image otherwise). `test_previews.py`: `test_the_publish_uploads_a_preview_of_each_finish_s_best_combo` (made from that combo's 1920 version, `image/jpeg`, immutable, recorded in the manifest and in the state), `test_a_preview_already_uploaded_is_not_made_again`, `test_a_new_screenshot_version_gets_a_new_preview_url`, `test_the_best_rated_combo_with_a_screenshot_gives_the_preview`, `test_a_preview_jpeg_is_1280_by_720_whatever_the_source`, `test_a_screenshot_missing_locally_stops_the_publish_before_deploying`, `test_a_page_naming_a_preview_the_publish_does_not_upload_stops_it`, `test_a_page_naming_a_catalog_copy_that_is_nowhere_stops_the_publish`, `test_previews_are_pruned_like_the_other_images`; `test_images.py::test_prune_now_deletes_exactly_one_combo_and_prints_the_cache_note` and the merge deploy tests of Deviations, 1 |
| 4 | `titles.test.tsx:39` (every route's `document.title` equals the prerendered title, after in-app navigation too), `:67` (the count once the combos have loaded), `:76` |
| 5 | `titles.test.tsx:83` ("Page not found" with links home, to gloves and to knives); `prerender.test.ts:519` (`404.html` with `noindex`). The `curl -sI` check on the preview address is not done yet (Follow-ups). |
| 6 | `prerender.test.ts:534` (valid XML, exactly the pages of R7 and the documents), `:560` (`robots.txt`) |
| 7 | Manual, not done yet (Follow-ups) |
| S1 | Criterion 2 |
| S2 | Criterion 2 |
| S3 | `test_headers.py::test_the_golden_file_holds_r18_to_r20_exactly`: the `_headers` rules are unchanged and cover every file on `pages.dev`, the new pages included |

### Deviations

1. **The manifest's `previews` map, with `/og.jpg` as the fallback (29 November).** Spec 026 came after this spec: a merge to `main` deploys the code on the last publish's data and never touches the image bucket. A prerender that worked out each page's preview from the data alone could, in a merge deploy, name a JPEG no publish had uploaded. So `publish` records in `data/manifest.json`, as `previews`, the JPEG it makes and uploads for each finish's data file (`"data/gloves/specialist/mogul.json": "og/<combo id>/<version id>.jpg"`), and the prerender names those and no other. A merge deploy keeps the map (less the files the commit's catalog drops). A manifest without one (all data published before this code, today's live data among it) reads as empty, so every combos page uses the site's `/og.jpg`. Neither path can deploy a page whose `og:image` isn't in the bucket. `publish` stops before any upload if a page names an image it neither uploads nor finds in the bucket. `deploy-code build` checks each preview the pages name with a `HEAD` on the image host (one missing needs a publish), and stops if a page names a catalog copy that isn't there. A combos page with combos and no recorded preview uses `/og.jpg`, `summary_large_image`, which R2 does not cover. Tests: `test_previews.py`: `test_a_merge_deploy_names_the_previews_the_live_publish_uploaded`, `test_a_merge_deploy_on_data_published_before_previews_uses_the_site_image`, `test_a_merge_deploy_stops_if_a_recorded_preview_is_gone`, `test_a_merge_deploy_stops_if_a_page_names_a_catalog_copy_that_is_not_uploaded`, `test_a_merge_deploy_tells_the_prerender_which_catalog_copies_are_missing`, `test_a_manifest_without_previews_reads_as_none`, `test_a_manifest_keeps_its_previews_through_a_merge_deploy`, `test_a_bad_preview_in_a_manifest_is_refused`; `test_deploy_build.py::test_a_missing_link_preview_image_needs_a_publish`; `prerender.test.ts:481`.
2. **The legal pages, and the page count.** Spec 023 came after this spec, with `/terms`, `/privacy` and `/credits`. They are prerendered like the other routes: their own title ("Terms of Usage – Combo Skin" and so on), description, canonical, the site image, and the document's full text in `#root`. They are listed in `sitemap.xml`, which R7 does not name. So the prerender writes R1's 701 route pages, the three documents and `404.html`: 705 HTML files. On today's live data (29 November) that is 670 combos pages, 603 of them with combos, and the sitemap lists 637 URLs (home, 2 kind pages, 28 type pages, 603 combos pages and the 3 documents). A deploy holds 1,492 files (Limits says about 1,425).
3. **The best-rated combo with a screenshot.** A finish's preview is made from its best-rated combo that has a 1920 version on the image host (the first listed of equal ratings, as the site shows them). If the best-rated one has none, the next one gives it. A finish where none has one gets no preview, and its page uses `/og.jpg`.
4. **The finish's picture is our catalog copy on the image host**, `catalog/<hash>.png`, named as `image/png`, 512 × 384 (every one of the 670 finish copies is that size, checked 29 November). A copy that is neither in the bucket nor in the local one, so the site shows the game's picture, gives that page `/og.jpg` instead. The page still has `noindex`.
5. **Titles while a combos page loads.** Until its combos have loaded, a combos page's `document.title` has no count ("Specialist Gloves | Mogul – Combo Skin"). Once they have, it is the prerendered title. A type or finish the catalog does not know shows the not-found page and its title.
6. **`404.html` has no canonical and no `og:url`**, since it answers many addresses.
7. **Pillow** is a new runtime dependency of `deploy/`, for the JPEGs, added with the owner's go-ahead.
8. **Image commands.** `prune-images --now <combo id>` deletes the combo's previews with its screenshots. `--verify-images` skips `og/`, since previews are made by the publish, not copied from the local bucket.

### Search pass (20 December)

The owner's picks from a search audit, aimed at people who search for one finish's combos ("vice gloves combos", "m9 tiger tooth combos"), in Google Images first. Website tests are in `website/src/meta/` unless named otherwise.

9. **Titles and descriptions name the item as people search it, with "CS2".** One function still gives every title (`titles.ts`), so the app's tab titles change too. A title has no " | ", which search engines read as the start of the site's name: "M9 Bayonet Tiger Tooth: 4 CS2 glove combos – Combo Skin", "Karambit: CS2 glove combos by finish – Combo Skin", "CS2 gloves: knife combos by glove type – Combo Skin", "Combo Skin: CS2 knife and glove combos with screenshots". With the longest names, the item and "CS2 … combos" stay within the first 60 characters; only the site's name may be cut. Descriptions start the same way ("4 CS2 glove combos for the M9 Bayonet Tiger Tooth, with screenshots. Best rated: …"), still under 160 characters. Tests: `prerender.test.ts` (titling and description tests), `titles.test.tsx`.
10. **Each combo's screenshot is a real `<img>` in its combos page's HTML**, as the app's card shows it: the same `src` (the middle version), `srcset`, `sizes`, width and height (`components/comboPicture.ts`, shared), its alt text, `decoding="async"` and `referrerpolicy="no-referrer"`. The first card's loads at once with `fetchpriority="high"`, in the HTML and in the app; the others are lazy. A screenshot off the image host gets no picture, as in the app. A rule in `index.css` keeps the prerendered pictures out of sight until the app replaces them, so the page doesn't show a bare full-width picture first: the first still downloads and the app's first card takes it from the cache, and a hidden lazy one never loads. Tests: `prerender.test.ts` ("shows each combo's screenshot…", "shows no picture for a screenshot off the image host…"), `prerenderedText.test.tsx` (the rule), `Combos.test.tsx` ("loads the first card's screenshot at once…").
11. **A combos page reads as a short answer**, in the HTML and on the page: under the heading, one sentence from the data alone, "4 CS2 glove combos for the M9 Bayonet Tiger Tooth, best rated first." ("1 CS2 glove combo for the …" for one), in place of "4 combos" (`comboSummary` in `comboText.ts`). The best-rated pairings are named in the description only (item 9). In the HTML a card's score reads "Score: 8.63 of 10", and only the conditions that say something are listed: "Any" and "None" are left out. A screenshot's alt text names the page's own item first, without the " | ": "M9 Bayonet Tiger Tooth with Driver Gloves Overtake, CS2 combo" (`comboAlt`). Tests: `prerender.test.ts`, `prerenderedText.test.tsx` (the page shows each line of its HTML), `Combos.test.tsx`.
12. **Structured data (JSON-LD), in the head**, which the app never replaces: `WebSite` on home (name, `alternateName` "combo.skin", url); a `BreadcrumbList` on kind, type and combos pages (Combo Skin › Knives › M9 Bayonet › Tiger Tooth); on a combos page with pictures, an `ItemList` of `ImageObject`s, best rated first (the 1920 version, its size, the names, the alt text as caption, `creditText` "Combo Skin"). No `Review`, `AggregateRating` or `Product`, and no licence fields. Noindex pages, `404.html` and the documents have none. A block's JSON writes `<`, `>`, `&` and the two line separators as `\u` escapes. A JSON-LD block never runs, so the CSP needs no change; the site check of the publish and the merge deploy (`deploy/src/combo_publish/site.py`) now lets a `type="application/ld+json"` script through and still refuses any other inline script. Checked on the built HTML with the Schema.org validator (no errors or warnings) and Google's Rich Results Test (Breadcrumbs and Image Metadata valid; its only notes are the optional licence fields). Tests: `prerender.test.ts` ("prerender: structured data", "writes no inline script and no style…"), `deploy/tests/test_limits.py::test_structured_data_passes`, `::test_a_script_that_is_not_structured_data_still_fails`.
13. **Home's HTML holds the page's own words** in its order (the hero, the playground's teaser, About, Let's talk), from `components/homeText.ts`, and nothing the page doesn't show; before, it had only the heading, a count and the playground's teaser. Every combos page is still three clicks from home (home, kind, type). Tests: `prerender.test.ts`, `prerenderedText.test.tsx`.
14. **A combo card's heading links to the paired finish's combos page** in the app as in the HTML, when the catalog knows that finish; its hover look, the accent colour, is also its focus look. The HTML's link line under each kind, type and combos page is a breadcrumb that matches the JSON-LD. Tests: `Combos.test.tsx` ("links each card's heading…", "opens the paired finish's page…"), `prerender.test.ts`.
15. **The sitemap lists each combos page's screenshots** as image entries (the 1920 version; a screenshot is listed under both of its pages, about 4,200 entries on today's data, about 0.5 MB), and home comes first, as its comment always said. Indexable pages carry `<meta name="robots" content="max-image-preview:large">`; noindex pages keep `noindex`. Tests: `prerender.test.ts` (sitemap tests, `robots` in the head tests).
16. **Left out, by the owner's choice:** `lastmod` (the public data has no per-page date, and the manifest's `exported_at` moves on every publish) and descriptive image file names (a publish change for little weight).
17. **PageSpeed Insights, mobile, on the live site before this pass** (20 December): home performance 97 (LCP 2.6 s, CLS 0.001), `/knives/m9-bayonet` 95 (LCP 2.8 s, CLS 0.038), `/knives/m9-bayonet/tiger-tooth/combos` 75 (LCP 3.3 s, CLS 0.351). Accessibility 100, 98 (heading order) and 93 (contrast); best practices and SEO 100. Reported, not chased, except the combos page's layout shift (item 18).
18. **A combos page keeps its room while its combos load.** The shift was the footer: on screen under "Loading combos…", then pushed off it by the cards, while the line under the heading moved the heading up. While loading, the page is now at least a screen tall (`min-h-svh`), so the footer starts below the screen, and an invisible, `aria-hidden` line of the same size holds the summary line's place. The loaded page is unchanged. Measured on a slow phone (412 × 823, slow 4G, 4× slower CPU) on `/knives/m9-bayonet/tiger-tooth/combos`: 0.364 before and 0 after, on a first load and coming from the type page. Test: `Combos.test.tsx` ("keeps the line's room and a screen's height while loading").
19. **`robots.txt` no longer keeps crawlers out of `/data/`** (21 December; changes R7 and criterion 6). A search engine that runs the app reads the page the app draws, not the prerendered HTML it replaces, and the app reads its combos from `/data/`: with those files blocked, the live M9 Bayonet Tiger Tooth page showed "Combos could not be loaded.", with no cards or pictures. `robots.txt` now allows everything, and `/data/*` answers with `X-Robots-Tag: noindex`, so the files can be read but don't show up in results. Tests: `prerender.test.ts` ("lets crawlers in everywhere…"), `deploy/tests/test_headers.py`.

### Follow-ups

- **Criteria 5 and 7 need the preview address.** After `publish --preview`: `curl -sI` of an unknown path gives 404, and of `/gloves/specialist` gives 200 with no `Location`. Then a combos page URL on the preview address, pasted in a private Discord and a private Telegram chat, shows its title, description and screenshot.
- **The site image is on the site origin.** Every page that uses it names `<site origin>/og.jpg`. Until the site's domain is attached to the Pages project, the link previews show whatever that address serves (today the coming-soon page's image). Combos pages with a recorded preview don't depend on it.
- **The first publish of this code** makes about 603 preview JPEGs, one per finish with combos. After it, merge deploys name them and check them with a `HEAD` each.
- **Search Console and Bing Webmaster Tools** (the owner's): submit `https://combo.skin/sitemap.xml`; image results show under Performance, Search type "Image". Turning on Cloudflare's Crawler Hints tells Bing of changed pages.
- **A missing local 1920 version stops the publish**, as a missing screenshot does. It could be made from the image host's copy instead.

## Audit

Filled in by the audit: one line per acceptance criterion (pass or fail, with evidence), the results of lint, tests, build and the secret scan, and a verdict of Pass, Pass with follow-ups, or Fail.
