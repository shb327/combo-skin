# Combo Skin website

[![website](https://github.com/shb327/combo-skin/actions/workflows/website.yml/badge.svg)](https://github.com/shb327/combo-skin/actions/workflows/website.yml)

Combo Skin helps CS2 players find good-looking glove and knife combinations, for themselves or for a friend.

## What the site does

In Counter-Strike 2, players equip cosmetic gloves and knives, each available in many finishes. Picking a pair that looks good together is hard when there are hundreds of options. Today a visitor can:

- **Browse gloves**: pick one of 8 glove types, then one of its finishes (94 in total).
- **Browse knives**: pick one of 20 knife types, then one of its finishes (576 in total).
- **See where the combos are before clicking**: type cards show how many combos each type has, and finish cards how many each finish has. Every type and finish is listed.
- **See combos for a glove or knife finish**: the knives that suit a glove finish, or the gloves that suit a knife finish, best rated first, each with a rating, both finish pictures, the pattern seeds and float ranges that suit it ("Any" where any will do), and sometimes a short description.
- **View a combo in 3D**: "View in 3D" on a card opens the combo in first person in a window over the page, with the game's inspect and knife swings and a choice of map and agent (see View in 3D).
- **Make your own combo**: the home page's playground shows Sport Gloves | Hedge Maze with Karambit | Vanilla in 3D in its own section, then swaps the gloves or the knife for any finish and changes each one's float and pattern, in the same 3D view (see Combo playground).
- **See what a combo is** on the home page: ten featured pairs, each a render of the gloves holding the knife, change every 5 s (see Home hero).
- **Search** gloves and knives by name from the top bar; on a phone, over the whole page. Each result has its picture, its name on one line and its number of combos; on a phone, a name that is too long is cut in its type, so the finish stays readable.
- **Suggest a combo** or **report a bug** from the bottom of the home page, without an account (see Report a Bug and Submit a Combo).
- **Read the Terms of Usage, the Privacy Policy and the Credits** at `/terms`, `/privacy` and `/credits` (see Legal pages).

Combos come from the Combo Skin API ([`api/`](../api/README.md)): they are entered in the admin dashboard, and only published combos are shown. The live site has no server: the publish command ([`deploy/`](../deploy/README.md)) builds it with the published combos inside it as static data files and deploys it to Cloudflare Pages (see Publishing). Each card shows the combo's in-game screenshot, drawn by a screenshot worker and watermarked by the API; a combo without one yet, or whose screenshot fails to load, shows the catalog pictures of its gloves and knife instead.

## Home hero

The home page opens with the Studio pair hero (spec 034, design in [`docs/design/hero-studio-pair.md`](../docs/design/hero-studio-pair.md)): "Find your perfect combo", a line, a large render of a gloves + knife pair (the gloves holding the knife) and two links, "Browse by gloves" and "Browse by knives". Below 768 px it is stacked (text, picture, links side by side); from 768 px the same, at most 560 px wide, with each link showing the current pair's gloves or knife; from 1280 px it is one 600 px panel with the text and links on the left and the picture on the right.

- **The pairs.** Ten featured pairs in `src/components/heroPairs.ts`: names, wear tags, pattern seeds, and where each render sits and how far it turns, on the phone stage (343:288) and the desktop one (528:600), in percent so it scales with its box. Their renders are in `src/assets/hero/pairs/NN/`, in 800 and 1600 px WebP, made with `cwebp` from our viewer's 2400 px PNG renders. To swap a pair, replace its two files and its entry. The doors show the catalog's pictures of the pair's gloves and knife, as the Browse pages' finish grids do.
- **Timing.** The first pair shows with the page; its 5 s start once its render has loaded, and every later pair shows for 5 s from the end of its entrance. The next pair's render is fetched and decoded beforehand, and the change waits for it. Autoplay stops only while Pause is pressed (and while the tab is hidden); it then finishes the time left. The mouse over the picture or keyboard focus in the hero does not stop it. Previous, Next and a swipe of more than 40 px on the picture step one pair and restart the 5 s.
- **The change.** About 1.2 s of CSS keyframes in `src/index.css` (`hero-*`): the leaving render turns, drifts and fades; the arriving one settles from less tilt, lower and smaller; the caption's words slide; the door pictures cross-fade; the details in the picture's corner (from 1280 px) decode left to right, the wear tag last; a band of light crosses the new render, masked to its shape; then the playback line's segment fills. Only `transform`, `opacity` and the band's background position move.
- **Reduced motion.** No autoplay and no Pause; Previous and Next change the pair at once, and the current segment is solid.
- **Screen readers.** The render's text alternative names both items. The pair's caption and details are announced after Previous, Next or a swipe, never during autoplay.

## View in 3D

Each combo card has a "View in 3D" button in the top-right corner of its screenshot, in white at about 60% opacity like the screenshots' watermark (14 px text below 768 px wide, 16 px above). With the pointer anywhere on its card, on devices that hover, or with keyboard focus on it, it turns fully white over a slightly darker shadow; a tap on a phone never leaves it that way. It shows only in browsers with WebGL2, checked once per page load with a canvas that is released at once. Nothing of the viewer loads until a click; the window's own code and the agent list (`src/data/agents.json`) load from the site on the first click.

- **The window.** The click opens a modal window over the page (a `<dialog>`): the page behind is dimmed, cannot be reached, and does not scroll. The window shows the combo's name and rating, the 3D view (an iframe from `VITE_VIEWER_ORIGIN`), the game's actions, the map and agent choices, "Full screen" (on the whole window, where the browser allows it) and "Close". The card keeps its screenshot.
- **Layouts.** On a screen 768 px wide and 500 px tall or more, the view is 16:9, as wide as the page's content column, and narrower where the window must fit in 86% of the screen's height. On a phone the window fills the screen: the name row on top, the view filling the space, the controls at the bottom with buttons at least 44 px tall; on a phone held sideways the name row goes and Close sits over the view.
- **Loading.** The combo's screenshot shows where the view will be, with "Loading 3D view…" and a progress bar, until the viewer reports the combo drawn; then it fades out over 200 ms (at once when the browser asks for reduced motion).
- **Actions and keys.** "Inspect" (F), "Light swing" (left click) and "Heavy swing" (right click), each with its key shown (not on touch-first devices). The buttons send the action to the viewer; F works with focus on the window's controls (not while typing in the agent search). Inside the view the viewer itself plays them on F and on the mouse buttons (`input=game`), and the mouse never turns the camera. On a touch-first device a tap on the view plays the light swing and a long press (450 ms) the inspect, through a transparent cover over the view (`src/viewer/TouchCover.tsx`); a tap that closes an open list plays nothing. Each control shows only when the viewer can play it for the knife drawn.
- **Map and agent.** "Map" lists exactly the maps the viewer reports (Vertigo today), never the plain studio. "Agent" lists the agents the viewer has built that `src/data/agents.json` names, with their pictures (40 px): the viewer's default, Lt. Commander Ricksaw, first, then Counter-Terrorists and Terrorists, each by name. A name leaves out the unit ("| NSWC SEAL") unless two agents share it without one; the search finds agents by their unit too. A change reloads the same combo in the same iframe over the last frame. Every window opens on its combo's agent, the one the screenshot shows, and the menu shows it as chosen; another one picked there lasts until the window closes. The map is remembered for the visit, in memory: the next window opens with it, and a reload starts from the default. A map the viewer refuses falls back to the default, and a refused agent to the combo's, with a short note; if the viewer refuses the combo's own agent, the default is drawn without one.
- **The address.** Opening adds `?3d=<combo id>` to the page's address as a history entry, so Back closes the window and the address can be shared. A page opened with it shows the window with the screenshot and "Load 3D view": nothing 3D loads before that click. An id the page does not list is dropped.
- **What is drawn.** Both items by the game's definition and paint index (from the API's combo items), with the float and seed the card's screenshot is drawn with: the start of the combo's float range, else the finish's lowest float, and the combo's lowest seed, else no seed (the viewer then draws its default, as it does for the screenshot). A vanilla knife has neither. The agent is the screenshot's too: the combo's `agent_def_index`, or, in data published before it existed, none, and the viewer draws its default. The default map is not sent; a chosen one is.
- **Closing.** "Close", Escape (also from inside the view, which the viewer forwards), Back, or leaving the page removes the iframe (pointed at `about:blank` first), frees its memory, and leaves the focus on no button. In full screen the browser's Escape leaves full screen first; with the agent list open, Escape closes the list.
- **Phones.** The view loads at once, as on a desktop. Only a browser asking to save data gets a message first, in the first window of a visit: the view downloads about 34 MB, with "Load 3D view" and "Cancel". On a phone held upright, where the first-person view is too narrow, a screen over the loading view then asks to rotate the phone (`src/viewer/RotateScreen.tsx`), with only "Close" left to press; it goes when the phone is held sideways and comes back upright. Tablets and the playground never show it.
- **Errors.** Any viewer error, or no answer within 15 seconds (or no news for 60 seconds while loading, a change of map or agent included), removes the viewer and shows the screenshot in the window with a short message, and "Try again" when it may help. A failed change that leaves the last scene on screen only says so, with "Try again". A browser without WebGL2 loses the button on every card; a combo the viewer cannot draw loses its own.
- **An older viewer.** The window reads the viewer's protocol version and features from its first message. A viewer of protocol version 1 gets the view, "Inspect", "Full screen" and "Close": no swings, map or agent choice.
- **Messages.** The page accepts the viewer's events only from `VITE_VIEWER_ORIGIN` and only from the open iframe, posts to it only with that origin as the target, and never shows the viewer's own message text; map names, the only text from the viewer it shows, are checked and shown as plain text. The iframe is sandboxed (`allow-scripts allow-same-origin`) and keeps the default referrer policy, which the viewer needs to know its parent.
- **Nothing stored.** Nothing about 3D views or the visitor's choices is stored in the browser or sent anywhere by the page.

The viewer and its message contract live in their own public repository; see its [`docs/embed.md`](https://github.com/shb327/cs2-combo-viewer/blob/main/docs/embed.md). The hosted viewer accepts this site's dev and preview servers (ports 5173 and 4173), so it can be used in development by setting `VITE_VIEWER_ORIGIN` in `website/.env`.

## Combo playground

The home page's second section, after the hero, is the playground's teaser (spec 030): the starting combo's screenshot, "Make your own combo", "Any gloves, any knife, in 3D. Start from our top pair and change one at a time." and "Try it in 3D". Below 768 px wide the text sits under the picture; above, over a dark gradient at its top (nearly black at the very top). Without WebGL2 the button is replaced by "3D needs a browser with WebGL2." Nothing of the playground loads before the click.

- **The link.** `/#playground` opens the home page at the teaser, 16 px under the app bar, on a first visit, on a reload and when only `#playground` is added to the open page. The page stays there while what is above it loads, until the visitor scrolls, presses or types. The 3D view still waits for its button. `/` opens at the top.
- **The teaser.** A copy of the starting combo's published screenshot (Sport Gloves | Hedge Maze with Karambit | Vanilla), in its 640, 1280 and 1920 px WebP versions in `src/assets/playground/`, bundled by the build and loaded lazily. It is the only screenshot in the repository, committed by the owner's explicit exception; to change it, replace the three files with another combo's published versions.
- **The view.** "Try it in 3D" turns the section's own box into the 3D view on the starting pair: no window over the page. It has everything a card's window has (the message when saving data, which adds "and more for each knife or gloves you try", progress, actions, map and agent, full screen, errors), with Full screen and Close (which brings the teaser back) above the view, or over its top corner below 768 px wide. The pair's name is there for screen readers only, and nothing else sits above the view: no rating and no link to a card. All of it fits between the app bar and the bottom of the screen. From 768 px wide it is as wide as the page's content column, and the view is 16:9, or lower where the screen's height asks for it (down to 288 px, and at most 3:1; `.playground-box` in `src/index.css`); the teaser is as tall. Below 768 px the view takes the height left between the app bar and the controls (from 240 px to 3:4). On a touch-first device the cover over it, which takes taps and long presses as in a card's window, lets a swipe scroll the page. At the first frame, from 768 px wide, the page moves once if part of the playground is out of sight (a slide; a jump with reduced motion), unless the visitor has scrolled past it, and it stays in sight when the window is resized or zoomed. Otherwise the page stays as it is and scrolls, and nothing in the view moves it: focus goes to the box, the picker's search and back to its button without scrolling. Escape closes a picker or a list, never the view. The teaser shows until the first frame. The address never changes, so a reload always starts from the teaser; an old `/?3d=1` link drops the parameter and shows the teaser too.
- **Choosing.** "Gloves" on the left and "Knife" on the right, above the controls, each show the current finish. Each opens a picker over its side of the view, most of its width from 768 px (up to 52 rem, so the grid has about five columns and most type filters fit) and the whole playground on a phone: a search with the app bar's aliases, type filters (the current type first), and a grid of every finish, Vanilla included, with lazily loaded pictures. The row of types (`src/viewer/TypeRow.tsx`) scrolls sideways: by a swipe, by the mouse wheel while the mouse is over it (the page then stays still, at the row's ends too), and, where the main pointer is a mouse or trackpad, by an arrow at each end that has more. Escape, its close button or a press elsewhere closes it, and the focus goes back to its button.
- **Swapping.** A choice loads in the same iframe with `cs3d:load`, with the visitor's map and the agent picked in the playground (the viewer's default until then, and again each time the playground is opened), over the last frame ("Loading the gloves…" or "Loading the knife…"); the choices and actions wait until it is drawn. A pair the viewer can't draw says "This pair couldn't be drawn.", is marked "Not in 3D yet" in its picker for the visit, and the next choice starts a new 3D view.
- **Float and pattern.** Every pair starts at each finish's lowest float and seed 0, published combos included: the playground reads no combo data. Each item has two boxes in the choices' look (`src/viewer/LookControls.tsx`): a float slider over exactly its finish's range, with "Float" over the value, and its pattern seed (0 to 1000) between "−" and "+", with "Pattern" over it. A Vanilla knife gets the same two boxes, dimmed, saying "No wear on Vanilla" and "None", so the row keeps its shape. The choices and boxes fill the width under the view: from 1536 px wide in one row (Gloves, its boxes, the knife's boxes, Knife), and below that each choice takes half the row with its boxes under it. When the viewer lists the `look` feature, a change is drawn live in the same view with `cs3d:setLook`, without loading the combo again: the slider as it moves, each key, "−" and "+" at once, the seed on Enter or on leaving the field. Changes go one at a time (the next once the viewer has drawn the last, keeping only the latest values), with no loader, and nothing is disabled meanwhile. A change the viewer refuses or doesn't answer within 2 s is loaded instead. Holding "−" or "+" keeps stepping the seed: after 400 ms, one step every 80 ms until it is let go or reaches 0 or 1000. With a viewer without `look`, a change loads in the same iframe once the visitor settles on it: the slider when let go (keys 400 ms after the last), "−" and "+" 300 ms after the last press, the seed on Enter or on leaving the field; its loader says "Loading the wear…" or "Loading the pattern…" and shows only after 600 ms, since such a change takes about 0.4 s. A new finish keeps the item's float, inside its range, and goes back to seed 0. Nothing is kept in the address or the browser. The rules are in `src/viewer/wear.ts`. Below 768 px wide the choices show their names without the finish pictures.
- **The game's indexes.** The viewer needs each item's definition and paint index: `src/data/viewer-items.json`, written with `catalog.json` by the API's `export-website` and loaded only with the playground's view.

## Report a Bug

The last row of the home page opens a form with a description and an optional contact (spec 038). It sends them with the browser's sizes to the inbox, a Cloudflare Worker at the site's own address (`POST /api/submissions/bug`; [`deploy/README.md`](../deploy/README.md), The inbox), so the CSP needs nothing new.

- **Sent means stored.** "Thanks, your report is in" shows only for the Worker's own 201. Anything else, the site's page with 200 included, says that nothing was sent and keeps the text. It gives up after 15 seconds.
- **Once.** Each text has a random id: sending it again after a lost answer stores it once, and a changed text gets a new id.
- **The draft** lives in memory for the visit (`src/forms/submission.ts`), not in the browser's storage: closing the window or opening another page keeps it, and leaving the site with unsent text asks first.
- **The window** (`src/forms/FormWindow.tsx`) knows nothing about bugs: Submit a Combo uses it too. On a phone it fills the screen and keeps to the space above the keyboard (`src/forms/keyboard.ts`).

To try it, run the Worker on this machine (`npm run dev:inbox` in `deploy/`): the dev and preview servers send `/api/` there. The Worker accepts the dev server's address, `http://localhost:5173`. Without it, sending fails and the form says so.

## Submit a Combo

The row beside Report a Bug opens a form to suggest gloves and a knife (specs 038 and 039). It sends the pair's slugs, a description and an optional contact to the same inbox (`POST /api/submissions/combo`), and nothing about the browser. Sending, failures, ids and the draft work as in Report a Bug.

- **The form** (`src/components/SubmitCombo.tsx`) is made of the same parts as Report a Bug (`src/forms/`). Its two tiles open the playground's picker in the window.
- **A pair the site has** gets a notice with a link to it, and the description then asks why to submit it anyway. It's looked up in the data file of the gloves' finish. Only the form has this rule: the inbox and the API take a pair without a description.
- **Nothing is published by itself.** Suggestions wait in the dashboard until the owner resolves them.

## Usage counts

The site counts how often its parts are used, not who uses them (spec 041). `count()` in `src/usage/count.ts` keeps an event's name and target in the page's memory, and sends what waits to the inbox in one `navigator.sendBeacon('/api/counts')` when the page is hidden, or at 50 events. The Worker adds them to daily totals, and the dashboard shows those on Stats.

| Event | Target | Counted |
| --- | --- | --- |
| `item_view` | `glove/sport/vice` | A finish's page is opened, and looked at |
| `combo_view` | The combo's id | At least half of its card is in view for 1 second, once each time the page is opened |
| `view_3d` | The combo's id | The 3D window first draws it, once each time it's opened |
| `map_pick`, `agent_pick` | `de_mirage`, the agent's number | One the visitor picked is drawn |
| `playground_open` | None | The playground draws its first pair |
| `playground_pick` | `knife/karambit/fade` | A finish the visitor chose is drawn |
| `search` | None | A search with something typed is closed or leads to a result. The text goes nowhere |

- **Only on the live site:** the page's address must be `VITE_SITE_ORIGIN`, which only the publish command sets. Previews, `npm run dev` and `npm run build` count nothing.
- **Left out:** automated browsers (`navigator.webdriver`) and browsers that send Global Privacy Control.
- **Never in the way:** what can't be sent is dropped, without a message or another try.
- **Privacy:** no cookie, browser storage or id. A new event, or anything more in one, needs the Privacy Policy looked at first.

To try it, start the Worker as for Report a Bug, and the dev server with `VITE_SITE_ORIGIN=http://localhost:5173`.

## Screenshots

![Home page: "Find your perfect combo", "Browse by gloves" and "Browse by knives", and a featured pair of gloves holding a knife with its names and wear tags](docs/screenshots/home.png)

![Search by gloves: a grid of the glove types, each with how many finishes it has and how many combos](docs/screenshots/search-gloves.png)

![Specialist Gloves: a grid of its finishes with their pictures and their number of combos, "18 combos" on Crimson Kimono](docs/screenshots/glove-finishes.png)

![Combos for Specialist Gloves | Crimson Kimono: "18 combos" under the finish name, then cards for Karambit and M9 Bayonet | Doppler (Ruby), each with its in-game screenshot, "View in 3D" in its corner, a score, and glove and knife pattern and float rows reading "Any"](docs/screenshots/combos.png)

## Getting started

Prerequisites: [Node.js](https://nodejs.org/) 24 and [npm](https://docs.npmjs.com/) 11.

```bash
cd website
npm ci
npm run dev
```

Open the local address Vite prints (port 5173 by default). No `.env` file is needed; see Configuration for the optional settings.

The dev server answers the site's data files (`/data/...`) from the API at `http://localhost:8000` by default, so combos pages show the dashboard's published combos live. To see combos, start the API with Docker Compose as described in [`api/README.md`](../api/README.md); combos appear once they are published in the admin dashboard. Without the API, every other page works, type and finish cards show no combo counts, and a combos page says "Combos could not be loaded." with a "Try again" button.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the [Vite](https://vite.dev/) dev server with hot reload. |
| `npm run build` | Type-checks (`tsc -b`) and builds the production bundle into `dist/`. |
| `npm run lint` | Runs ESLint over the project. |
| `npm test` | Runs the tests with [Vitest](https://vitest.dev/), against a fake API. |
| `npm run preview` | Serves the production build from `dist/` locally, with `/data/...` answered from the API like the dev server. |
| `npm run api:types` | Regenerates `src/api/schema.d.ts` from `../api/openapi.json`. Run it after the API's OpenAPI snapshot changes. |
| `npm run api:types:check` | Exits 1 if `src/api/schema.d.ts` is out of date. |
| `npm run prerender -- <folder> [--missing-copies <file>]` | Writes one HTML page per route into a built site folder that holds the data files and `data/manifest.json`, plus `404.html`, `sitemap.xml` and `robots.txt` (spec 022). The publish runs it; see Pages and link previews. |

CI runs `npm ci`, `npm run api:types:check`, `npm run lint`, `npm test` and `npm run build` on every push and pull request.

## Configuration

Optional settings live in `website/.env`, which is never committed (see [`.env.example`](.env.example)):

| Variable | Example | Meaning |
| --- | --- | --- |
| `DEV_API_BASE_URL` | `http://localhost:8000` | Optional. The API the dev and preview servers read `/data/...` from; `http://localhost:8000` when unset. Never built into the site. Exactly an origin: `http` or `https`, a host and an optional port, with no path, trailing slash, query or user info; plain `http` only for `localhost`. Any other value stops the dev server and the build with an error naming the variable. The old `VITE_API_BASE_URL` is refused with a note to use this one. |
| `VITE_IMAGE_BASE_URL` | `https://images.example.com` | Optional. The base URL of the API's public image bucket, where combo screenshots and our copies of the catalog's pictures load from: `http://localhost:9000/local-images` (the public bucket of the Compose stack's storage service) when unset. `https`, or plain `http` on `localhost`; a path is allowed, a query or fragment is not. An invalid value stops the dev server and the build with an error naming the variable; the old `VITE_IMAGE_ORIGIN` is refused with a note to use this one. |
| `VITE_VIEWER_ORIGIN` | `https://viewer.example.com` | Optional. The 3D viewer's origin for "View in 3D"; `http://127.0.0.1:5321` (the viewer's local production build, `vite preview` in the viewer project) when unset. The same rules as `DEV_API_BASE_URL`, except that plain `http` is also allowed for `127.0.0.1`; an invalid value stops the dev server and the build with an error naming the variable. Production sets the hosted viewer. |
| `VITE_SITE_ORIGIN` | `https://example.com` | Optional. The live site's own origin, the only address where usage is counted (Usage counts). Unset, nothing is counted. The same rules as `VITE_VIEWER_ORIGIN`. Production sets it to the site's address. |
| `DEV_INBOX_URL` | `http://localhost:8787` | Optional. The inbox Worker the dev and preview servers send `/api/...` to; `http://localhost:8787` when unset. Never built into the site. The same rules as `DEV_API_BASE_URL`. |
| `DEV_ALLOWED_HOSTS` | `tunnel.example.com` | Optional. Comma-separated extra hosts the dev server accepts, for example a tunnel to your machine. Dev server only. |

Finish and agent pictures load from our copies in the image bucket: `src/data/catalog.json` and `agents.json` give each one's `image_key`, under `VITE_IMAGE_BASE_URL`, and keep the game's own URL as `image`. If our copy fails to load, the picture loads once from the game's image host instead; the browser sends neither a referrer. The copies are made by the API's `copy-images` command (see the Catalog section of [`api/README.md`](../api/README.md)). Combo cards show the combo's screenshot: an `img` with a `srcset` of its three WebP versions (640, 1280 and 1920 pixels wide), `sizes="(min-width: 1024px) 50vw, 100vw"` to match the one- and two-column layouts, a fixed width and height so nothing shifts while it loads, lazy loading and no referrer. Screenshots load only from our image bucket; a URL on any other host, a combo without a screenshot, or an image that fails to load shows the catalog pictures, from the API's answer: our copy, then the game's. Glove and knife type images, the home page artwork and the playground's teaser are stored in the repository, imported in code and bundled by the build.

The site sends its data requests to its own origin only, without cookies.

`VITE_` variables are built into the client bundle, so never put a secret in `.env`.

To reach the dev server through a tunnel, add the tunnel's host to `website/.env` and restart `npm run dev`:

```bash
DEV_ALLOWED_HOSTS=tunnel.example.com
```

Without it, Vite answers requests for any other host with 403. `DEV_ALLOWED_HOSTS` has no `VITE_` prefix, so it never reaches the browser bundle. Keep real tunnel hosts in `.env` only, never in committed files.

## Project structure

| Path | Contents |
| --- | --- |
| `src/pages/` | One component per route: `Home`, `SearchGloves`, `GloveFinishes`, `SearchKnives`, `KnifeFinishes`, `Combos`, `NotFound` for any other path, and `legal/` for `Terms`, `Privacy` and `Credits` with the view they share. Routes are defined in `src/App.tsx`. |
| `src/meta/` | Every page's title (`titles.ts`, used by the app through `useDocumentTitle.ts` and by the prerender) and the prerender (`prerender.ts`, run by `scripts/prerender.mjs`), with its structured data and sitemap. |
| `src/legal/` | The texts of the Terms, the Privacy Policy and the Credits as data (`terms.ts`, `privacy.ts`, `credits.ts`), who runs the site (`operator.ts`), each text's versions (`updated.json`) and the licence texts Credits shows. |
| `src/components/` | Shared UI: app bar with search, the home hero (`Hero.tsx`, its pairs in `heroPairs.ts`), item cards, footer. |
| `src/forms/` | What the site's forms share: the window, the fields, and the draft with how sending it goes. The forms themselves are `src/components/ReportBug.tsx` and `SubmitCombo.tsx`. |
| `src/viewer/` | "View in 3D": the viewer's address and load fields for a combo (`params.ts`), its events and the page's error text (`messages.ts`), what the viewer can do (`features.ts`), the agents to choose from (`agents.ts`), the WebGL2 and data-saving checks (`webgl.ts`), the open window and the visit's flags and choice (`state.ts`), the window's address and opening (`ViewerHost.tsx`, `open.ts`), the window (`ViewerWindow.tsx`, drawing a combo or a pair as `target.tsx` says), taps and long presses on the view (`TouchCover.tsx`), the screen asking an upright phone to rotate (`RotateScreen.tsx`, `uprightPhone.ts`), its controls (`ViewerControls.tsx`) and the iframe (`ComboViewer.tsx`). The card's box with its button is `src/components/ComboPictures.tsx`. The playground: its view (`PlaygroundWindow.tsx`, the window's shell drawn in the page), pickers (`Picker.tsx`, with their row of types in `TypeRow.tsx`), pair (`pair.ts`) and the viewer's fields for a pair (`viewerItems.ts`); its home section is `src/components/PlaygroundSection.tsx`. |
| `src/usage/` | The usage counts: the events and how they're sent (`count.ts`), and views of a finish's page and its cards (`useViews.ts`). |
| `src/api/` | The data client (`client.ts`, the only module that makes requests; the usage counts' beacon is apart), its types generated from the API's OpenAPI snapshot (`schema.d.ts`), the combos and counts queries (`queries.ts`, with the count helpers in `counts.ts`), the dev and preview servers' `/data/` answers from the API (`devData.ts`), and the image origin, picture and screenshot host rules. |
| `src/data/` | The generated knife and glove catalog (`catalog.json`, read by `gloves.ts` and `knives.ts`), the game's indexes of its items (`viewer-items.json`, read by `src/viewer/viewerItems.ts`) and agent list (`agents.json`, read by `src/viewer/agents.ts`), and the pattern guides Credits lists (`pattern-guides.json`). |
| `src/assets/` | Images bundled with the site: logos, glove and knife type images, the home hero's pair renders (`hero/pairs/`) and the playground's teaser (`playground/`). |
| `src/test/` | Test helpers: the fake API, a fake viewer (`viewer.ts`) and a renderer for the whole site. Tests sit next to the code as `*.test.ts(x)`. |
| `og-image/` | The source of `public/og.jpg`, the site's own link-preview image, and how to make it again. |
| `CS2_FINISHES.md` | Why knife finish counts differ between knives in CS2. |

The `@` import alias points to `src/`.

## Pages and link previews

The app is one `index.html`, but the deployed site has a page per route (spec 022): `npm run prerender` writes `gloves.html`, `gloves/<type>.html`, `gloves/<type>/<finish>/combos.html` and the same for knives, `terms.html`, `privacy.html`, `credits.html` and `index.html` from the built `index.html`, each with its own title, description, canonical URL and Open Graph and Twitter tags, and its content as plain HTML in `#root` until the app replaces it. Pages serves each at its path without a redirect, and answers any other path with `404.html` and status 404. The app sets `document.title` with the same function, so a title is the same however the page was reached.

Titles and descriptions name the item as people search it, with "CS2" and without the " | ": "M9 Bayonet Tiger Tooth: 4 CS2 glove combos – Combo Skin" (spec 022, Implementation notes, 9). A combos page's HTML holds its summary line ("4 CS2 glove combos for the M9 Bayonet Tiger Tooth, best rated first."), each combo's screenshot as an `<img>` with the app's `srcset` and alt text (the first loaded at once, the others lazy, all out of sight until the app replaces them), its score, description and the conditions that aren't "Any", and a breadcrumb. Kind, type and combos pages start with the page's way back, a link one level up; its name and address and the breadcrumb's come from one function (`src/meta/trail.ts`, spec 046). Home's HTML holds the page's own words (`src/components/homeText.ts`). A test checks that each page shows every line of its HTML, so the HTML says no more than the page.

The link-preview image of a combos page is its best-rated combo's screenshot as a 1280 × 720 JPEG on the image host, which the publish makes and lists in `data/manifest.json`; without one, the site's own `/og.jpg`. A combos page without combos uses the finish's picture and has `noindex`, as `404.html` does. `sitemap.xml` lists home, the kind and type pages, the combos pages with combos and the three documents, with each combos page's screenshots as image entries; `robots.txt` names it and lets crawlers in everywhere, `/data/` included: a search engine that runs the app needs the data files to see the combos, and their `X-Robots-Tag: noindex` keeps the files themselves out of results. Indexable pages let search engines show their pictures large (`max-image-preview:large`). The head holds structured data (JSON-LD): `WebSite` on home, a `BreadcrumbList` on kind, type and combos pages, and an `ItemList` of the screenshots on combos pages; never a review, rating or product. Text from data is escaped, and no page has an inline script or style; a JSON-LD block never runs, so the CSP needs no change, and the publish's site check lets it through.

## Legal pages

The Terms of Usage, the Privacy Policy and the Credits page (spec 023) are data in `src/legal/`, rendered by `src/pages/legal/LegalDocumentView.tsx`.

- **Who runs the site** is one setting, `src/legal/operator.ts`: the name both texts and the footer use, and `legalIdentity`, `null` until the owner chooses to be named. Setting it to a name and address puts "run by <name>, <address>" in both texts.
- **The contact address**, `src/contact.ts`, is the site's only one: for partnerships, security reports, privacy requests and complaints. Both texts name it, and the home page's last section (`src/components/TalkSection.tsx`, spec 036) opens or copies it without writing it. Its Submit a Combo and Report a Bug open the site's forms.
- **Changing a text** needs a new version: add its date and the SHA-256 of its text to `src/legal/updated.json`. The tests fail on a changed text without one, and compare both texts with the wording approved in the spec (`src/legal/fixtures/`).
- **A new host** in the site's CSP (`deploy/tests/golden/_headers`) fails a test until the Privacy Policy names it (`PRIVACY_HOSTS`).
- **Pattern guides** on Credits come from `src/data/pattern-guides.json`, written from the pattern groups' sources by the API's `uv run python -m combo_api.patterns export-website`; never edit it by hand. Credits' licence texts match `THIRD_PARTY_NOTICES.md` (a test checks).
- **Credit for a combo idea.** The Terms promise it to people who ask and give a name. Once the combo is published, add the name they gave to `COMBO_IDEAS_FROM` (`src/legal/credits.ts`), which shows the section on Credits, and only then resolve the suggestion: its contact is deleted 90 days later. Never use an email address as the name; without a name, ask for one. A name that is removed later stays in this repository's history, as the Privacy Policy says.
- **`/licences.txt`** is written by the build (`scripts/licences.ts`): every npm package with code in the bundle, its version, licence and licence text. The dev server doesn't serve it.

## Data

**Knife and glove finishes** come from `catalog.json`: every knife and glove type in CS2 and every finish it can have, with its display name, the game's image URL and the key of our copy of the picture. It is generated from the game's item data by the API's catalog tooling, so never edit it by hand. To change the catalog, or the order types and finishes are shown in, see the Catalog section of [`api/README.md`](../api/README.md). The data comes from [ByMykel/CSGO-API](https://github.com/ByMykel/CSGO-API) under the MIT licence; see [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).

Type and finish slugs (`bloodhound`, `doppler-phase-2`) are the ones in the site's URLs, and they never change once assigned.

**Agents** come from `agents.json`, generated by the same tooling from the same data: each agent's definition index, name, team, the game's image URL and our copy's key, Counter-Terrorists first, then Terrorists, each by name. Only the 3D window uses it, to name and picture the agents the viewer can draw; it is in the window's own chunk. Never edit it by hand either.

**Combos** are not in the repository. The combos pages read the published combos of their finish from a data file on the site's own origin (`/data/gloves/{type}/{finish}.json`, `/data/knives/{type}/{finish}.json`) and show them in its order: highest rating first. The type and finish pages read every finish's count once (`/data/combo-counts.json`) and keep it for 5 minutes, like the combos; when a combos page loads, its finish's count is updated to match. A missing file is "not found": Pages answers it with the app's page, which is not JSON. In production the publish command writes these files from the API's public routes (`GET /{kind}/{type}/{finish}/combos` and `GET /combo-counts`), in exactly the API's shape; in development the dev server answers them from the same routes. Combos are added, rated and published in the admin dashboard ([`admin/`](../admin/README.md)).

## Publishing

The site is published from the back office Mac with `uv run --project deploy python -m combo_publish publish`: it builds this folder from the tip of `origin/main` with the production settings (`VITE_IMAGE_BASE_URL=https://img.combo.skin`, `VITE_VIEWER_ORIGIN=https://view.combo.skin`, `VITE_SITE_ORIGIN=https://combo.skin`), adds the data files and the `_headers` file (security headers and the Content Security Policy), uploads new images to `img.combo.skin`, and deploys to Cloudflare Pages. A merge goes live on the next publish. See [`deploy/README.md`](../deploy/README.md) for the command, the headers and the runbooks.

- **Fonts.** Montserrat is bundled from `@fontsource/montserrat` (weights 400 to 700, Latin), as the admin does; the site loads nothing from Google's font hosts, as its CSP requires.
- **After a new deployment**, a page loaded from the older one may ask for a lazy chunk that is gone; it then reloads once (`src/staleChunks.ts`). A second failure in the same visit shows the error.
