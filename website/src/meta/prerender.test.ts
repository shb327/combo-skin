import { describe, expect, it } from 'vitest'
import type { ComboCounts, PublicCombo } from '@/api/client'
import { gloveTypes, knifeTypes } from '@/data'
import { combo, item, screenshotOf } from '@/test/fakeApi'
import { MAX_DESCRIPTION, prerenderSite, type Catalog, type Files } from './prerender'

const SITE = 'https://combo.skin'
const IMAGES = 'https://img.combo.skin'
const COPY = (name: string) => `catalog/${name.padEnd(32, '0')}.png`

/** The built `index.html`, as Vite writes it. */
const TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>COMBO.SKIN</title>
    <script type="module" crossorigin src="/assets/index-a1.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-b2.css">
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`

const CATALOG: Catalog = {
  gloves: [
    {
      id: 'specialist',
      name: 'Specialist Gloves',
      finishes: [
        { id: 'mogul', name: 'Mogul', image: 'https://g/m', image_key: COPY('aa') },
        { id: 'crimson-kimono', name: 'Crimson Kimono', image: 'https://g/k', image_key: COPY('ab') },
      ],
    },
    {
      id: 'sport',
      name: 'Sport Gloves',
      finishes: [{ id: 'vice', name: 'Vice', image: 'https://g/v', image_key: COPY('ac') }],
    },
  ],
  knives: [
    {
      id: 'karambit',
      name: 'Karambit',
      finishes: [
        { id: 'fade', name: 'Fade', image: 'https://g/f', image_key: COPY('ba') },
        { id: 'doppler-ruby', name: 'Doppler (Ruby)', image: 'https://g/r', image_key: COPY('bb') },
      ],
    },
    {
      id: 'bayonet',
      name: 'Bayonet',
      finishes: [{ id: 'lore', name: 'Lore', image: 'https://g/l', image_key: COPY('bc') }],
    },
  ],
}

const MOGUL = item({
  type_slug: 'specialist',
  type_name: 'Specialist Gloves',
  finish_slug: 'mogul',
  display_name: 'Mogul',
  float_min: 0.06,
  float_max: 0.8,
  float_from: 0.06,
  float_to: 0.15,
})
const VICE = item({ type_slug: 'sport', type_name: 'Sport Gloves', finish_slug: 'vice', display_name: 'Vice' })
const FADE = item({
  type_slug: 'karambit',
  type_name: 'Karambit',
  finish_slug: 'fade',
  display_name: 'Fade',
  seeds: [412, 1000],
})
const LORE = item({ type_slug: 'bayonet', type_name: 'Bayonet', finish_slug: 'lore', display_name: 'Lore' })

const BEST = combo('c-best', 9.5, MOGUL, FADE, 'Green on green.', screenshotOf('c-best'))
const SECOND = combo('c-second', 8, MOGUL, LORE, null, screenshotOf('c-second'))
const THIRD = combo('c-third', 7, VICE, FADE, null, screenshotOf('c-third'))

interface Data {
  combos?: PublicCombo[]
  previews?: Record<string, string>
  manifest?: unknown
  template?: string
}

function countsOf(combos: PublicCombo[]): ComboCounts {
  const counts: ComboCounts = { gloves: {}, knives: {} }
  for (const one of combos) {
    for (const [kind, side] of [
      ['gloves', one.glove],
      ['knives', one.knife],
    ] as const) {
      const byType = (counts[kind][side.type_slug] ??= {})
      byType[side.finish_slug] = (byType[side.finish_slug] ?? 0) + 1
    }
  }
  return counts
}

/** A site folder as the publish leaves it before the prerender: the built page and the data. */
function site({
  combos = [BEST, SECOND, THIRD],
  previews = {
    'data/gloves/specialist/mogul.json': 'og/c-best/v0000000000a.jpg',
    'data/gloves/sport/vice.json': 'og/c-third/v0000000000a.jpg',
    'data/knives/karambit/fade.json': 'og/c-best/v0000000000a.jpg',
    'data/knives/bayonet/lore.json': 'og/c-second/v0000000000a.jpg',
  },
  manifest,
  template = TEMPLATE,
}: Data = {}): Files & { files: Map<string, string> } {
  const files = new Map<string, string>()
  files.set('index.html', template)
  files.set('data/combo-counts.json', JSON.stringify(countsOf(combos)))
  for (const [kind, side] of [
    ['gloves', 'glove'],
    ['knives', 'knife'],
  ] as const) {
    for (const type of CATALOG[kind]) {
      for (const finish of type.finishes) {
        const listed = combos
          .filter((one) => one[side].type_slug === type.id && one[side].finish_slug === finish.id)
          .sort((a, b) => b.rating - a.rating)
        files.set(`data/${kind}/${type.id}/${finish.id}.json`, JSON.stringify(listed))
      }
    }
  }
  files.set(
    'data/manifest.json',
    JSON.stringify(
      manifest ?? {
        format: 1,
        origins: { site: SITE, images: IMAGES, viewer: 'https://view.combo.skin' },
        previews,
        files: {},
      },
    ),
  )
  return {
    files,
    read: (path) => files.get(path) ?? null,
    write: (path, body) => {
      files.set(path, body)
    },
  }
}

function run(data: Data = {}, missingCopies: string[] = []) {
  const folder = site(data)
  const written = prerenderSite(folder, { catalog: CATALOG, missingCopies })
  return { folder, written, page: (path: string) => parse(folder.files.get(path)!) }
}

function parse(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html')
}

function meta(doc: Document, name: string): string | null {
  const found =
    doc.querySelector(`meta[property="${name}"]`) ?? doc.querySelector(`meta[name="${name}"]`)
  return found?.getAttribute('content') ?? null
}

function head(doc: Document) {
  return {
    title: doc.title,
    description: meta(doc, 'description'),
    canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null,
    robots: meta(doc, 'robots'),
    siteName: meta(doc, 'og:site_name'),
    type: meta(doc, 'og:type'),
    ogTitle: meta(doc, 'og:title'),
    ogDescription: meta(doc, 'og:description'),
    url: meta(doc, 'og:url'),
    image: meta(doc, 'og:image'),
    width: meta(doc, 'og:image:width'),
    height: meta(doc, 'og:image:height'),
    imageType: meta(doc, 'og:image:type'),
    card: meta(doc, 'twitter:card'),
  }
}

const ROUTE_PAGES = [
  'index.html',
  'gloves.html',
  'knives.html',
  'gloves/specialist.html',
  'gloves/sport.html',
  'knives/karambit.html',
  'knives/bayonet.html',
  'gloves/specialist/mogul/combos.html',
  'gloves/specialist/crimson-kimono/combos.html',
  'gloves/sport/vice/combos.html',
  'knives/karambit/fade/combos.html',
  'knives/karambit/doppler-ruby/combos.html',
  'knives/bayonet/lore/combos.html',
]
const DOCUMENT_PAGES = ['terms.html', 'privacy.html', 'credits.html']

const SITE_IMAGE = {
  image: `${SITE}/og.jpg`,
  width: '1200',
  height: '630',
  imageType: 'image/jpeg',
  card: 'summary_large_image',
}

describe('prerender: one page per route (criterion 1)', () => {
  it('writes a page at the path of every route, the 404 page, the sitemap and robots.txt', () => {
    const { written } = run()
    expect(written.sort()).toEqual(
      [...ROUTE_PAGES, ...DOCUMENT_PAGES, '404.html', 'sitemap.xml', 'robots.txt'].sort(),
    )
  })

  it("writes today's catalog as 701 route pages and the three documents", () => {
    const folder = {
      read: (path: string) =>
        path === 'index.html'
          ? TEMPLATE
          : path === 'data/manifest.json'
            ? JSON.stringify({ origins: { site: SITE, images: IMAGES } })
            : path === 'data/combo-counts.json'
              ? '{"gloves":{},"knives":{}}'
              : path.startsWith('data/')
                ? '[]'
                : null,
      write: () => {},
    }
    const written = prerenderSite(folder, { catalog: { gloves: gloveTypes, knives: knifeTypes } })
    const pages = written.filter((path) => path.endsWith('.html') && path !== '404.html')
    expect(pages).toHaveLength(704)
    expect(pages.filter((path) => !DOCUMENT_PAGES.includes(path))).toHaveLength(701)
  })

  it('gives every page its title, description, canonical and Open Graph tags', () => {
    const { page } = run()
    for (const path of [...ROUTE_PAGES, ...DOCUMENT_PAGES]) {
      const tags = head(page(path))
      const route = path === 'index.html' ? '/' : `/${path.replace(/\.html$/, '')}`
      expect(tags.canonical, path).toBe(`${SITE}${route}`)
      expect(tags.url, path).toBe(tags.canonical)
      expect(tags.siteName, path).toBe('Combo Skin')
      expect(tags.type, path).toBe('website')
      expect(tags.ogTitle, path).toBe(tags.title)
      expect(tags.description, path).toBeTruthy()
      expect(tags.description!.length, path).toBeLessThan(160)
      expect(tags.ogDescription, path).toBe(tags.description)
      expect(tags.image, path).toBeTruthy()
      expect(tags.width, path).toMatch(/^\d+$/)
      expect(tags.height, path).toMatch(/^\d+$/)
      expect(tags.imageType, path).toMatch(/^image\/(jpeg|png)$/)
      expect(tags.card, path).toMatch(/^summary(_large_image)?$/)
      // The template's own title is replaced, not repeated.
      expect(page(path).querySelectorAll('title')).toHaveLength(1)
    }
  })

  it('titles each kind of page as the design says', () => {
    const { page } = run()
    expect(page('index.html').title).toBe('Combo Skin: CS2 knife and glove combos')
    expect(page('gloves.html').title).toBe('Gloves – Combo Skin')
    expect(page('knives.html').title).toBe('Knives – Combo Skin')
    expect(page('gloves/specialist.html').title).toBe('Specialist Gloves finishes – Combo Skin')
    expect(page('gloves/specialist/mogul/combos.html').title).toBe(
      'Specialist Gloves | Mogul: 2 knife combos – Combo Skin',
    )
    expect(page('knives/bayonet/lore/combos.html').title).toBe(
      'Bayonet | Lore: 1 glove combo – Combo Skin',
    )
    expect(page('knives/karambit/doppler-ruby/combos.html').title).toBe(
      'Karambit | Doppler (Ruby): 0 glove combos – Combo Skin',
    )
    expect(page('terms.html').title).toBe('Terms of Usage – Combo Skin')
    expect(page('privacy.html').title).toBe('Privacy Policy – Combo Skin')
    expect(page('credits.html').title).toBe('Credits – Combo Skin')
  })

  it("names a combos page's best-rated pairings in its description", () => {
    const { page } = run()
    expect(head(page('gloves/specialist/mogul/combos.html')).description).toBe(
      '2 knife combos for Specialist Gloves | Mogul, best rated first: Karambit | Fade (9.5), ' +
        'Bayonet | Lore (8).',
    )
    expect(head(page('gloves/specialist.html')).description).toContain(
      'best rated: Mogul with Karambit | Fade',
    )
    expect(head(page('knives.html')).description).toContain(
      'best rated: Karambit | Fade with Specialist Gloves | Mogul',
    )
  })

  it('keeps a description under 160 characters however long the names', () => {
    const long = item({
      type_slug: 'bayonet',
      type_name: 'Bayonet',
      finish_slug: 'lore',
      display_name: 'An extraordinarily long finish name '.repeat(6),
    })
    const { page } = run({ combos: [combo('c1', 9, MOGUL, long), combo('c2', 8, MOGUL, FADE)] })
    for (const path of ['gloves/specialist/mogul/combos.html', 'knives/bayonet/lore/combos.html']) {
      const description = head(page(path)).description!
      expect(description.length, path).toBeLessThanOrEqual(MAX_DESCRIPTION)
      expect(description.length, path).toBeLessThan(160)
    }
  })

  it("puts a combos page's content in #root: heading, count, each combo, and its links", () => {
    const { page } = run()
    const root = page('gloves/specialist/mogul/combos.html').getElementById('root')!
    expect(root.querySelector('h1')?.textContent).toBe('Specialist Gloves | Mogul')
    expect(root.textContent).toContain('2 combos')
    const cards = [...root.querySelectorAll('article')]
    expect(cards.map((card) => card.querySelector('h2')?.textContent)).toEqual([
      'Karambit | Fade',
      'Bayonet | Lore',
    ])
    const first = cards[0].textContent!
    expect(first).toContain('Score: 9.5')
    expect(first).toContain('Green on green.')
    expect(first).toContain('Glove Pattern: Any')
    expect(first).toContain('Knife Pattern: 412, 1000')
    expect(first).toContain('Glove Float: 0.06 - 0.15')
    expect(first).toContain('Knife Float: Any')
    expect(cards[0].querySelector('h2 a')?.getAttribute('href')).toBe('/knives/karambit/fade/combos')
    const links = [...root.querySelectorAll('a')].map((link) => link.getAttribute('href'))
    expect(links).toContain('/gloves/specialist')
    expect(links).toContain('/gloves')
  })

  it('puts the heading, counts and links of the other pages in #root', () => {
    const { page } = run()
    const type = page('gloves/specialist.html').getElementById('root')!
    expect(type.querySelector('h1')?.textContent).toBe('Specialist Gloves')
    const finishes = [...type.querySelectorAll('li')].map((li) => li.textContent)
    expect(finishes).toEqual(['Mogul: 2 combos', 'Crimson Kimono: No combos yet'])
    expect(type.querySelector('a[href="/gloves/specialist/mogul/combos"]')).not.toBeNull()
    expect(type.querySelector('a[href="/gloves"]')).not.toBeNull()

    const kind = page('gloves.html').getElementById('root')!
    expect(kind.querySelector('h1')?.textContent).toBe('Search by gloves')
    expect([...kind.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Specialist Gloves: 2 finishes, 2 combos',
      'Sport Gloves: 1 finish, 1 combo',
    ])

    const home = page('index.html').getElementById('root')!
    expect(home.querySelector('h1')?.textContent).toBe('Combo Skin: CS2 knife and glove combos')
    expect(home.textContent).toContain('3 combos')
    expect(home.querySelector('a[href="/gloves"]')).not.toBeNull()
    expect(home.querySelector('a[href="/knives"]')).not.toBeNull()
    expect(home.querySelector('a[href="/gloves"]')?.textContent).toBe('Browse by gloves')
    // The playground's teaser, as the home page shows it.
    expect(home.querySelector('h2')?.textContent).toBe('Make your own combo')
    expect(home.textContent).toContain('Any gloves, any knife, in 3D. Start from our top pair and change one at a time.')
    expect(home.textContent).not.toContain('Sport Gloves | Hedge Maze with Karambit | Vanilla')
  })

  it("puts each document's full text in its page", () => {
    const { page } = run()
    const terms = page('terms.html').getElementById('root')!
    expect(terms.querySelector('h1')?.textContent).toBe('Terms of Usage')
    expect(terms.querySelectorAll('h2').length).toBeGreaterThan(3)
    expect(terms.textContent).toContain('These terms are the rules for using the site.')
    expect(head(page('privacy.html')).description).toBe(
      "What data Combo Skin's site touches, why, for how long, and your rights.",
    )
    const credits = page('credits.html').getElementById('root')!
    expect(credits.querySelector('details pre')?.textContent).toBeTruthy()
  })

  it('keeps the rest of the built page as it was', () => {
    const { folder } = run()
    const html = folder.files.get('gloves.html')!
    expect(html).toContain('<script type="module" crossorigin src="/assets/index-a1.js"></script>')
    expect(html).toContain('<link rel="stylesheet" crossorigin href="/assets/index-b2.css">')
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />')
  })

  it('stops on a built page without its title or root', () => {
    expect(() => run({ template: TEMPLATE.replace('<title>COMBO.SKIN</title>', '') })).toThrow(
      /title/,
    )
    expect(() => run({ template: TEMPLATE.replace('<div id="root"></div>', '') })).toThrow(/root/)
  })

  it('stops on a manifest without origins', () => {
    expect(() => run({ manifest: { format: 1 } })).toThrow(/origins/)
    expect(() =>
      run({ manifest: { origins: { site: 'http://combo.skin', images: IMAGES } } }),
    ).toThrow(/origins.site/)
  })
})

describe('prerender: text from data is escaped (criterion 2)', () => {
  const NASTY_TEXT = '<script>alert(1)</script>'
  const NASTY_NAME = 'A "&" <B>'

  function nasty() {
    const knife = item({
      type_slug: 'karambit',
      type_name: NASTY_NAME,
      finish_slug: 'fade',
      display_name: NASTY_TEXT,
      pattern_group: { slug: 'blue-gem', name: NASTY_NAME },
      seeds: [387],
    })
    const catalog: Catalog = {
      ...CATALOG,
      knives: [{ ...CATALOG.knives[0], name: NASTY_NAME }, CATALOG.knives[1]],
    }
    const folder = site({ combos: [combo('c1', 9, MOGUL, knife, NASTY_TEXT)] })
    prerenderSite(folder, { catalog })
    return folder.files
  }

  it('escapes names, descriptions and pattern group names in titles, meta tags and the body', () => {
    const files = nasty()
    const glovePage = files.get('gloves/specialist/mogul/combos.html')!
    const knifePage = files.get('knives/karambit/fade/combos.html')!
    for (const html of [glovePage, knifePage]) {
      expect(html).not.toContain(NASTY_TEXT)
      expect(html).not.toContain(NASTY_NAME)
    }
    // The title and meta tags of the knife's page hold the type name.
    const knife = parse(knifePage)
    expect(knife.title).toBe(`${NASTY_NAME} | Fade: 1 glove combo – Combo Skin`)
    expect(knifePage).toContain('<title>A &quot;&amp;&quot; &lt;B&gt; | Fade')
    expect(head(knife).ogTitle).toBe(knife.title)
    // The glove's page names the knife in its meta tags and shows the description and group.
    const glove = parse(glovePage)
    expect(head(glove).description).toContain(`${NASTY_NAME} | ${NASTY_TEXT}`)
    expect(glovePage).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    const card = glove.querySelector('#root article')!
    expect(card.querySelector('h2')?.textContent).toBe(`${NASTY_NAME} | ${NASTY_TEXT}`)
    expect(card.textContent).toContain(NASTY_TEXT)
    expect(card.textContent).toContain(`Knife Pattern: ${NASTY_NAME} · 387`)
  })

  it('writes no inline script and no style on any page', () => {
    const files = nasty()
    for (const [path, html] of files) {
      if (!path.endsWith('.html')) continue
      const doc = parse(html)
      const scripts = [...doc.querySelectorAll('script')]
      expect(scripts.every((script) => script.hasAttribute('src') && script.text === ''), path).toBe(
        true,
      )
      expect(doc.querySelectorAll('[style], style'), path).toHaveLength(0)
      expect(doc.querySelectorAll('#root script'), path).toHaveLength(0)
    }
  })
})

describe('prerender: link preview images (criterion 3)', () => {
  it("gives a combos page with combos its best combo's preview JPEG", () => {
    const { page } = run()
    expect(head(page('gloves/specialist/mogul/combos.html'))).toMatchObject({
      image: `${IMAGES}/og/c-best/v0000000000a.jpg`,
      width: '1280',
      height: '720',
      imageType: 'image/jpeg',
      card: 'summary_large_image',
      robots: null,
    })
    expect(head(page('knives/bayonet/lore/combos.html')).image).toBe(
      `${IMAGES}/og/c-second/v0000000000a.jpg`,
    )
  })

  it('names the preview the manifest records, so a new screenshot version is a new URL', () => {
    const { page } = run({
      previews: { 'data/gloves/specialist/mogul.json': 'og/c-best/v0000000000b.jpg' },
    })
    expect(head(page('gloves/specialist/mogul/combos.html')).image).toBe(
      `${IMAGES}/og/c-best/v0000000000b.jpg`,
    )
  })

  it('uses the site image for a page whose preview the manifest does not record', () => {
    const { page } = run({ previews: {} })
    expect(head(page('gloves/specialist/mogul/combos.html'))).toMatchObject(SITE_IMAGE)
    const { page: older } = run({
      manifest: { origins: { site: SITE, images: IMAGES, viewer: 'https://view.combo.skin' } },
    })
    expect(head(older('knives/karambit/fade/combos.html'))).toMatchObject(SITE_IMAGE)
  })

  it("uses the finish's picture, a summary card and noindex without combos", () => {
    const { page } = run()
    expect(head(page('gloves/specialist/crimson-kimono/combos.html'))).toMatchObject({
      image: `${IMAGES}/${COPY('ab')}`,
      width: '512',
      height: '384',
      imageType: 'image/png',
      card: 'summary',
      robots: 'noindex',
    })
  })

  it('uses the site image when the picture is not on the image host', () => {
    const { page } = run({}, [COPY('ab')])
    expect(head(page('gloves/specialist/crimson-kimono/combos.html'))).toMatchObject({
      ...SITE_IMAGE,
      robots: 'noindex',
    })
  })

  it('uses the site image on every other page', () => {
    const { page } = run()
    for (const path of ['index.html', 'gloves.html', 'knives/karambit.html', 'terms.html']) {
      expect(head(page(path)), path).toMatchObject({ ...SITE_IMAGE, robots: null })
    }
  })
})

describe('prerender: 404 page, sitemap and robots.txt (criteria 5 and 6)', () => {
  it('writes a 404 page that says so, with noindex', () => {
    const { page } = run()
    const doc = page('404.html')
    expect(doc.title).toBe('Page not found – Combo Skin')
    expect(head(doc).robots).toBe('noindex')
    expect(head(doc).canonical).toBeNull()
    const root = doc.getElementById('root')!
    expect(root.querySelector('h1')?.textContent).toBe('Page not found')
    expect([...root.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/gloves',
      '/knives',
    ])
  })

  it('lists home, the kind and type pages, combos pages with combos and the documents', () => {
    const { folder } = run()
    const xml = new DOMParser().parseFromString(folder.files.get('sitemap.xml')!, 'application/xml')
    expect(xml.querySelector('parsererror')).toBeNull()
    expect(xml.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    const urls = [...xml.getElementsByTagName('loc')].map((loc) => loc.textContent)
    expect(urls.sort()).toEqual(
      [
        `${SITE}/`,
        `${SITE}/gloves`,
        `${SITE}/knives`,
        `${SITE}/gloves/specialist`,
        `${SITE}/gloves/sport`,
        `${SITE}/knives/karambit`,
        `${SITE}/knives/bayonet`,
        `${SITE}/gloves/specialist/mogul/combos`,
        `${SITE}/gloves/sport/vice/combos`,
        `${SITE}/knives/karambit/fade/combos`,
        `${SITE}/knives/bayonet/lore/combos`,
        `${SITE}/terms`,
        `${SITE}/privacy`,
        `${SITE}/credits`,
      ].sort(),
    )
  })

  it('disallows /data/ and names the sitemap in robots.txt', () => {
    const { folder } = run()
    expect(folder.files.get('robots.txt')).toBe(
      `User-agent: *\nDisallow: /data/\n\nSitemap: ${SITE}/sitemap.xml\n`,
    )
  })
})
