# Combo Skin

[![website](https://github.com/shb327/combo-skin/actions/workflows/website.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/website.yml)
[![api](https://github.com/shb327/combo-skin/actions/workflows/api.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/api.yml)
[![admin](https://github.com/shb327/combo-skin/actions/workflows/admin.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/admin.yml)
[![deploy](https://github.com/shb327/combo-skin/actions/workflows/deploy.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/deploy.yml)
[![inbox](https://github.com/shb327/combo-skin/actions/workflows/inbox.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/inbox.yml)

**Live at [combo.skin](https://combo.skin).**

Combo Skin is a library of CS2 glove and knife combinations that look good together. Pick a glove finish to see the knives that suit it, or a knife finish to see the gloves, each combo rated, with an in-game screenshot and a first-person 3D view.

![The Combo Skin home page: "Find your perfect combo", with a pair of gloves holding a knife](website/docs/screenshots/home.png)

## What's in this repository

| Path | Project | Stack |
| --- | --- | --- |
| [`website/`](website) | The public website ([README](website/README.md)) | Vite + React + TypeScript |
| [`api/`](api) | The back office's API ([README](api/README.md)) | FastAPI + PostgreSQL |
| [`admin/`](admin) | The admin dashboard, where combos are entered ([README](admin/README.md)) | Vite + React + TypeScript |
| [`deploy/`](deploy) | Publishing, backups, and the Worker behind the site's forms ([README](deploy/README.md)) | Python + wrangler, a Cloudflare Worker |
| [`docs/`](docs) | Specs, design notes and the publishing decision | Markdown |

The 3D viewer and the screenshot worker live in their own repository, [shb327/cs2-combo-viewer](https://github.com/shb327/cs2-combo-viewer).

Every piece of work starts as a spec in [`docs/specs/`](docs/specs/README.md).

## How the site is published

The live site has no server. The back office (the admin dashboard, the API, PostgreSQL, storage and the screenshot worker) runs on one Mac and is never on the internet. A publish command on that Mac reads the published combos from the local API, builds the website from the tip of `origin/main` with that data inside it, uploads new screenshots and pictures to a public R2 bucket at `img.combo.skin`, and deploys the site to Cloudflare Pages at `combo.skin`. Code changes go live by themselves: every merge to `main` is deployed by GitHub Actions on the data that is already live, so combos still change only when the owner publishes. Bug reports and suggested combos go the other way: a small Worker at the site's address holds them until the local API collects them. See [`deploy/README.md`](deploy/README.md) for the command and runbooks, and [`docs/static-publishing.md`](docs/static-publishing.md) for why.

## Running the local stack

```bash
cp api/.env.example api/.env
docker compose up -d --wait
```

This starts PostgreSQL, applies the migrations, imports the catalog and the pattern groups, starts the storage service with its two buckets, then starts the API on port 8000. See [`api/README.md`](api/README.md) for tests, migrations and running on the host.

See [`website/README.md`](website/README.md) to run the website, and [`admin/README.md`](admin/README.md) to run the admin dashboard against the local API.
