/** The visits, typed in from Cloudflare Web Analytics. It counts visits and not people. */
export interface Share {
  name: string
  visits: number
}

export interface Visits {
  total: number
  countries: Share[]
  devices: Share[]
  sources: Share[]
}

export type Boxes = Record<keyof Visits, string>
export type Problems = Partial<Boxes>

const LISTS = ['countries', 'devices', 'sources'] as const
/** Numbers such as 2.9k are rounded, so a list can add up to a little more than the total. */
const ROOM = 1.05

/** "2914", "2,914" or "2.9k"; null for anything else. */
function numberOf(text: string): number | null {
  if (/^(\d+|\d{1,3}(,\d{3})+)$/.test(text)) return Number(text.replaceAll(',', ''))
  const short = /^(\d+(?:\.\d+)?)([km])$/i.exec(text)
  return short && Math.round(Number(short[1]) * (short[2].toLowerCase() === 'k' ? 1000 : 1_000_000))
}

/** "Germany 412", one to a line. A string is the line that can't be read. */
function sharesOf(text: string): Share[] | string {
  const shares: Share[] = []
  for (const line of text.split('\n').map((one) => one.trim()).filter(Boolean)) {
    const found = /^(.*\S)\s+(\S+)$/.exec(line)
    const visits = found && numberOf(found[2])
    if (!found || visits === null) return line
    shares.push({ name: found[1], visits })
  }
  return shares
}

/** What the boxes say, and what is wrong with them. Null visits when they are all empty. */
export function visitsOf(boxes: Boxes): { visits: Visits | null; problems: Problems } {
  if (Object.values(boxes).every((text) => !text.trim())) return { visits: null, problems: {} }
  const total = numberOf(boxes.total.trim())
  const visits: Visits = { total: total ?? 0, countries: [], devices: [], sources: [] }
  const problems: Problems = {}
  for (const list of LISTS) {
    const shares = sharesOf(boxes[list])
    if (typeof shares === 'string') problems[list] = `Can’t read “${shares}”.`
    else {
      visits[list] = shares
      const sum = shares.reduce((all, one) => all + one.visits, 0)
      if (total && sum > total * ROOM) problems[list] = 'These are more than all visits.'
    }
  }
  if (!boxes.total.trim()) {
    if (!Object.keys(problems).length) problems.total = 'Add all visits, for the percentages.'
  } else if (!total) problems.total = 'Write a number, such as 2914.'
  return Object.keys(problems).length ? { visits: null, problems } : { visits, problems }
}
