# Home hero: Studio pair

The home page's hero. It's one big studio shot of a gloves + knife pair from the library, with the heading and the two ways in (gloves, knives) beside it. Mockups and the framing sheet are on the design canvas: https://claude.ai/artifact/T8WHsypULgUXsHhAHVaWBR (boards "Studio pair" and "Render framing").

## Render spec

### Items

- **12 featured pairs**, taken from the library's combos, so the hero only shows pairs the site has.
  - Every glove type appears at least once (8 types, 12 slots).
  - 12 different knife types.
  - No finish appears twice.
  - Order them so neighbouring pairs differ in colour.
- **Per pair:** 1 gloves render and 1 knife render, made separately. The page lays one over the other, so a pair is never a single picture. That's 24 renders in all.
- **Door thumbnails:** 1 gloves render and 1 knife render, reused from the set. Suggested: a Sport Gloves finish and a Karambit finish, picked to differ from pair 1.
- **Launch:** you can ship with 6 pairs and add the rest later. Nothing in the layout depends on the count.

### Angle and framing

Both are 4:3 frames, centred, at one fixed camera setup per item kind. Every gloves render then shares the same pose and size, and so does every knife render.

| | Gloves | Knife |
|---|---|---|
| Pose | Both hands, backs up, fingers pointing right (toward the knife) | Side view, the finish's showcase side to camera, edge down, tip to the upper left on a 35–40° axis. Butterfly and Navaja open |
| Camera | 30° left of front, 15° above, long lens (about 20° field of view) | Square to the blade, long lens |
| Fill | Wider side fills the frame minus a 5% inset | Tip to pommel fills the frame minus a 4% inset |
| Master | 1600 × 1200 PNG with alpha | 1200 × 900 PNG with alpha |

- **Light:** studio light, the same for every item.
  - A soft key light from the upper left.
  - A white rim light from behind on the right.
  - Nothing coloured, so finishes keep their true colours.
- **Background:** cut-out, required. The gloves and knife overlap each other and sit on the page's own floor glow, so a background would show as a box.
- **No baked shadow or floor:** the page draws the glow in CSS.

### Files

| File | Size | Used for |
|---|---|---|
| `gloves-600.webp` | 600 × 450 | phones, tablets |
| `gloves-1200.webp` | 1200 × 900 | desktop, 3× phones |
| `knife-450.webp` | 450 × 338 | phones, tablets |
| `knife-900.webp` | 900 × 675 | desktop, 3× phones |
| `door-gloves-216.webp`, `door-knife-216.webp` | 216 × 162 | the door buttons (72 × 54 on screen) |

- **Format:** WebP with alpha, quality about 80.
- **Budget:** about 45 KB for `gloves-600` and 110 KB for `gloves-1200`; about 20 KB for `knife-450` and 50 KB for `knife-900`. That keeps the first pair on a phone under about 80 KB.
- **Naming:** one folder per pair, `hero/pairs/01/gloves-600.webp` and so on. The pair's names and links live in `heroPairs.ts` (below), not in the file names.

### Still or loop

Stills only. A loop would need a cut-out video. That means WebM with alpha for Chrome and Firefox plus HEVC with alpha for Safari: two encodes per item, several hundred KB each. That cost hits the first screen, which has to load fast. The motion comes from the page swapping pairs instead.

## Build notes

### Files

- `website/src/components/Hero.tsx`: rewritten. It no longer uses Swiper (Swiper stays for the search pages' `LINK_CAROUSEL`).
- `website/src/components/heroPairs.ts`: the 12 pairs. Shape:
  `{ gloves: { name, finish, srcSet }, knife: { name, finish, srcSet } }`
- `website/src/components/heroText.ts`: the heading, line and label. The prerendered HTML uses them too, as `playgroundText.ts` does.
- `website/src/assets/hero/`: the old 18 icons go; the renders replace them.

### Words

- **Label:** "CS2 glove + knife library" (mono)
- **Heading:** "Find your perfect **combo**"
- **Line:** "Gloves and knives that look good together. Pick a side to start."
- **Doors:** "Browse by gloves" and "Browse by knives", at medium weight (500), lighter than the heading. On phones the label wraps to two lines.
- **Pair caption:** the two names, e.g. "Sport Gloves + Skeleton Knife". It's plain text, not a link: the hero's only links are the two doors.

### Layout

There are three layouts. The two-column panel needs 1280 px: below that, the site's side padding leaves too little width beside 560 px of text.

| Width | Layout |
|---|---|
| < 768 | Stacked: label and heading, then the picture (6:5), then the two doors side by side |
| 768–1279 | Stacked, bigger: the picture at 16:9, doors 72 px tall with thumbnails |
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
        {/* two lines at every width: "Find your" / "perfect combo" */}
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
        <img src={doorGloves} alt="" className="hidden md:block w-[72px] h-[54px] object-contain" />
        <span className="flex-1 text-[15px] leading-5 md:text-[17px] md:leading-[22px] font-medium text-white">
          Browse by gloves
        </span>
        <span aria-hidden className="grid place-items-center size-9 md:size-11 rounded-lg bg-accent text-black
                     transition-transform group-hover:translate-x-[3px] group-focus-visible:translate-x-[3px]
                     motion-reduce:transition-none">{/* arrow icon */}</span>
      </Link>
      {/* /knives: the same */}
    </nav>

    {/* 3. Picture */}
    <div className="order-2 xl:order-none mt-5 xl:mt-0 relative overflow-hidden rounded-lg bg-white/5
                    xl:bg-transparent xl:rounded-none aspect-[6/5] md:aspect-video xl:aspect-auto
                    xl:col-start-2 xl:row-span-2 xl:flex xl:items-center">
      <div className="relative mx-auto h-full aspect-[27/25] xl:h-auto xl:w-full">
        <div aria-hidden className="absolute inset-x-[6%] top-[66%] h-[20%] rounded-[50%]
                                    bg-radial from-white/10 to-transparent to-70%" />
        {/* each pair is a layer; see Motion */}
        <img className="absolute left-0 top-[6%] w-[86%] h-auto" width={1200} height={900} … />
        <img className="absolute left-[36%] top-[25%] w-[65%] h-auto" width={900} height={675} … />
      </div>
      {/* caption and controls, below */}
    </div>
  </div>
</section>
```

- **Composition box:** 27:25. It holds the gloves and the knife at the same percentages at every width. In the panel it takes the picture column's width and is centred in the 600 px height: 528 × 489 at 1440 px, 368 × 341 at 1280 px. In the 6:5 and 16:9 picture areas it takes the full height and is centred.
- **Image `sizes`:**
  - Gloves: `(min-width: 1280px) 454px, (min-width: 768px) 360px, 72vw`
  - Knife: `(min-width: 1280px) 343px, (min-width: 768px) 270px, 54vw`

#### Caption and controls

**≥ 768 px:**
- One row along the bottom (`absolute inset-x-8 bottom-6 flex items-center justify-between`), lined up with the controls.
- Left: the pair's names in mono, `text-xs uppercase tracking-[0.06em] text-white/55`, with a green "+".
- Right: Previous, the counter "02 / 12" (`font-mono text-xs text-white/55 min-w-16 text-center`), Next, then Pause with `ml-2`. Each button: `size-11 rounded-lg bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white focus-visible:bg-white/12 focus-visible:text-white`.

**< 768 px:**
- Top row: Previous, the counter and Next on the left (`absolute left-1 top-1`), with Pause on the right. The buttons are `size-11` with no background.
- Bottom: the names (`absolute inset-x-3.5 bottom-3.5`, mono `text-[10px]`).

**Progress:** 12 segments, 2 px tall, `absolute inset-x-3.5 md:inset-x-8 bottom-0 grid grid-cols-12 gap-[3px] md:gap-1`.
- Seen: `bg-white/25`. To come: `bg-white/[0.08]`.
- Current: fills green from left to right over 5 s.

### Motion

- **Autoplay:** a new pair every 5 s. It runs only while all of these hold:
  - motion isn't reduced
  - the visitor hasn't pressed Pause
  - the pointer isn't over the picture and nothing in the hero has keyboard focus
  - the tab is visible
- **Swap:** the outgoing pair fades out (opacity, 250 ms). The incoming gloves come in from `-translate-x-6` and the knife from `translate-x-6`, both from opacity 0, over 500 ms `ease-out`, the knife 80 ms later. Use `transition-[opacity,translate]` on the two `img`s, driven by a `data-state` attribute.
- **Preload:** the next pair loads about 1 s before its turn (`new Image()` with the same `srcset` and `sizes`, then `decode()`). The swap waits for the decode, so a slow phone holds the current pair rather than showing a half-loaded one.
- **Progress fill:** the current segment fills with a 5 s linear `scaleX` animation. It pauses with the autoplay (`animation-play-state: paused`).
- **Reduced motion** (`motion-reduce:` and `matchMedia('(prefers-reduced-motion: reduce)')`):
  - No autoplay and no Pause button.
  - Previous and Next swap the pair at once, without sliding or fading.
  - The current segment shows solid green.
- **Phones:** a horizontal swipe on the picture (over 40 px) steps the pair too. The buttons stay for anyone who can't swipe.
- **Screen readers:** the caption is `aria-live="off"` while the pairs play on their own, and `"polite"` after Previous or Next. The Pause button's label switches between "Pause" and "Play".

### Interaction rules, as built

- **Hover:** Tailwind v4's `hover:` applies only on devices that can hover, so the rule "hover only with a mouse" holds already.
- **Focus:** every `hover:` has a matching `focus-visible:` (or `group-focus-visible:`), and there are no focus rings, as on the rest of the site.
- **Tap targets:** every control is at least 44 px: the doors are 64 px tall, the buttons `size-11`, and the links `min-h-11`.

### Loading

- **First pair:**
  - Both images are `loading="eager"` with `fetchPriority="high"`.
  - The prerendered HTML has a `<link rel="preload" as="image" imagesrcset imagesizes>` for each of them: they are the page's largest paint.
- **Door thumbnails:** eager, about 10 KB together.
- **Pairs 2–12:** loaded only by the preload above, never in the first load.
