/** The prerender (spec 022): from the built `index.html` and the site's data folder, one HTML file
 * per route with its own title, description, canonical URL and link-preview tags, and its content
 * as plain HTML inside `#root` until the app replaces it; plus `404.html`, `sitemap.xml` and
 * `robots.txt`.
 *
 * It reads only the built commit (its catalog and documents, bundled here), the data files and
 * `data/manifest.json`, which gives the site and image origins and the preview JPEG of each finish
 * that the publish uploaded. Run by `npm run prerender -- <site folder>` (scripts/prerender.mjs)
 * from the publish and the merge deploy alike. Every text from data is escaped; the pages get no
 * inline script and no style. */
import type { Kind, PublicCombo } from '@/api/client'
import { comboCount, comboWord, floatRange, itemName, patternSeeds } from '@/components/comboText'
import { PLAYGROUND_HEADING, PLAYGROUND_LINE } from '@/components/playgroundText'
import { gloveTypes, knifeTypes, type Finish } from '@/data'
import { CREDITS } from '@/legal/credits'
import { longDate, safeHref, type Block, type Inline, type LegalDocument } from '@/legal/document'
import { PRIVACY } from '@/legal/privacy'
import { TERMS } from '@/legal/terms'
import { START, pairName } from '@/viewer/pair'
import { HOME_TITLE, SITE_NAME, pageTitle, pairedWith, type Page } from './titles'

/** Descriptions stay under 160 characters, which search engines show in full. */
export const MAX_DESCRIPTION = 155
const KINDS: readonly Kind[] = ['gloves', 'knives']
const SLUG = /^[a-z0-9][a-z0-9-]*$/
/** A preview JPEG's key in the image bucket: `og/<combo id>/<version id>.jpg`. */
const PREVIEW_KEY = /^og\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.jpg$/
/** A catalog picture's key, as `api/src/combo_api/catalog/images.py` makes it. */
const COPY_KEY = /^catalog\/[0-9a-f]{32}\.png$/
const MANIFEST = 'data/manifest.json'

export interface ItemType {
  id: string
  name: string
  finishes: Finish[]
}

export interface Catalog {
  gloves: ItemType[]
  knives: ItemType[]
}

/** The site folder: `read` gives a file's text, or null if there is none. */
export interface Files {
  read(path: string): string | null
  write(path: string, body: string): void
}

export interface Options {
  /** The built commit's catalog; the bundled one by default. */
  catalog?: Catalog
  /** Catalog picture keys that are not on the image host: their pages use the site image. */
  missingCopies?: Iterable<string>
}

export const DOCUMENTS: readonly { path: string; doc: LegalDocument }[] = [
  { path: '/terms', doc: TERMS },
  { path: '/privacy', doc: PRIVACY },
  { path: '/credits', doc: CREDITS },
]

interface Image {
  url: string
  width: number
  height: number
  type: 'image/jpeg' | 'image/png'
  card: 'summary' | 'summary_large_image'
}

interface Head {
  title: string
  description: string
  /** The route's path, or null for the 404 page, which has no canonical URL. */
  path: string | null
  noindex: boolean
  image: Image
}

interface Origins {
  site: string
  images: string
  previews: Map<string, string>
}

export function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!,
  )
}

const esc = escapeHtml

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function httpsUrl(name: string, value: unknown, origin: boolean): string {
  let url: URL
  try {
    url = new URL(String(value))
  } catch {
    throw new Error(`${MANIFEST}: ${name} is not a URL`)
  }
  const exact = origin ? url.origin : `${url.origin}${url.pathname.replace(/\/$/, '')}`
  if (url.protocol !== 'https:' || exact !== value || url.search || url.hash || url.username) {
    throw new Error(`${MANIFEST}: ${name} must be an https ${origin ? 'origin' : 'base URL'}`)
  }
  return exact
}

function readJson(files: Files, path: string): unknown {
  const text = files.read(path)
  if (text === null) throw new Error(`The site has no ${path}`)
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${path} is not valid JSON`)
  }
}

/** The origins the data was built for, and the preview JPEG of each finish's data file. A
 * manifest from before spec 022 has no previews: every combos page then uses the site image. */
function readManifest(files: Files): Origins {
  const manifest = readJson(files, MANIFEST)
  if (!isObject(manifest) || !isObject(manifest.origins)) {
    throw new Error(`${MANIFEST} has no origins`)
  }
  const previews = new Map<string, string>()
  const listed = manifest.previews ?? {}
  if (!isObject(listed)) throw new Error(`${MANIFEST}: previews is not an object`)
  for (const [path, key] of Object.entries(listed)) {
    if (typeof key !== 'string' || !PREVIEW_KEY.test(key)) {
      throw new Error(`${MANIFEST}: the preview of ${path} is not a preview key`)
    }
    previews.set(path, key)
  }
  return {
    site: httpsUrl('origins.site', manifest.origins.site, true),
    images: httpsUrl('origins.images', manifest.origins.images, false),
    previews,
  }
}

function dataPath(kind: Kind, type: string, finish: string): string {
  return `data/${kind}/${type}/${finish}.json`
}

/** A finish's combos, best rated first, as its data file lists them. */
function readCombos(files: Files, path: string): PublicCombo[] {
  const combos = readJson(files, path)
  if (!Array.isArray(combos)) throw new Error(`${path} is not a list of combos`)
  return combos as PublicCombo[]
}

/** "/gloves/specialist" is written as "gloves/specialist.html", which Pages serves at that path
 * without a redirect; "/" is "index.html". */
function fileOf(path: string): string {
  return path === '/' ? 'index.html' : `${path.slice(1)}.html`
}

function clip(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text
  const cut = text.slice(0, MAX_DESCRIPTION - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > MAX_DESCRIPTION / 2 ? cut.slice(0, space) : cut).replace(/[\s,.:;|–-]+$/, '')}…`
}

/** `lead`, then `intro` and as many of `named` as fit, best first; just `lead` if none fits. */
function describe(lead: string, intro: string, named: string[]): string {
  let text = ''
  for (const name of new Set(named)) {
    const next = text ? `${text}, ${name}` : `${lead}${intro}${name}`
    if (next.length + 1 > MAX_DESCRIPTION) break
    text = next
  }
  return clip(text ? `${text}.` : `${lead}.`)
}

function byRating<T extends { combo: PublicCombo }>(list: T[]): T[] {
  return [...list].sort((a, b) => b.combo.rating - a.combo.rating)
}

function headTags(head: Head, site: string): string {
  const canonical = head.path === null ? null : `${site}${head.path}`
  const property = (name: string, value: string | number) =>
    `<meta property="${name}" content="${esc(String(value))}">`
  const tags = [
    `<title>${esc(head.title)}</title>`,
    `<meta name="description" content="${esc(head.description)}">`,
    ...(canonical ? [`<link rel="canonical" href="${esc(canonical)}">`] : []),
    ...(head.noindex ? ['<meta name="robots" content="noindex">'] : []),
    property('og:site_name', SITE_NAME),
    property('og:type', 'website'),
    property('og:title', head.title),
    property('og:description', head.description),
    ...(canonical ? [property('og:url', canonical)] : []),
    property('og:image', head.image.url),
    property('og:image:width', head.image.width),
    property('og:image:height', head.image.height),
    property('og:image:type', head.image.type),
    `<meta name="twitter:card" content="${head.image.card}">`,
  ]
  return tags.join('\n    ')
}

const TITLE_TAG = /<title>[^<]*<\/title>/g
const ROOT = '<div id="root"></div>'

function checkTemplate(template: string): void {
  if ((template.match(TITLE_TAG) ?? []).length !== 1) {
    throw new Error('The built index.html has no single <title> to replace')
  }
  if (template.split(ROOT).length !== 2) {
    throw new Error(`The built index.html has no single empty ${ROOT} to fill`)
  }
}

function fill(template: string, head: string, body: string): string {
  const [before, after] = template.split(ROOT)
  return `${before.replace(TITLE_TAG, () => head)}<div id="root">${body}</div>${after}`
}

// The content of each page, as plain HTML.

function link(href: string, text: string): string {
  return `<a href="${esc(href)}">${esc(text)}</a>`
}

function inlineHtml(part: Inline): string {
  if (typeof part === 'string') return esc(part)
  if ('bold' in part) return `<strong>${esc(part.bold)}</strong>`
  const href = safeHref(part.href)
  if (!href) return esc(part.text)
  const rel = href.startsWith('https://') ? ' rel="noreferrer"' : ''
  return `<a href="${esc(href)}"${rel}>${esc(part.text)}</a>`
}

function blockHtml(block: Block): string {
  switch (block.kind) {
    case 'p':
      return `<p>${block.content.map(inlineHtml).join('')}</p>`
    case 'list':
      return `<ul>${block.items.map((item) => `<li>${item.map(inlineHtml).join('')}</li>`).join('')}</ul>`
    case 'licence':
      return `<details><summary>${esc(block.summary)}</summary><pre>${esc(block.text.trim())}</pre></details>`
  }
}

function documentHtml(doc: LegalDocument): string {
  const parts = [`<h1>${esc(doc.title)}</h1>`]
  if (doc.updated) {
    parts.push(`<p>Last updated: <time datetime="${esc(doc.updated)}">${esc(longDate(doc.updated))}</time></p>`)
  }
  parts.push(...(doc.intro ?? []).map(blockHtml))
  for (const section of doc.sections) {
    parts.push(
      `<section><h2 id="${esc(section.id)}">${esc(section.heading)}</h2>${section.blocks.map(blockHtml).join('')}</section>`,
    )
  }
  return `<article>${parts.join('')}</article>`
}

interface FinishPage {
  kind: Kind
  type: ItemType
  finish: Finish
  path: string
  data: string
  combos: PublicCombo[]
}

export function prerenderSite(files: Files, options: Options = {}): string[] {
  const catalog = options.catalog ?? { gloves: gloveTypes, knives: knifeTypes }
  const missing = new Set(options.missingCopies ?? [])
  const template = files.read('index.html')
  if (template === null) throw new Error('The site has no index.html')
  checkTemplate(template)
  const origins = readManifest(files)
  const siteImage: Image = {
    url: `${origins.site}/og.jpg`,
    width: 1200,
    height: 630,
    type: 'image/jpeg',
    card: 'summary_large_image',
  }

  const finishes: FinishPage[] = []
  for (const kind of KINDS) {
    for (const type of catalog[kind]) {
      for (const finish of type.finishes) {
        if (!SLUG.test(type.id) || !SLUG.test(finish.id)) {
          throw new Error(`The catalog has a slug that is not a path: ${type.id}/${finish.id}`)
        }
        const data = dataPath(kind, type.id, finish.id)
        finishes.push({
          kind,
          type,
          finish,
          path: `/${kind}/${type.id}/${finish.id}/combos`,
          data,
          combos: readCombos(files, data),
        })
      }
    }
  }
  const known = new Set(finishes.map((one) => one.path))

  const written: string[] = []
  const sitemap: string[] = []
  const write = (path: string, body: string) => {
    files.write(path, body)
    written.push(path)
  }
  const page = (head: Head, body: string, listed: boolean) => {
    if (head.path !== null && listed) sitemap.push(`${origins.site}${head.path}`)
    write(head.path === null ? '404.html' : fileOf(head.path), fill(template, headTags(head, origins.site), body))
  }
  const title = (of: Page) => pageTitle(of)

  // The combos pages.
  const own = (kind: Kind, combo: PublicCombo) => (kind === 'gloves' ? combo.glove : combo.knife)
  const other = (kind: Kind, combo: PublicCombo) => (kind === 'gloves' ? combo.knife : combo.glove)
  const otherKind = (kind: Kind): Kind => (kind === 'gloves' ? 'knives' : 'gloves')
  for (const one of finishes) {
    const { kind, type, finish, combos } = one
    const name = `${type.name} | ${finish.name}`
    const count = combos.length
    const paired = pairedWith(kind)
    let image = siteImage
    const preview = origins.previews.get(one.data)
    if (count > 0 && preview) {
      image = { url: `${origins.images}/${preview}`, width: 1280, height: 720, type: 'image/jpeg', card: 'summary_large_image' }
    } else if (count === 0 && COPY_KEY.test(finish.image_key) && !missing.has(finish.image_key)) {
      image = { url: `${origins.images}/${finish.image_key}`, width: 512, height: 384, type: 'image/png', card: 'summary' }
    }
    const description =
      count > 0
        ? describe(
            `${count} ${paired} ${comboWord(count)} for ${name}`,
            ', best rated first: ',
            combos.map((combo) => `${itemName(other(kind, combo))} (${combo.rating})`),
          )
        : clip(`No ${paired} combos for ${name} yet. ${SITE_NAME} pairs CS2 knives and gloves, rated, with screenshots.`)
    const cards = combos.map((combo) => {
      const item = other(kind, combo)
      const target = `/${otherKind(kind)}/${item.type_slug}/${item.finish_slug}/combos`
      const heading = known.has(target) ? link(target, itemName(item)) : esc(itemName(item))
      const conditions = [
        ['Glove Pattern', patternSeeds(combo.glove)],
        ['Knife Pattern', patternSeeds(combo.knife)],
        ['Glove Float', floatRange(combo.glove)],
        ['Knife Float', floatRange(combo.knife)],
      ]
      return [
        `<article><h2>${heading}</h2>`,
        `<p>Score: ${esc(String(combo.rating))}</p>`,
        combo.description ? `<p>${esc(combo.description).replace(/\n/g, '<br>')}</p>` : '',
        `<ul>${conditions.map(([label, value]) => `<li>${esc(label)}: ${esc(value)}</li>`).join('')}</ul>`,
        '</article>',
      ].join('')
    })
    page(
      { title: title({ page: 'combos', kind, name, count }), description, path: one.path, noindex: count === 0, image },
      [
        `<h1>${esc(name)}</h1>`,
        `<p>${esc(comboCount(count))}</p>`,
        ...cards,
        `<p>${link(`/${kind}/${type.id}`, type.name)} · ${link(`/${kind}`, kind === 'gloves' ? 'Gloves' : 'Knives')}</p>`,
      ].join(''),
      count > 0,
    )
  }

  // The type pages, the kind pages and home.
  const ofType = (kind: Kind, type: ItemType) =>
    finishes.filter((one) => one.kind === kind && one.type.id === type.id)
  for (const kind of KINDS) {
    const paired = pairedWith(kind)
    const singular = kind === 'gloves' ? 'glove' : 'knife'
    const pairedKind = otherKind(kind)
    for (const type of catalog[kind]) {
      const list = ofType(kind, type)
      const count = list.reduce((sum, one) => sum + one.combos.length, 0)
      const finishWord = list.length === 1 ? 'finish' : 'finishes'
      const best = byRating(list.flatMap((one) => one.combos.map((combo) => ({ one, combo }))))
      const description =
        count > 0
          ? describe(
              `${count} ${paired} ${comboWord(count)} for ${list.length} ${type.name} ${finishWord}`,
              ', best rated: ',
              best.map(({ one, combo }) => `${one.finish.name} with ${itemName(other(kind, combo))}`),
            )
          : clip(`${list.length} ${type.name} ${finishWord}. Pick one to find the ${pairedKind} that match it.`)
      page(
        { title: title({ page: 'type', name: type.name }), description, path: `/${kind}/${type.id}`, noindex: false, image: siteImage },
        [
          `<h1>${esc(type.name)}</h1>`,
          `<p>Pick a finish to find matching ${paired} combinations</p>`,
          `<ul>${list.map((one) => `<li>${link(one.path, one.finish.name)}: ${esc(comboCount(one.combos.length))}</li>`).join('')}</ul>`,
          `<p>${link(`/${kind}`, kind === 'gloves' ? 'Gloves' : 'Knives')}</p>`,
        ].join(''),
        true,
      )
    }

    const all = finishes.filter((one) => one.kind === kind)
    const count = all.reduce((sum, one) => sum + one.combos.length, 0)
    const best = byRating(all.flatMap((one) => one.combos.map((combo) => ({ combo }))))
    const types = catalog[kind]
    const description =
      count > 0
        ? describe(
            `${count} ${comboWord(count)} for ${types.length} ${singular} types`,
            ', best rated: ',
            best.map(({ combo }) => `${itemName(own(kind, combo))} with ${itemName(other(kind, combo))}`),
          )
        : clip(`Pick a ${singular} type to find matching ${paired} combinations on ${SITE_NAME}.`)
    const typeItems = types.map((type) => {
      const list = ofType(kind, type)
      const combos = list.reduce((sum, one) => sum + one.combos.length, 0)
      const finishWord = list.length === 1 ? 'finish' : 'finishes'
      return `<li>${link(`/${kind}/${type.id}`, type.name)}: ${list.length} ${finishWord}, ${combos} ${comboWord(combos)}</li>`
    })
    page(
      { title: title({ page: 'kind', kind }), description, path: `/${kind}`, noindex: false, image: siteImage },
      [
        `<h1>Search by ${kind}</h1>`,
        `<p>Pick a ${singular} type to find matching ${paired} combinations</p>`,
        `<ul>${typeItems.join('')}</ul>`,
        `<p>${link('/', SITE_NAME)}</p>`,
      ].join(''),
      true,
    )
  }

  const gloveSide = finishes.filter((one) => one.kind === 'gloves')
  const total = gloveSide.reduce((sum, one) => sum + one.combos.length, 0)
  page(
    {
      title: title({ page: 'home' }),
      description: describe(
        `The knives that match your CS2 gloves, and the gloves that match your knife${total > 0 ? `: ${total} rated ${comboWord(total)}` : ''}`,
        ', best rated: ',
        byRating(gloveSide.flatMap((one) => one.combos.map((combo) => ({ combo })))).map(
          ({ combo }) => `${itemName(combo.glove)} with ${itemName(combo.knife)}`,
        ),
      ),
      path: '/',
      noindex: false,
      image: siteImage,
    },
    [
      `<h1>${esc(HOME_TITLE)}</h1>`,
      `<p>${esc(comboCount(total))} of CS2 knives and gloves, rated, with screenshots, pattern seeds and floats.</p>`,
      `<ul><li>${link('/gloves', 'Search by gloves')}</li><li>${link('/knives', 'Search by knives')}</li></ul>`,
      `<h2>${esc(`${PLAYGROUND_HEADING.lead} ${PLAYGROUND_HEADING.accent}`)}</h2>`,
      `<p>${esc(PLAYGROUND_LINE)}</p>`,
      `<p>${esc(pairName(START))}</p>`,
    ].join(''),
    true,
  )

  for (const { path, doc } of DOCUMENTS) {
    page(
      { title: title({ page: 'document', title: doc.title }), description: clip(doc.description), path, noindex: false, image: siteImage },
      documentHtml(doc),
      true,
    )
  }

  page(
    {
      title: title({ page: 'not-found' }),
      description: `There is no page at this address on ${SITE_NAME}.`,
      path: null,
      noindex: true,
      image: siteImage,
    },
    [
      '<h1>Page not found</h1>',
      '<p>There is no page at this address.</p>',
      `<ul><li>${link('/', 'Home')}</li><li>${link('/gloves', 'Gloves')}</li><li>${link('/knives', 'Knives')}</li></ul>`,
    ].join(''),
    false,
  )

  write(
    'sitemap.xml',
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      // Home first, then each level of the site.
      ...sitemap
        .map((url, index) => ({ url, index, depth: url.split('/').length }))
        .sort((a, b) => a.depth - b.depth || a.index - b.index)
        .map(({ url }) => `  <url><loc>${esc(url)}</loc></url>`),
      '</urlset>',
      '',
    ].join('\n'),
  )
  write('robots.txt', `User-agent: *\nDisallow: /data/\n\nSitemap: ${origins.site}/sitemap.xml\n`)
  return written
}
