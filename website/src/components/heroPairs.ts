/** The home hero's featured pairs: each one a render of the gloves holding the knife, made with
 * our own viewer, in the order the hero shows them. */

import { copyUrl, pictureUrl } from '@/api/images'
import { gloveTypes, knifeTypes, type GloveType, type KnifeType } from '@/data'

export type HeroItem = { name: string; wear: string | null; pattern: string | null; vanilla?: boolean }

/** Where the render sits on its stage, in percent: `x` and `w` of the stage's width, `y` of its
 * height; the render's height follows its own shape. `tilt` turns it, in degrees. */
export type Place = { x: number; y: number; w: number; tilt: number }

export type HeroPair = {
  caption: { gloves: string; knife: string }
  gloves: HeroItem
  knife: HeroItem
  /** `ratio` is the render's width over its height. */
  held: { src800: string; src1600: string; ratio: number }
  /** The doors' pictures: the catalog's pictures of these very gloves and knife. */
  door: { gloves: ItemPicture; knife: ItemPicture }
  /** On the desktop stage, 528:600 (the picture's column at 1440 px wide). */
  desktop: Place
  /** On the phone and tablet stage, 343:288 (the picture's panel at 375 px wide). */
  phone: Place
}

/** Every pair's two renders, by folder: `pairs/01/held-800.webp`, ... */
const files = import.meta.glob<string>('../assets/hero/pairs/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

function picture(folder: string, name: string) {
  const url = files[`../assets/hero/pairs/${folder}/${name}.webp`]
  if (!url) throw new Error(`Missing hero picture ${folder}/${name}.webp`)
  return url
}

/** An item's catalog picture, as the Browse pages show it: our copy, and the game's as fallback. */
export type ItemPicture = { src: string | null; fallback: string | null }

function itemPicture(kind: 'gloves' | 'knives', name: string): ItemPicture {
  const [type, finishName] = name.split(' | ')
  const types: GloveType[] | KnifeType[] = kind === 'gloves' ? gloveTypes : knifeTypes
  const finish = types.find((entry) => entry.name === type)?.finishes.find((entry) => entry.name === finishName)
  if (!finish) throw new Error(`No catalog picture for ${name}`)
  return { src: copyUrl(finish.image_key), fallback: pictureUrl(finish.image) }
}

/** The type: the part of a name before " | ". */
const typeOf = (name: string) => name.split(' | ')[0]

function pair(
  folder: string,
  gloves: HeroItem,
  knife: HeroItem,
  ratio: number,
  desktop: Place,
  phone: Place,
): HeroPair {
  return {
    caption: { gloves: typeOf(gloves.name), knife: typeOf(knife.name) },
    gloves,
    knife,
    held: { src800: picture(folder, 'held-800'), src1600: picture(folder, 'held-1600'), ratio },
    door: { gloves: itemPicture('gloves', gloves.name), knife: itemPicture('knives', knife.name) },
    desktop,
    phone,
  }
}

const vanilla = (name: string): HeroItem => ({ name, wear: null, pattern: null, vanilla: true })

// Wear tags from FT on are the recommended wear (where FN looks the same, the cheaper one); MW
// marks a wear still to be chosen.
export const HERO_PAIRS: HeroPair[] = [
  pair(
    '01',
    { name: "Sport Gloves | Pandora's Box", wear: 'FT', pattern: null },
    { name: 'Karambit | Doppler (Black Pearl)', wear: 'FN', pattern: null },
    3 / 2,
    { x: -2.56, y: 23, w: 98.86, tilt: -14 },
    { x: 7.58, y: 18.4, w: 84.84, tilt: -14 },
  ),
  pair(
    '02',
    { name: 'Sport Gloves | Hedge Maze', wear: 'FT', pattern: null },
    vanilla('M9 Bayonet | Vanilla'),
    4 / 5,
    { x: -2.08, y: -19.33, w: 113.64, tilt: 0 },
    { x: 11.95, y: -6.6, w: 77.84, tilt: 0 },
  ),
  pair(
    '03',
    { name: 'Specialist Gloves | Crimson Kimono', wear: 'FT', pattern: '560' },
    { name: 'Stiletto Knife | Doppler (Ruby)', wear: 'FN', pattern: null },
    1,
    { x: -11.02, y: -0.81, w: 115.6, tilt: 0 },
    { x: 13.7, y: 13.75, w: 72.7, tilt: 0 },
  ),
  pair(
    '04',
    { name: 'Driver Gloves | King Snake', wear: 'MW', pattern: null },
    vanilla('Talon Knife | Vanilla'),
    2110 / 2123,
    { x: -0.19, y: 2.17, w: 98.3, tilt: 0 },
    { x: 17.88, y: 1.04, w: 64.33, tilt: 0 },
  ),
  pair(
    '05',
    { name: 'Sport Gloves | Vice', wear: 'MW', pattern: null },
    { name: 'Butterfly Knife | Fade', wear: 'FN', pattern: '763' },
    1,
    { x: -22.54, y: -21.33, w: 134.85, tilt: 0 },
    { x: 6.71, y: -7.29, w: 88.05, tilt: 0 },
  ),
  pair(
    '06',
    { name: 'Moto Gloves | Spearmint', wear: 'MW', pattern: null },
    { name: 'Karambit | Gamma Doppler (Phase 2)', wear: 'FN', pattern: '350' },
    1,
    { x: 3.41, y: -5.5, w: 101.14, tilt: 0 },
    { x: 17.49, y: 7.64, w: 66.18, tilt: 0 },
  ),
  pair(
    '07',
    { name: 'Driver Gloves | Hand Sweaters', wear: 'MW', pattern: null },
    { name: 'Flip Knife | Gamma Doppler (Emerald)', wear: 'FN', pattern: null },
    1,
    { x: -9.47, y: 0, w: 111.55, tilt: 0 },
    { x: 10.2, y: 11.81, w: 72.89, tilt: 0 },
  ),
  pair(
    '08',
    { name: 'Specialist Gloves | Cloud Chaser', wear: 'MW', pattern: null },
    { name: 'Skeleton Knife | Doppler (Sapphire)', wear: 'FN', pattern: null },
    1,
    { x: -10.42, y: 0, w: 108.9, tilt: 0 },
    { x: 7.29, y: 11.81, w: 72.3, tilt: 0 },
  ),
  pair(
    '09',
    { name: 'Sport Gloves | Superconductor', wear: 'MW', pattern: null },
    { name: 'Karambit | Gamma Doppler (Phase 1)', wear: 'FN', pattern: '547' },
    1,
    { x: 13.26, y: 15, w: 79.55, tilt: 0 },
    { x: 23.03, y: 20.14, w: 53.94, tilt: 0 },
  ),
  pair(
    '10',
    { name: 'Moto Gloves | POW!', wear: 'MW', pattern: null },
    { name: 'Talon Knife | Doppler (Ruby)', wear: 'FN', pattern: null },
    1,
    { x: 8.52, y: 7.5, w: 89.02, tilt: 15 },
    { x: 20.7, y: 17.36, w: 58.31, tilt: 15 },
  ),
]

/** An item's second line in the hero's details. */
export function patternLine(item: HeroItem) {
  if (item.pattern) return `Pattern ${item.pattern}`
  return item.vanilla ? 'No finish' : 'No special pattern'
}

/** The render's text alternative: both items by name. */
export function heldAlt(pair: HeroPair) {
  const plain = (name: string) => name.replace(' | ', ' ')
  const knife = plain(pair.knife.name)
  // "an M9 Bayonet": read as "em nine".
  const article = /^([AEIOU]|M9)/.test(knife) ? 'an' : 'a'
  return `${plain(pair.gloves.name)} holding ${article} ${knife}`
}
