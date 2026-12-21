import type { ComboItem, Kind, PublicCombo } from '@/api/client'

/** "Karambit | Doppler (Ruby)". */
export function itemName(item: ComboItem): string {
  return `${item.type_name} | ${item.display_name}`
}

/** A finish without a float range (Vanilla) has no float or pattern to choose. */
function hasNoFloat(item: ComboItem): boolean {
  return item.float_min === null
}

/** "0 - 0.01"; "Any" without a range; "None" for a finish that has no float. */
export function floatRange(item: ComboItem): string {
  if (hasNoFloat(item)) return 'None'
  if (item.float_from === null || item.float_to === null) return 'Any'
  return `${item.float_from} - ${item.float_to}`
}

/**
 * "2, 179"; "Blue Gem · 387" when the seeds come from a pattern group; "Any" when any pattern
 * goes; "None" for a finish that has no float.
 */
export function patternSeeds(item: ComboItem): string {
  if (hasNoFloat(item)) return 'None'
  if (item.seeds.length === 0) return 'Any'
  const seeds = item.seeds.join(', ')
  return item.pattern_group ? `${item.pattern_group.name} · ${seeds}` : seeds
}

/** "combo" or "combos", for a count shown beside it. */
export function comboWord(count: number): string {
  return count === 1 ? 'combo' : 'combos'
}

/** "15 combos", "1 combo", or "No combos yet". */
export function comboCount(count: number): string {
  if (count === 0) return 'No combos yet'
  return `${count} ${comboWord(count)}`
}

/** What a finish's combos are paired with: a glove finish's combos are knives. */
export function pairedWith(kind: Kind): 'knife' | 'glove' {
  return kind === 'gloves' ? 'knife' : 'glove'
}

/** A combo card's pattern and float lines, glove first. */
export function comboConditions(combo: PublicCombo): [label: string, value: string][] {
  return [
    ['Glove Pattern', patternSeeds(combo.glove)],
    ['Knife Pattern', patternSeeds(combo.knife)],
    ['Glove Float', floatRange(combo.glove)],
    ['Knife Float', floatRange(combo.knife)],
  ]
}

/** A combo screenshot's alt text, the page's own item first: "M9 Bayonet Tiger Tooth with Driver
 * Gloves Overtake, CS2 combo". Names as people search them, without the " | ". */
export function comboAlt(own: ComboItem, other: ComboItem): string {
  return `${own.type_name} ${own.display_name} with ${other.type_name} ${other.display_name}, CS2 combo`
}

/** "Specialist Gloves | Mogul" as people search it: "Specialist Gloves Mogul". Search engines read
 * " | " in a title as the start of the site's name and may cut what follows. */
export function plainName(name: string): string {
  return name.replace(/\s*\|\s*/g, ' ')
}

/** The line under a combos page's heading, in the app and its prerendered HTML: how many, for which
 * finish, named as people search it. "4 CS2 glove combos for the M9 Bayonet Tiger Tooth, best rated
 * first." The best rated are named in the page's description only. */
export function comboSummary(kind: Kind, name: string, count: number): string {
  if (count === 0) return comboCount(0)
  const lead = `${count} CS2 ${pairedWith(kind)} ${comboWord(count)} for the ${plainName(name)}`
  return count === 1 ? `${lead}.` : `${lead}, best rated first.`
}
