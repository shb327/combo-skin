# Combo Skin publishing

[![deploy](https://github.com/shb327/combo-skin/actions/workflows/deploy.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/deploy.yml)

The live site has no server. This folder holds the command that publishes it from the back office Mac, the merge deploys that put each merge to `main` live from GitHub Actions on the data already live, the inbox that takes what visitors send from the site's forms, and the nightly database backup. The designs are spec 021 ([`docs/specs/021-serverless-publish.md`](../docs/specs/021-serverless-publish.md)), spec 026 ([`docs/specs/026-deploy-on-merge.md`](../docs/specs/026-deploy-on-merge.md)), spec 038 ([`docs/specs/038-report-a-bug.md`](../docs/specs/038-report-a-bug.md)) and spec 039 ([`docs/specs/039-submit-a-combo.md`](../docs/specs/039-submit-a-combo.md)); why static publishing beat a server is in [`docs/static-publishing.md`](../docs/static-publishing.md).

```text
Mac (never on the internet)                          Cloudflare
  API, public routes ──────> publish ──> data files ─┐
  storage, public bucket ──────────────> new images ─┼─> R2 bucket at img.combo.skin
  origin/main ─> git archive ─> npm run build ───────┴─> Pages project at combo.skin
  PostgreSQL ──> backup ─────────────────────────────> private R2 backup bucket
  API <── collects every 5 minutes ────────────────── inbox Worker and D1 at combo.skin/api/

GitHub Actions, on a merge to main
  live data files (from the site) + the merged commit ─> deploy-code ─> Pages project
```

## Commands

Run from the repository root:

```bash
uv run --project deploy python -m combo_publish <command>
```

| Command | What it does |
| --- | --- |
| `check` | Checks the settings, that the Keychain items exist (never their values), that the local API and image bucket answer, that the running API's public schemas match `origin/main`'s, that `node`, `npm` and the pinned wrangler work, and that wrangler sees the account. Changes nothing. |
| `publish` | Publishes the site to production (What a publish does). |
| `publish --preview` | The same, but stops after the preview deployment and its smoke test. With `--ref <commit>` it builds that commit instead of `origin/main`. |
| `publish --dry-run` | Prints the plan (combos, data files, images to upload and their size, Pages files) and uploads and deploys nothing. Without the image token it says the bucket was not checked. |
| `publish --verify-images` | Also re-checks every image already in the bucket against its local copy (size and ETag) and uploads a differing one again. |
| `status` | How long ago the last good backup was made, with a warning after 36 hours. The live production deployment (id, commit, date, and whether it is a publish or a merge deploy), its data (version, export time and commit, and whether it is your last publish's), any rollback, how many commits it is behind `origin/main`, whether the next merge deploy can go out, and whether the local published combos differ from its data. Changes nothing. |
| `deploy-code build --dry-run` | What a merge deploy of `origin/main` (or `--ref <commit>`) would do: downloads the live data, checks its schema against the commit's, builds and checks the site, and checks its images on the image host. Needs no credential, and writes nothing (Merge deploys). |
| `prune-images` | Deletes public images no production publish has used for 30 days. `--dry-run` lists them. `--now <combo id>` deletes one combo's images at once (Removing content now). |
| `backup` | Dumps the database, keeps it on the Mac and copies it to the backup bucket (Backups). |
| `inbox` | Creates the inbox's tables and deploys its Worker (The inbox). `--dry-run` builds it and changes nothing. `--check` checks that it answers at the site's address and takes what every form sends. |

Only one `publish` or `prune-images` runs at a time; a second one stops and names the one that is running. Images are deleted only by a successful production publish or by `prune-images`. `deploy-code release` runs only in CI (Merge deploys).

## What a publish does

1. Takes the lock, runs `git fetch`, resolves the tip of `origin/main`, and checks that the inbox answers at the site's address and takes what every form sends: without it the site's forms would send nowhere, so it stops. A production publish never takes `--ref`, and the checkout it runs from is not changed: files, branch, index and stash stay as they are.
2. Writes that commit's files to a temporary folder outside the repository with `git archive`.
3. Compares the running API's public schemas (`PublicCombo`, `ComboCounts` and everything they reference, in its `/openapi.json`) with the built commit's `api/openapi.json`, ignoring titles and descriptions. If they differ, it stops and names them: the stack was not rebuilt since a merge changed them. Rebuild it first with `docker compose up -d --wait --build`.
4. Exports the published combos from the local API's public routes: `GET /combo-counts`, then the combos route of each finish with combos. It writes `/data/combo-counts.json` and one `/data/<kind>/<type>/<finish>.json` per finish in the built catalog (`[]` without combos), in exactly the API's shape, with image URLs moved from the local bucket to `https://img.combo.skin`, and `/data/manifest.json`: the data version, when and with which commit the data was exported, the site, image and viewer origins, the SHA-256 of every other data file, and each finish's link-preview image (below). Merge deploys rely on it. A URL anywhere else, or a field the public schema does not list, stops the publish. If a list's length differs from its count (combos edited mid-publish), it exports once more, then stops with "Combos changed while publishing; run it again."
5. Lists the public bucket once, then runs `npm ci` and `npm run build` in the archived `website/`, with the production settings as environment variables (no `.env` file), adds the data files and `_headers`, and runs `npm run prerender` on the folder: one HTML page per route with its title, description and link-preview tags, `404.html`, `sitemap.xml` and `robots.txt` (spec 022). A finish with combos gets a link-preview image, `og/<combo id>/<version id>.jpg`: a 1280 × 720 JPEG of its best-rated combo's 1920 screenshot, recorded in the manifest. Other pages use the site's own `/og.jpg`, and a finish without combos its catalog copy (or `/og.jpg` if the copy is neither in the bucket nor in the local one).
6. Checks the folder against Pages' limits (20,000 files, 25 MiB per file, 100 `_headers` rules, 2,000 characters per header line), every data file against the public schema, that no file holds a local address (`localhost` with a port, `127.0.0.1`, `[::1]`, or the local API or image base), that no page has an inline script or style (the CSP blocks them), and that every image a page names for its link preview is one this publish uploads or the bucket has.
7. Uploads only the images the bucket listing does not have, from the local public bucket, 8 at a time, each with its type and `Cache-Control: public, max-age=31536000, immutable`, comparing each returned ETag with the bytes' MD5. Keys never change for changed content, so a key that is there is up to date. A catalog copy missing locally is skipped (the site shows the game's picture); a missing screenshot stops the publish. Then it makes and uploads the link-preview JPEGs the bucket doesn't have, from the local 1920 versions, the same way.
8. Deploys the folder to the `preview` branch, then smoke-tests that deployment's own URL: `/` and its headers, `/data/combo-counts.json` (it must equal the export), one finish's data file, the manifest, and one screenshot from the image host.
9. Checks the live deployment is still the one it saw at the start. If a merge deploy went live meanwhile, it stops with "A merge deploy went live during this publish; run it again." The uploaded images stay. Then it deploys the same folder to production (`main`). Pages already has every file, so nothing is uploaded again.
10. Records the deployment, the data files and each image's last use in the state folder, and deletes images no production publish has used for 30 days (never one the live deployment uses).
11. Between recording the deployment and pruning, checks that a merge deploy didn't go live over it. If one did (it carries older data), it rolls production back to this publish, deletes that deployment, and says to run the deploy workflow by hand on `main` to put the newer code live.

A failure at any step exits 1 and leaves the live site on its previous deployment.

The output, in order: the commit and where it goes; published combos and finishes with combos; data files written and changed since the last production publish (the manifest is not counted); images referenced, uploaded (count and MB), already there and waiting to be pruned; link-preview images, made and uploaded (count and MB) and already there; Pages files and the preview URL checked; where production is served and the deployment id; how to roll back. Production is served at the site's address once its domain is attached to the Pages project; until then the line names the project's `pages.dev` address and says the site's domain is not attached to this project yet.

### Headers

The command writes the site's `_headers` from the settings: on every response the Content Security Policy (scripts only from the site and Web Analytics, styles and fonts only from the site, images from the site, the image host and the game's host, frames only from the viewer, requests only to the site and Web Analytics' beacon), HSTS (`max-age=31536000`), `nosniff`, `Referrer-Policy`, `Permissions-Policy` and `Cross-Origin-Opener-Policy`; `Cache-Control: immutable` on `/assets/*` and `/fonts/*`; and `X-Robots-Tag: noindex` on `/data/*` and on every `pages.dev` address. `combo.skin`'s pages have no `noindex`. HTML and data files keep Pages' default caching, which revalidates on every load. The expected file is [`tests/golden/_headers`](tests/golden/_headers).

### State

The state folder (`state_dir`, outside the repository) holds `state.json` (the last production deployment and the image keys it uses, each data file's hash, and the date each image key was last used by a production publish) and the lock. No credential is ever in it. If it is lost, the next production publish marks every image in the bucket as used that day, so nothing is pruned because of it, and `prune-images` (without `--now`) refuses to run until a production publish has recorded the live deployment again.

## Settings

Copy [`publish.example.toml`](publish.example.toml) to `deploy/publish.toml` (gitignored) and fill it in. It names the account, the Pages project, the two buckets, the site, image and viewer origins, the local API and bucket, the state and backup folders, the Compose project and the Keychain service names. None of them is a secret. `local_image_base_url` must be the API's `IMAGE_BASE_URL`. The state and backup folders must be outside the repository, so their files can never be committed: a command stops if one is inside.

## Credentials

The command reads its credentials from the macOS login Keychain at run time and from nowhere else: never a `.env` file, a command line or wrangler's own login. Wrangler gets the Pages token only through its own process environment (`CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID` from the settings), with an empty home folder, so its login and config are never read. Nothing the command prints, logs or writes holds a credential, and anything it prints is scrubbed of the values it read.

| Keychain service (default) | Holds | Scope |
| --- | --- | --- |
| `combo-skin-pages` | A Cloudflare API token | Account › Cloudflare Pages › Edit, on the one account only |
| `combo-skin-r2-images` | `<access key id>:<secret access key>` of an R2 token | Object Read & Write, on the public image bucket only |
| `combo-skin-r2-backup` | `<access key id>:<secret access key>` of an R2 token | Object Read & Write, on the backup bucket only |
| `combo-skin-backup-copy` | `<key id>:<key>` of the second copy's service, when it is set up | Write only, on that bucket only |

Add each one by typing it at the prompt, so it is never on a command line or in the shell history:

```bash
security add-generic-password -U -s combo-skin-pages -a combo-skin -w
```

A missing item stops the command with its service name and this command.

## Merge deploys

Every merge to `main` goes live by itself, a few minutes later, on the data the live deployment already serves (spec 026). Combos still change only with a `publish` from the Mac: a merge deploy never adds, edits or removes one, never touches the image bucket, and never reaches the Mac.

### What a run does

The `deploy` workflow ([`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)), on a push to `main` or a run by hand:

1. `check` (this package's checks) and `website` (the website workflow, called) must pass. `gate` reads the switch.
2. `build-site`, with no Cloudflare credential, runs `deploy-code build`:
   - downloads `/data/manifest.json` from the production address and every file it lists, checking each one's SHA-256 (a publish landing mid-download starts it over once);
   - checks that the inbox answers at the site's address and takes what every form sends, and stops if it doesn't;
   - compares the public schemas (`PublicCombo`, `ComboCounts` and what they reference) of the data's export commit with the merged commit's `api/openapi.json`, and stops if they differ;
   - fits the data to the merged catalog: a new finish gets `[]`, an empty finish that left the catalog is dropped, and one with combos stops the run; every other file stays byte for byte;
   - checks anonymously on the image host that every catalog copy is there (one missing is a warning: the site shows the game's picture until the next publish, and that finish's page uses the site's own preview image);
   - checks the data against the merged commit's schema, builds the website with the manifest's origins, adds the same `_headers` a publish would, runs the same prerender, and runs the publish's site checks. The pages name only the link-preview images the data's publish uploaded, as its manifest lists them; on data published before link previews existed, every page uses the site's own `/og.jpg`;
   - checks anonymously that every link-preview image the pages name is there, and that they name no catalog copy that isn't (either stops the run).
3. `deploy-site`, on a fresh machine in the `production` environment, runs `deploy-code release` with the Pages token. It checks on Pages that the live deployment holds the built data and is the newest production deployment (or that the run was started by hand), deploys to `preview`, smoke-tests that deployment, checks nothing went live meanwhile, and deploys to production. If a publish landed during the production deploy, it rolls production back to that publish and deletes its own deployment.
4. `report` adds one summary line when an earlier job stopped without saying why.

A merge deploy's Pages commit message is `Combo Skin <commit> merge deploy, data <data version>`; a publish's is `Combo Skin <commit>`. That is how `status` tells them apart.

### Outcomes

The run summary's first line says what happened. Whatever stops a run leaves production as it was.

| First line | Run | What to do |
| --- | --- | --- |
| `Live: commit …, deployment …, on the data of the publish of …` | green | Nothing. |
| `Not deployed: merge deploys are off (repository variable MERGE_DEPLOY).` | green | Turn it on (below), if you want it on. |
| `Not deployed: a run by hand on another branch builds and checks only; only main deploys.` | green | Nothing: a check of that branch. |
| `Not deployed: already live in …` | green | Nothing: a newer commit, usually from a publish, is live. |
| `Needs a publish from the Mac: …` | red | `publish`. The reason names it: a public schema change, a finish with combos leaving the catalog, missing preview images, no manifest yet, or rolled-back data. |
| `Paused: production is rolled back to deployment …` | red | Run the workflow by hand on `main` to deploy anyway, or `publish`. |
| `Failed: …` | red | Read the reason. "A publish went live during this run; run it again." and "A deployment went live during this run; run it again." mean a re-run is enough. |
| `Failed: The site's forms have nowhere to send to, …` | red | The inbox Worker doesn't answer, or it's older than one of the forms: `inbox --check`, deploy it if needed (The inbox), then run the workflow again. |
| `Not deployed: the website checks failed.` (or another job) | red | Fix `main`. |

GitHub sends its usual email for a failed run.

### Turning it off

The repository variable `MERGE_DEPLOY` is the switch: GitHub › the repository › Settings › Secrets and variables › Actions › Variables. Only `on` lets a push or a run by hand on `main` deploy. Unset, or any other value, nothing is deployed and the run says so. Turning it off needs no code change.

### Rollbacks and merge deploys

A rollback in the dashboard works as before (Rollback). Then:

- Rolled back to an older publish's data: merge deploys stop with "Needs a publish from the Mac" until the next `publish`, or a roll forward.
- Rolled back to a deployment with the same data (bad code from a merge): pushes stop with `Paused:`. Merge the fix, then run the workflow by hand on `main` (Actions › deploy › Run workflow › main), or `publish`.

A `publish` always ends the pause: its deployment becomes the live and the newest one.

### Setup

Once, after spec 026 is merged. Nothing in the repository changes GitHub or Cloudflare settings.

1. `publish` once from the Mac, so the live deployment has a manifest. `status` then shows `Merge deploys: can deploy on this data`.
2. **Cloudflare token for CI.** My Profile › API Tokens › Create Token › Custom token. Permissions: Account › Cloudflare Pages › Edit. Account Resources: Include › the Combo Skin account only. TTL: 12 months. No IP filter (GitHub's runners have no fixed addresses). It is a separate token from the Mac's. Copy it once.
3. **GitHub environment.** The repository › Settings › Environments › New environment `production`. Deployment branches and tags: Selected branches and tags › `main`. No required reviewers. Environment secrets: `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the account id).
4. **Project name.** Settings › Secrets and variables › Actions › Variables › New repository variable `PAGES_PROJECT`: the Pages project's name. It is not a secret (its `pages.dev` address is public), so the run logs show it as it is.
5. **A check.** Actions › deploy › Run workflow, on any branch but `main`: `build-site` passes and `deploy-site` is skipped.
6. **Turn it on.** Settings › Secrets and variables › Actions › Variables › New repository variable `MERGE_DEPLOY` = `on`.
7. **The test run** (spec 026, criteria 22 to 26): a trivial merge goes live by itself; a run by hand on a throwaway branch with a field added to `PublicCombo` stops with "Needs a publish from the Mac"; a dashboard rollback still works, and pauses the next merge; a `publish` after merge deploys succeeds.
8. A calendar reminder before the token expires. When it does, runs stop with `Failed:` and the Pages API's refusal; make a new one and replace the secret.

## The inbox

What visitors send from the site's forms, bug reports and suggested combos, lands in a small Cloudflare Worker with a D1 database, at the site's own address under `/api/` (specs 038 and 039). Nothing reaches the Mac: its API asks the Worker for what is new every 5 minutes while it runs, saves it in PostgreSQL, and then has the Worker remove it. The dashboard shows it on Reports and Suggestions.

| Part | Where |
| --- | --- |
| The Worker and its tables | [`inbox/`](inbox) |
| Its names and the D1 database's id | `deploy/inbox.toml` (gitignored; [`inbox.example.toml`](inbox.example.toml)) |
| The Cloudflare token that deploys it | The Keychain item `combo-skin-inbox`: Account › Workers Scripts › Edit, Account › D1 › Edit, and Zone › Workers Routes › Edit |
| The token the Mac collects with | The Worker's secret `COLLECT_TOKEN`, which can't be read back, and `INBOX_TOKEN` in `api/.env`. It can only list and remove reports |

It keeps to Cloudflare's free plan. Limits, for each form apart: 5 reports or 10 combos an hour from one visitor, 100 in 24 hours from everyone, and 1,000 waiting. What nobody collects is deleted after 90 days. Its logs are off, and it has no `workers.dev` address.

The Worker also counts how the site is used (spec 041): the site sends events to `/api/counts`, and the Worker adds them to daily totals, without anything about the visitor. The Mac collects them every hour, and the dashboard shows them on Stats. The free plan's daily limits are shared by everything in the account, so counting stops for the day at 70,000 rows written or 10,000 totals, and the forms go on working; Stats marks such a day. Nothing is counted on a `pages.dev` address. If counting fails, nothing stops: `inbox --check` says whether the Worker counts, and a publish and a merge don't ask.

The forms work only at the site's own address: on a `pages.dev` address, sending fails and says so.

### Setting it up

Once, in this order. Steps 1 to 6 come **before** the merge that brings the form, from that branch's checkout: every merge to `main` goes live by itself. A merge deploy and a publish stop if the inbox doesn't answer, or doesn't take what one of the site's forms sends.

1. **Database.** Storage & databases › D1 SQL database › Create database. Give it a name, and under Data location choose Specify jurisdiction › European Union: it can't be changed later, and the Privacy Policy says so. If it asks for a paid plan, stop. Copy the database id.
2. **Cloudflare token.** My Profile › API Tokens › Create Token › Custom token. Permissions: Account › Workers Scripts › Edit, Account › D1 › Edit, Zone › Workers Routes › Edit. Account Resources: the one account. Zone Resources: the `combo.skin` zone only. Add it to the Keychain, typing it at the prompt:

   ```bash
   security add-generic-password -U -s combo-skin-inbox -a combo-skin -w
   ```

3. **Settings.** Copy `deploy/inbox.example.toml` to `deploy/inbox.toml` and fill it in: the account id, a name for the Worker, and the database's name and id. Then install the pinned wrangler with `npm ci` in `deploy/`.
4. **Deploy.** First a dry run, then the real one. It creates the tables, deploys the Worker and adds its route. It ends by saying that `COLLECT_TOKEN` is missing: until then the Worker refuses everything.

   ```bash
   uv run --project deploy python -m combo_publish inbox --dry-run
   ```

   ```bash
   uv run --project deploy python -m combo_publish inbox
   ```

5. **Collecting token.** Make one, straight to the clipboard:

   ```bash
   openssl rand -hex 32 | pbcopy
   ```

   Paste it in Workers & Pages › the Worker › Settings › Variables and Secrets › Add: type Secret, name `COLLECT_TOKEN`, then Deploy. Paste it in `api/.env` too, as in step 8, before copying anything else.
6. **Check.** It asks the site's own address: the Worker answers, refuses a request without the token, knows every form (it's sent an empty body for each, which stores nothing), and the home page still loads.

   ```bash
   uv run --project deploy python -m combo_publish inbox --check
   ```

   If it says that what answers isn't the inbox, the route doesn't work in front of Pages: don't merge. Delete the route (the Worker › Settings › Domains & Routes) and go to spec 038's fallback, a subdomain.
7. **Merge.** The merge deploy checks the inbox again and puts the form live.
8. **The Mac.** In `api/.env`, set `INBOX_URL=https://combo.skin` and `INBOX_TOKEN` to the token. Copy `deploy/inbox.toml` to the main checkout. Then rebuild the stack from the new `main`:

   ```bash
   docker compose up -d --wait --build
   ```

9. **A real report.** Send one from the site. In the dashboard, Reports › Collect now, read it, and delete it.

Don't remove `combo.skin` from the Pages project while the route exists: Cloudflare doesn't add a domain to Pages that already has a Worker's route on it. Delete the route first, add the domain, then run `inbox` again.

### Replacing the collecting token

Steps 5 and 8 with a new one, then restart the API: `docker compose up -d --wait`. The old one stops working as soon as Cloudflare has the new one. Until the Mac has it too, the dashboard says the inbox refused the token, and reports wait.

### Changing the Worker

After a change in `deploy/inbox/`, run `inbox --dry-run` and `inbox` by hand, before the merge if the site or the API needs the change. Merges never deploy it. Its secret stays, and so does what waits in it.

A form with a kind of its own (spec 039 was the first) goes live in this order. Steps 1 to 3 come **before** the merge, from that branch's checkout:

1. **Settings.** Copy `deploy/inbox.toml` from the main checkout, and run `npm ci` in `deploy/`.
2. **Worker.** `inbox --dry-run`, then `inbox`: it changes the tables and deploys the Worker. It ends by naming what the inbox takes; `inbox --check` says it again at any time.

   ```bash
   uv run --project deploy python -m combo_publish inbox --dry-run
   ```

   ```bash
   uv run --project deploy python -m combo_publish inbox
   ```

3. **Dates.** If a legal text changed, its new version in `website/src/legal/updated.json` has the day of the merge.
4. **Merge.** The merge deploy asks the Worker for every form's kind, and puts the form live. If it stops at that, do step 2 and run the workflow again.
5. **The Mac.** Make a backup first, then update the main checkout and rebuild the stack, which runs the migrations. The dashboard and the API belong together, so reload the dashboard after it.

   ```bash
   uv run --project deploy python -m combo_publish backup
   ```

   ```bash
   docker compose up -d --wait --build
   ```

   Until then what the new form sends waits in the inbox, for up to 90 days. The API that doesn't know it leaves it there, goes on collecting the rest, and the dashboard counts it as unreadable.
6. **A real one.** Send one from the site, then Collect now in the dashboard, read it, and delete it.

### Turning the counts off

In `website/src/usage/count.ts`, make `counting` return `false`, and merge that: the site then sends nothing. Take the paragraph and its list out of the Privacy Policy in the same merge, with a new version. The Worker, the totals so far and Stats can stay as they are.

### Deleting a report or a combo on request

Find it on Reports or Suggestions by the contact or the text the person gives, and delete it; on Suggestions, delete the one message, not the whole pair. If the person is named on the Credits page, take the name off there too (`website/README.md`, Legal pages). It's gone from the dashboard at once. Answer that copies stay in the backups until they expire, up to 12 months (Backups), and at Cloudflare for at most 7 days if it was collected in the last week.

### Turning a form off

Take it off the page, not back out of the history: in `website/src/components/TalkSection.tsx`, use `Row` in place of `FormRow` for it, without its `form`, which shows it as plain text, and merge that. The other form goes on working. Reverting the whole merge would leave the local database with a migration the code doesn't know. Keep the Worker as it is: deploys go on checking that it takes both.

To stop both forms at once, delete the Worker's secret `COLLECT_TOKEN`. They then say that nothing was sent, what is already there waits, and deploys stop until it's set again.

## Runbooks

Every Cloudflare step is done by the owner, or with the owner's go-ahead at the time.

### One-time setup (before the test run)

1. **Pages project.** Workers & Pages › Create › Pages › Upload assets (Direct Upload). Name it, and keep the production branch `main`. Don't connect a Git repository: the command uploads the site.
2. **Public image bucket.** R2 › Create bucket.
   - Settings › Custom Domains › Connect `img.combo.skin`, minimum TLS 1.2. Nothing links to it before going live, so connecting it now is safe.
   - Settings › Public Development URL (`r2.dev`): disabled.
   - The `combo.skin` zone › Caching › Cache Rules: a rule for hostname `img.combo.skin`, eligible for cache, edge TTL from the origin's `Cache-Control`, like the rule for `assets.combo.skin`.
3. **Private backup bucket.** R2 › Create bucket. No custom domain and `r2.dev` disabled: it is reachable only with its own token.
4. **Pages token.** My Profile › API Tokens › Create Token › Custom token. Permissions: Account › Cloudflare Pages › Edit. Account Resources: Include › the Combo Skin account only. No zone permissions. Optionally a client IP filter and an expiry date.
5. **Two R2 tokens.** R2 › Manage API tokens › Create API token, twice. Permissions: Object Read & Write. Specify buckets: "Apply to specific buckets only", the public image bucket for one and the backup bucket for the other. Each shows an access key id and a secret access key once.
6. **Keychain.** Add the three items (Credentials), the R2 ones as `<access key id>:<secret access key>`.
7. **Settings.** Fill in `deploy/publish.toml`, and install the pinned wrangler with `npm ci` in `deploy/`.
8. **Check.** `uv run --project deploy python -m combo_publish check` prints every item as ready.

Before the test run, the viewer's own repository adds the `pages.dev` addresses to its allowed parents (spec 021, Design, 3D on the test address), so "View in 3D" can be tested there.

### Test run

1. `publish --dry-run`, then `publish --preview`.
2. On `https://preview.<project>.pages.dev`: home, a type page, a combos page with screenshots from `img.combo.skin`, a catalog picture, and its fallback to the game's host (block `img.combo.skin` in the browser's dev tools) all load, with no CSP violation in the Chrome and Firefox consoles.
3. `curl -sI https://preview.<project>.pages.dev/` shows the headers of Headers above and `X-Robots-Tag: noindex`.
4. A second `publish --preview` with no changes uploads 0 images, and wrangler reports no new files.
5. "View in 3D" opens, draws the combo, and plays Inspect.
6. A production publish (`publish`) to `https://<project>.pages.dev`. `combo.skin` still shows the coming-soon page.
7. The rollback rehearsal: change a combo in the dashboard and publish again, so there are two production deployments with different data. Roll back to the first (Rollback), check its data shows on `https://<project>.pages.dev` and its screenshots still load, then publish again to return to the newest.

### Going live

Done on 11 December 2026: `combo.skin` now serves this project. The steps, kept as the record:

1. Send a test email from an outside address to each of `bugs@`, `combos@`, `partners@` and `privacy@combo.skin`, and check each arrives in the mailbox (`dig MX combo.skin` shows Email Routing's records). Going live stops if one doesn't: the site and its Terms and Privacy Policy name all four. (Since 16 December 2026 the site names only `contact@combo.skin`, so that is the one address that must receive mail.)
2. `publish`, then `status`.
3. Remove `combo.skin` from the coming-soon project's custom domains, and add it to the new project (Custom domains › Set up a domain).
4. Check `https://combo.skin`: `curl -sI` for the headers and HSTS, the pages (with `/terms`, `/privacy`, `/credits` and `/licences.txt`), the images and "View in 3D".
5. Turn on Web Analytics for the new project, and check `combo.skin`'s history stays in its Web Analytics site. Check whether it leaves out visitors from the EEA, the UK and Switzerland. If it does, add to the Privacy Policy's "Visitor statistics" (`website/src/legal/privacy.ts`, after "We see only totals."): "Cloudflare leaves out visitors from the EEA, the UK and Switzerland by default, so if you're there, your visits aren't counted." Add its new date and hash to `website/src/legal/updated.json` (the website's tests say what's missing) and publish again (spec 023, criterion 13).
6. Keep the `www` redirect rule as it is.
7. Keep the coming-soon project for a week as the fallback (going back is moving the domain back), then delete it if the owner wants. It was deleted on 24 December 2026.

Step 5 turned on the project's own Web Analytics. Since 24 December 2026 the zone's is used instead: see Web Analytics.

### Web Analytics

Web Analytics comes from the `combo.skin` zone, not from the Pages project:

- Web Analytics › `combo.skin` › Manage site is set to **Enable**, the automatic setup. Not "Enable, excluding visitor data in the EU": that leaves out visitors from the EEA, the UK and Switzerland, and the Privacy Policy doesn't say they're left out.
- The Pages project's Metrics › Web Analytics stays **off**. Turned on, it adds a second site under the project's `pages.dev` name, its script takes the place of the zone's, and the visits are counted there instead. That was so from 11 to 24 December 2026. Turning it on or off takes effect at the project's next deployment.
- Cloudflare adds the script at its edge, only in answers to browsers, so `curl` doesn't show it. In Chrome the beacon posts to `/cdn-cgi/rum` on the site's own address, which the CSP allows (`'self'`).
- `pages.dev` addresses aren't in the zone, so previews aren't counted.

### Rollback

Pages dashboard › the project › Deployments › an earlier production deployment › ⋯ › Rollback to this deployment (or the Pages API with the Pages token). The data rolls back with the code, since they are one deployment. Images unused by production for more than 30 days may be gone, so those combos show their catalog pictures. `status` then shows the rolled-back deployment; the next `publish` deploys the tip of `origin/main` again. Until then, merge deploys pause (Rollbacks and merge deploys).

### Removing content now

For a combo that must go at once:

1. Unpublish it in the dashboard.
2. `publish`: the site no longer lists it.
3. `prune-images --now <combo id>`: its screenshots and link-preview images are deleted from the bucket.
4. Purge the image URLs it printed from Cloudflare's cache: the `combo.skin` zone › Caching › Configuration › Purge Cache › Custom Purge, one URL per line.
5. Delete the older deployments: each keeps its own address, where the combo is still listed. Pages dashboard › the project › Deployments › each deployment made before step 2 › ⋯ › Delete deployment. The live one can't be deleted. Deleted deployments can't be rolled back to.

### Backups

`backup` runs `pg_dump -Fc` inside the Compose project's `db` container (with the container's own credentials), checks the dump with `pg_restore --list` there, and stores it as `<YYYY-MM-DD_HHMMSS>.dump` in `backup_dir` with mode 600. Then it uploads it to the backup bucket as `db/<name>`, checks the ETag, and keeps the newest 30 dumps there plus the first dump of each of the last 12 months. On the Mac it keeps the newest 30, and never deletes a dump that has no copy in the bucket. A failed dump keeps nothing; a failed upload is logged and exits 1. Any failure also shows a macOS notification, and so does a dump below 80% of the size of the one before it, which is kept and uploaded all the same. An old dump that a lock rule on the bucket still protects is a warning in the log, not a failure: the next run tries to delete it again. When a run finishes, its time goes to `last-good` in `backup_dir`, for `status`. Dumps hold admin password hashes and sessions: they only ever go to the backup bucket. Only the database is backed up: the worker re-renders screenshots and `copy-images` makes the catalog copies again.

Dumps hold the bug reports too. One deleted in the dashboard stays in the dumps made while it existed, until the last of them goes: up to 12 months, as the first dump of each month is kept that long. The Privacy Policy says so.

**Setup**, after the backup bucket and its token exist:

```bash
deploy/backup/install.sh
```

It writes the LaunchAgent `skin.combo.db-backup` (from [`backup/skin.combo.db-backup.plist.template`](backup/skin.combo.db-backup.plist.template), with this checkout's paths) to `~/Library/LaunchAgents`, replacing an older job with the same label, and loads it. It runs every day at 03:00 and logs to `~/Library/Logs/combo-skin/db-backup.log`. The Mac must be logged in, so the Keychain is unlocked. If an older backup job used another plist file name, remove that file too.

- Check it: `launchctl print gui/$(id -u)/skin.combo.db-backup` shows the job and its 03:00 calendar.
- Run it now: `launchctl kickstart gui/$(id -u)/skin.combo.db-backup`; the log ends with `OK` and the dump is in the bucket.

**Second copy**, optional: with `copy_endpoint`, `copy_bucket` and `copy_recipient` in `deploy/publish.toml`, each run also encrypts the dump with [age](https://age-encryption.org) and uploads it as `db/<name>.age` to a bucket on another S3-compatible service. A failed second copy exits 1 and shows a notification; the dump on the Mac and in the backup bucket is kept. The command never lists, reads or deletes anything there.

1. Install age (`brew install age`) and make a key pair with `age-keygen`. Put the public key (`age1...`) in `copy_recipient`. Keep the private key off this Mac, in two places: without it, the second copies can't be opened.
2. Make a private bucket with a default retention, so nobody can delete a copy early, and a lifecycle rule that removes copies within 12 months, as the Privacy Policy promises.
3. Make a key for that bucket only, write only, and add it to the Keychain as `combo-skin-backup-copy` (Credentials).
4. Run the backup once: the log has a `Second copy:` line before `OK`.

To restore from one, download it, open it with `age --decrypt -i <private key file> -o restore.dump <name>.dump.age`, and go on below.

**Restore**, tested on a throwaway database, never the live one:

1. Download a dump: R2 › the backup bucket › `db/<name>.dump` › Download (or take a local copy from `backup_dir`), as `restore.dump`.
2. Restore it into a new database in the running `db` container:

   ```bash
   docker compose exec db sh -c 'createdb -U "$POSTGRES_USER" restore_check'
   docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d restore_check --no-owner' < restore.dump
   ```

3. Compare the exact row count of every table ([`backup/counts.sql`](backup/counts.sql)) with the live database; it prints `same` when they match:

   ```bash
   for db in live restore_check; do
     docker compose exec -T -e DB=$db db sh -c '[ "$DB" = live ] && DB=$POSTGRES_DB; psql -U "$POSTGRES_USER" -d "$DB" -At' < deploy/backup/counts.sql > /tmp/$db.counts
   done
   diff /tmp/live.counts /tmp/restore_check.counts && echo same
   ```

4. Drop it: `docker compose exec db sh -c 'dropdb -U "$POSTGRES_USER" restore_check'`.

To restore for real, stop the API, restore into the database named in `api/.env` with `pg_restore --clean`, and start the API again. Bug reports deleted since the dump are back: the API deletes the ones that are too old by itself, but delete again the ones people asked you to delete since then (the requests are in the privacy mailbox).

## Development

```bash
cd deploy
uv sync --locked
uv run ruff format --check && uv run ruff check && uv run mypy && uv run pytest
npm ci   # the pinned wrangler, needed only to publish
```

The inbox Worker has its own tests, on wrangler's local test server with a local D1, and runs locally for the site's forms:

```bash
npm run test:inbox
cp inbox/.dev.vars.example inbox/.dev.vars   # once
npm run tables:inbox                         # once, and after a new migration
npm run dev:inbox                            # http://localhost:8787
```

The website's dev server sends `/api/` there. For the local API to collect from it, set `INBOX_URL` and `INBOX_TOKEN` in `api/.env` (see `api/.env.example`). Neither needs a Cloudflare account. CI ([`.github/workflows/inbox.yml`](../.github/workflows/inbox.yml)) runs the same tests and one of the whole path, from the Worker to PostgreSQL.

The tests run every command against fakes: a fake API and local bucket, fake R2 buckets, a fake Keychain, and fake `wrangler`, `npm` and `docker` programs that record their arguments and environment; `git` runs on a temporary repository with its own origin. No test can reach the real Keychain, R2 or the network. CI (`.github/workflows/deploy.yml`) runs the same checks with read-only permissions and no secrets. The merge deploy jobs in the same workflow deploy code only, on the live data (Merge deploys); only `deploy-site` holds a Cloudflare credential.
