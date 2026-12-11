# Home hero: Studio pair

The home page's hero. It's one big studio shot of a gloves + knife pair from the library, the gloves holding the knife, with the heading and the two ways in (gloves, knives) beside it. The pairs change on their own every 5 s. Mockups and the framing sheet are on the design canvas: https://claude.ai/artifact/T8WHsypULgUXsHhAHVaWBR (boards "Studio pair" and "Render framing").

**Built** in spec 034 (`docs/specs/034-website-hero-studio-pair.md`). This doc is the design brief. Where the build differs from it (a camera and a place per pair, the Browse pictures, the motion's code, the sizes on wide screens, when autoplay stops), the spec's Implementation notes describe what shipped.

## Render spec

### Items

**10 featured pairs**, in this order. Each is a combo in the library, so the hero only shows pairs the site has.

| # | Gloves | Knife | Special pattern |
|---|---|---|---|
| 1 | Sport Gloves \| Pandora's Box | Karambit \| Doppler (Black Pearl) | none |
| 2 | Sport Gloves \| Hedge Maze | M9 Bayonet (Vanilla) | none |
| 3 | Specialist Gloves \| Crimson Kimono | Stiletto Knife \| Doppler (Ruby) | gloves, seed 560 |
| 4 | Driver Gloves \| King Snake | Talon Knife (Vanilla) | none |
| 5 | Sport Gloves \| Vice | Butterfly Knife \| Fade | knife, seed 763 |
| 6 | Moto Gloves \| Spearmint | Karambit \| Gamma Doppler (Phase 2) | knife, seed 350 |
| 7 | Driver Gloves \| Hand Sweaters | Flip Knife \| Gamma Doppler (Emerald) | none |
| 8 | Specialist Gloves \| Cloud Chaser | Skeleton Knife \| Doppler (Sapphire) | none |
| 9 | Sport Gloves \| Superconductor | Karambit \| Gamma Doppler (Phase 1) | knife, seed 547 |
| 10 | Moto Gloves \| POW! | Talon Knife \| Doppler (Ruby) | none |

- **Seeds:** a pair with a special pattern is rendered at that seed, so the picture shows the pattern the label names. The others render at seed 0.
- **Per pair, 1 render:** the held render for the picture, the gloves holding the knife. The two Browse buttons show the catalog's pictures of the same gloves and knife, as the Browse pages do, so they need no renders of their own.
- **Launch:** you can ship with fewer pairs and add the rest later. Nothing in the layout depends on the count.

### Held render

The reference is `held-01-pandoras-box-karambit-black-pearl` (2026-12-04), tilted further.

| | |
|---|---|
| Pose | One gloved hand gripping the knife, the whole pair in frame. Pair 1: fist upper right, blade running down to the lower left, toward the page's text and buttons |
| Camera | Pair 1 uses held-01's camera (`yaw=-150 pitch=-25 roll=-12 dist=2.8 fov=28`); the other pairs have their own (each render's JSON next to its PNG records it). Pair 1's extra 14° and pair 10's 15° are turned by the page in CSS rather than in the camera |
| A pose per pair | No single pose suits every knife, so each pair has its own camera, picked from a sheet of held views, and its own place, size and tilt in the panel for phones and desktop (set on the design canvas, copied to `heroPairs.ts`). The change between pairs works with any pose |
| Frame | A 2400 px master PNG with alpha: square for most pairs, 3:2 for pair 1, 4:5 for pair 2. Everything inside a 5% inset on every side, the glove's cuff included: a cuff cut by the frame's edge shows as a hard line in the panel |
| Light | Studio: a soft key light from the upper left and a white rim light from behind on the right, for every pair, with exposure and rim tuned a little per pair where a glove needed it (each render's JSON records it). The rim has to be strong enough that black handles and dark glove parts stand off a dark page (held-01's `rim 1.4` works). Nothing coloured, so finishes keep their true colours |
| Float | The wear tag on the page is the combo's recommended wear, not the render's float: often the cheapest wear that looks the same as a better one (pair 1's Pandora's Box looks the same in FT and FN, so the tag says FT). Render at any float that looks like the tagged wear; where wear shows, render inside that wear's range (FN under 0.07, MW 0.07–0.15, FT 0.15–0.38, WW 0.38–0.45, BS above 0.45). Vanilla knives have no float and no wear tag |
| Background | Transparent, no baked shadow or floor: the picture sits straight on the panel |

### Door renders

The two Browse buttons show the pair on screen, so each pair also needs:

- **Gloves:** both hands, backs up, as `gloves-pandoras-box` (`yaw=-25 pitch=15 palm=down`).
- **Knife:** side view, level, tip left, edge down, as `knife-karambit-black-pearl`.

Both have a transparent background and are cropped tight; the page fits them into a 72 × 54 box.

### Files

| File | Size | Budget | Used for |
|---|---|---|---|
| `held-800.webp` | 800 × 600 | ≤ 60 KB | phones, tablets |
| `held-1600.webp` | 1600 × 1200 | ≤ 160 KB | desktop, 3× phones |
| `door-gloves-216.webp` | 216 wide | ≤ 10 KB | Browse by gloves |
| `door-knife-216.webp` | 216 wide | ≤ 10 KB | Browse by knives |

- **Format:** WebP with alpha, quality about 80.
- **Naming:** one folder per pair, `hero/pairs/01/held-800.webp` and so on. Names, wear and patterns live in `heroPairs.ts` (below), not in the file names.

### Still or loop

Stills only. A loop would need a cut-out video. That means WebM with alpha for Chrome and Firefox plus HEVC with alpha for Safari: two encodes per pair, several hundred KB each. That cost hits the first screen, which has to load fast. The page makes the motion instead (below).

## Build notes

### Files

- `website/src/components/Hero.tsx`: rewritten. It no longer uses Swiper (Swiper stays for the search pages' `LINK_CAROUSEL`).
- `website/src/components/heroPairs.ts`: the 10 pairs, in the order above. Shape:
  ```ts
  {
    caption: { gloves: 'Sport Gloves', knife: 'Karambit' },
    gloves: { name: "Sport Gloves | Pandora's Box", wear: 'FT', pattern: null },
    knife: { name: 'Karambit | Doppler (Black Pearl)', wear: 'FN', pattern: null },
    held: { src800, src1600 },
    door: { gloves, knife },
  }
  ```
  - `pattern` is `null` for no special pattern, or the combo card's wording (as `patternSeeds` in `comboText.ts`): `'560'` for a seed, `'Blue Gem · 387'` for a pattern group.
  - A Vanilla knife has `wear: null` and `pattern: null`, and its name is the type alone: `{ name: 'M9 Bayonet | Vanilla', wear: null, pattern: null }`.
- `website/src/components/heroText.ts`: the heading, line and label. The prerendered HTML uses them too, as `playgroundText.ts` does.
- `website/src/assets/hero/`: the old 18 icons go; the renders replace them.

### Words

- **Label:** "CS2 glove + knife library" (mono)
- **Heading:** "Find your perfect **combo**", on two lines at every width: "Find your" / "perfect combo".
- **Line:** "Gloves and knives that look good together. Pick a side to start."
- **Doors:** "Browse by gloves" and "Browse by knives", at medium weight (500). On phones the label wraps to two lines.
- **Caption** (bottom of the picture): the two types only, "Sport Gloves **+** Karambit", at regular weight with a green "+". Plain text, not a link: the hero's only links are the two doors.
- **Details** (top-right corner of the picture, ≥ 1280 px only): one right-aligned column, per item:
  - the full name with the wear tag in green: "SPORT GLOVES | PANDORA'S BOX **FT**"
  - under it, smaller and dimmer: "No special pattern", or the pattern, e.g. "Pattern 560"
  - a Vanilla knife: "M9 BAYONET | VANILLA" with no wear tag, and "No finish" under it

### Layout

There are three layouts. The two-column panel needs 1280 px: below that, the site's side padding leaves too little width beside 560 px of text.

| Width | Layout |
|---|---|
| < 768 | Stacked: label and heading, then the picture (6:5), then the two doors side by side |
| 768–1279 | Stacked, bigger: the picture at 16:9, doors 72 px tall with pictures |
| ≥ 1280 | One panel, 600 px tall: text and doors on the left (560 px), the picture on the right |

The DOM order is text, doors, picture, so keyboard and screen-reader order reaches the doors before the picture's controls. Phones show the picture before the doors with `order-*`.

```tsx
<section className="px-4 md:px-16 lg:px-44 pt-6 md:pt-10 xl:pt-14">
  {/* no bottom padding: the playground's own py-8 md:py-16 makes the gap */}
  <div className="flex flex-col xl:grid xl:grid-cols-[560px_minmax(0,1fr)] xl:grid-rows-[1fr_auto]
                  xl:h-[600px] xl:rounded-lg xl:bg-white/5 xl:overflow-hidden">

    {/* 1. Text */}
    <div className="order-1 xl:order-none xl:col-start-1 xl:row-start-1 xl:pt-14 xl:pl-14">
      <p className="font-mono text-[11px] md:text-xs uppercase tracking-[0.08em] text-white/55">…label</p>
      <h1 className="mt-2.5 xl:mt-5 text-4xl leading-[46px] md:text-5xl md:leading-[58px]
                     xl:text-[56px] xl:leading-[68px] xl:tracking-[-0.01em] font-semibold text-white">
        Find your <br /> perfect{' '}
        <span className="text-accent font-bold border-r-4 border-accent bg-accent/10 px-2.5 xl:px-3.5 py-0.5">combo</span>
      </h1>
      <p className="mt-3 xl:mt-5 xl:max-w-[420px] text-base md:text-lg text-white/60">…line</p>
    </div>

    {/* 2. Doors */}
    <nav aria-label="Browse" className="order-3 xl:order-none mt-2 xl:mt-0 grid grid-cols-2 gap-2
                xl:grid-cols-1 xl:w-[360px] xl:col-start-1 xl:row-start-2 xl:pl-14 xl:pb-14 xl:box-content">
      <Link to="/gloves" className="group flex items-center gap-3.5 h-16 md:h-[72px] pl-3.5 md:pl-2 pr-2.5 md:pr-3.5
                     rounded-lg bg-white/[0.06] hover:bg-white/10 focus-visible:bg-white/10 transition-colors">
        <img src={pair.door.gloves} alt="" className="hidden md:block w-[72px] h-[54px] object-contain" />
        <span className="flex-1 text-[15px] leading-5 md:text-[17px] md:leading-[22px] font-medium text-white">
          Browse by gloves
        </span>
        <span aria-hidden className="grid place-items-center size-9 md:size-11 rounded-lg bg-accent text-black
                     transition-transform group-hover:translate-x-[3px] group-focus-visible:translate-x-[3px]
                     motion-reduce:transition-none">{/* arrow icon */}</span>
      </Link>
      {/* /knives: the same, with pair.door.knife */}
    </nav>

    {/* 3. Picture */}
    <div className="order-2 xl:order-none mt-5 xl:mt-0 relative overflow-hidden xl:overflow-visible
                    rounded-lg bg-white/5 xl:bg-transparent xl:rounded-none
                    aspect-[6/5] md:aspect-video xl:aspect-auto xl:col-start-2 xl:row-span-2">
      {/* the held render; one layer per pair while they change, see Motion */}
      <img className="absolute h-auto left-[2%] top-[6%] w-[96%]
                      md:left-1/2 md:top-[4%] md:h-[92%] md:w-auto md:-translate-x-1/2
                      xl:-left-[60px] xl:top-10 xl:h-auto xl:w-[calc(100%+72px)] xl:translate-x-0"
           width={1600} height={1200}
           sizes="(min-width: 1280px) 600px, (min-width: 768px) 440px, 96vw" … />
      {/* details, caption and controls, below */}
    </div>
  </div>
</section>
```

- **The picture at ≥ 1280 px** is 72 px wider than its column and starts 60 px to the left of it, so the blade reaches into the empty space beside the text. At 1440 px it's 600 × 450.
- **Below 1280 px** the picture box clips it: 96% wide on phones, 92% tall and centred on tablets.

#### Details, caption and controls

**Details (≥ 1280 px):** `absolute top-14 right-8 flex flex-col gap-2.5 text-right font-mono`, drawn above the picture so it can overlap the render.
- Name: `text-[10px] leading-[14px] tracking-[0.06em] uppercase text-white/75`, with the wear tag in `ml-1 text-accent`.
- Pattern: `mt-0.5 text-[9px] leading-3 tracking-[0.04em] text-white/50`.

**≥ 768 px:**
- One row along the bottom (`absolute inset-x-8 bottom-6 flex items-center justify-between`).
- Left: the caption, `text-base font-normal text-white/85`, the "+" in `text-accent font-medium`.
- Right: Previous, the counter "01 / 10" (`font-mono text-xs text-white/55 min-w-16 text-center`), Next, then Pause with `ml-2`. Each button: `size-11 rounded-lg bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white focus-visible:bg-white/12 focus-visible:text-white`.

**< 768 px:**
- Top row: Previous, the counter and Next on the left (`absolute left-1 top-1`), with Pause on the right. The buttons are `size-11` with no background.
- Bottom: the caption (`absolute inset-x-3.5 bottom-3 text-sm`).
- No details label: the corner holds Pause, and four small lines would crowd the render.

**Progress:** one segment per pair (10), 2 px tall, `absolute inset-x-3.5 md:inset-x-8 bottom-0 grid grid-cols-10 gap-[3px] md:gap-1`.
- Seen: `bg-white/25`. To come: `bg-white/[0.08]`.
- Current: fills green from left to right while the pair is on screen.

### Motion

#### Timing

- **First pair:** it shows at once with the page, with no entrance: it's the page's largest picture, and animating it in would delay it.
  - Its 5 s start when its picture has painted (`img.decode()` has resolved), not when the page started loading.
  - Pair 2 starts loading right after that, so at 5 s it's ready and the change starts on time.
  - At 5 s the change starts at once. There is no extra hold on the first pair.
- **Every pair after:** 5 s from the moment its entrance ends.
- **A slow phone:** if the next pair hasn't decoded at 5 s, the current one stays until it has, with its playback line segment full. No spinner.

#### The change

About 1.2 s from start to finish, all of it on `transform`, `opacity` and one mask position, so it stays smooth on phones. Times are from the moment the change starts.

| When | What | How |
|---|---|---|
| 0–280 ms | The current render leaves | Turns 6° further (to −20°), drifts 24 px up and to the right, fades out. `ease-in`, `cubic-bezier(0.4, 0, 1, 1)` |
| 0 ms | Progress | The current segment turns "seen" grey |
| 120–760 ms | The next render lands | Starts 8° less tilted, 32 px down and to the left, at 96% size and transparent, and settles into place: as if it swings in along the blade. `cubic-bezier(0.16, 1, 0.3, 1)`, a soft settle with no bounce |
| 160–480 ms | Caption | The old words slide 8 px up and fade, the new ones come up from 8 px below. The green "+" stays put |
| 200–440 ms | Door pictures | Cross-fade to the new pair's gloves and knife, so the Browse buttons always show the pair on screen |
| 200–680 ms | Details label | Each line resolves left to right through random mono letters (a short "decode"), lines 60 ms apart, the green wear tag last |
| 640–1240 ms | Glint | A narrow band of light crosses the new render once, from the knife tip to the fist, masked by the render's own shape so only the items catch it |
| 760 ms | Progress | The next segment starts filling: 5 s from here to the next change |

- **Previous button:** the same change, mirrored: the next render comes from the upper right, the current one leaves to the lower left.
- **Phones:** the same change, with the distances halved (12–16 px).
- **Desktop with a mouse (optional):** while the pointer is over the picture, the render leans up to 3° toward it (`perspective: 1000px` on a wrapper, eased over 200 ms). Autoplay is paused then anyway, so the lean never fights a change.

#### How to build it

- **Layers:** two stacked layers, current and next, each a wrapper holding the `img` and its glint. Run the timeline with the Web Animations API (`element.animate`), so one `change(direction)` function returns a promise, and pausing and reduced motion stay simple. Set `will-change: transform, opacity` on the two layers only while a change runs.
- **Glint:** a `div` over the render with `mask-image: url(<the same held file>)` and `mask-size: 100% 100%`, background `linear-gradient(115deg, transparent 40%, rgb(255 255 255 / 0.18) 50%, transparent 60%)` at `background-size: 250% 100%`. Animate `background-position` from 100% to 0%. The mask reuses the file already loaded, so nothing extra downloads.
- **Decode text:** the label is mono, so every letter has the same width and nothing shifts. The visible label is `aria-hidden`, and an `sr-only` copy holds the real text. Scramble from `A–Z 0–9 | /`.

#### Pausing

Autoplay runs only while all of these hold:
- motion isn't reduced
- the visitor hasn't pressed Pause
- the pointer isn't over the picture and nothing in the hero has keyboard focus
- the tab is visible

Pausing stops the progress fill where it is; resuming finishes the remaining time instead of starting the 5 s again. A change already running always finishes.

#### Reduced motion

`motion-reduce:` and `matchMedia('(prefers-reduced-motion: reduce)')`:
- No autoplay and no Pause button.
- Previous and Next swap the pair at once: no movement, no glint, no decode text. The words change directly.
- The current progress segment shows solid green.

#### Phones and screen readers

- **Swipe:** a horizontal swipe on the picture (over 40 px) steps the pair too. The buttons stay for anyone who can't swipe.
- **Screen readers:** the caption and the `sr-only` details are `aria-live="off"` while the pairs play on their own, and `"polite"` after Previous or Next. The Pause button's label switches between "Pause" and "Play".

### Interaction rules, as built

- **Hover:** Tailwind v4's `hover:` applies only on devices that can hover, so the rule "hover only with a mouse" holds already. The optional lean uses `@media (hover: hover)` too.
- **Focus:** every `hover:` has a matching `focus-visible:` (or `group-focus-visible:`), and there are no focus rings, as on the rest of the site.
- **Tap targets:** every control is at least 44 px: the doors are 64 px tall and the buttons `size-11`.

### Loading

- **First pair:**
  - The held render is `loading="eager"` with `fetchPriority="high"`.
  - The prerendered HTML has a `<link rel="preload" as="image" imagesrcset imagesizes>` for it: it's the page's largest paint.
  - The two door pictures are eager too, about 20 KB together.
- **Every pair after:** loaded during the pair before it (`new Image()` with the same `srcset` and `sizes`, then `decode()`), never in the first load.
