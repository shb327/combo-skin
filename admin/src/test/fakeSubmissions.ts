/** The fake API's submissions: bug reports and suggested combos in memory, and how collecting them
 * goes. */
import type { components } from '../api/schema'
import { catalogAnswer, type Answer, type ComboStore, type Kind } from './fakeCatalog'

type Schemas = components['schemas']
type Report = Schemas['ReportOut']
type Summary = Schemas['SubmissionSummary']
type Pair = Schemas['SuggestedPair']
type Message = Schemas['SuggestionMessage']

const PAGE = 50
const START = Date.parse('2026-12-14T10:00:00Z')

const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export class ReportStore {
  /** Newest first. */
  reports: Report[] = []
  /** What "Collect now" finds. */
  waiting: Partial<Report>[] = []
  state: Omit<Summary, 'reports' | 'suggestions'> = {
    collecting: true,
    last_collected_at: '2026-12-14T10:05:00Z',
    last_error: null,
    unreadable: 0,
  }
  private made = 0

  /** Adds reports, each a minute newer than the last. */
  add(...reports: Partial<Report>[]) {
    for (const report of reports) {
      this.made += 1
      this.reports.unshift({
        id: idOf(this.made),
        description: `Report ${this.made}`,
        contact: null,
        browser: 'TestBrowser/1.0 (Test OS)',
        screen: null,
        window: null,
        received_at: new Date(START + this.made * 60_000).toISOString(),
        status: 'new',
        ...report,
      })
    }
    return this
  }

  list(query: URLSearchParams): Answer {
    const status = query.get('status') ?? 'new'
    const before = query.get('before')
    const start = before ? this.reports.findIndex((one) => one.id === before) + 1 : 0
    if (before && start === 0) return [404, { detail: 'report_not_found' }]
    const found = this.reports
      .slice(start)
      .filter((one) => status === 'all' || one.status === status)
    return [200, { reports: found.slice(0, PAGE), more: found.length > PAGE }]
  }

  counts(): Summary['reports'] {
    const having = (status: Report['status']) => this.reports.filter((one) => one.status === status).length
    return { new: having('new'), in_progress: having('in_progress') }
  }

  /** Collects what waits. False while collecting is off. */
  collect(): boolean {
    if (this.state.collecting && this.state.last_error === null) {
      this.add(...this.waiting)
      this.waiting = []
      this.state.last_collected_at = '2026-12-14T11:30:00Z'
    }
    return this.state.collecting
  }

  update(id: string, { status }: Schemas['ReportChange']): Answer {
    const report = this.reports.find((one) => one.id === id)
    if (!report) return [404, { detail: 'report_not_found' }]
    report.status = status
    return [200, report]
  }

  remove(id: string): Answer {
    if (!this.reports.some((one) => one.id === id)) return [404, { detail: 'report_not_found' }]
    this.reports = this.reports.filter((one) => one.id !== id)
    return [204]
  }
}

interface Sent extends Message {
  /** `<type>/<finish>`, also of a finish the catalog doesn't have. */
  gloves: string
  knife: string
}

export class SuggestionStore {
  /** Newest first. */
  sent: Sent[] = []
  private made = 0
  private combos: ComboStore

  constructor(combos: ComboStore) {
    this.combos = combos
  }

  /** Adds messages, each a minute newer than the last. */
  add(...messages: (Pick<Sent, 'gloves' | 'knife'> & Partial<Message> & { resolved?: boolean })[]) {
    for (const { resolved, ...message } of messages) {
      this.made += 1
      this.sent.unshift({
        id: idOf(5000 + this.made),
        description: null,
        contact: null,
        received_at: new Date(START + this.made * 60_000).toISOString(),
        resolved_at: resolved ? '2026-12-15T12:00:00Z' : null,
        ...message,
      })
    }
    return this
  }

  private finish(kind: Kind, slugs: string): Schemas['SuggestedFinish'] {
    const [type_slug, finish_slug] = slugs.split('/')
    const [status, found] = catalogAnswer(kind, type_slug, finish_slug)
    if (status !== 200) return { type_slug, finish_slug, item: null }
    const { display_name, image_url, fallback_image_url, active, item_type } = found as Schemas['FinishDetail']
    return {
      type_slug,
      finish_slug,
      item: { type_name: item_type.name, display_name, image_url, fallback_image_url, active },
    }
  }

  private pairs(): Pair[] {
    const grouped = new Map<string, Sent[]>()
    for (const one of this.sent) {
      const key = `${one.gloves} ${one.knife}`
      grouped.set(key, [...(grouped.get(key) ?? []), one])
    }
    return [...grouped.values()].map((sent) => {
      const [{ id, received_at, gloves, knife }] = sent
      const combo = this.combos.combos.find(
        (c) =>
          `${c.glove.type_slug}/${c.glove.finish_slug}` === gloves &&
          `${c.knife.type_slug}/${c.knife.finish_slug}` === knife,
      )
      const isNew = (one: Sent) => one.resolved_at === null
      return {
        gloves: this.finish('glove', gloves),
        knife: this.finish('knife', knife),
        combo: combo ? { id: combo.id, status: combo.status, rating: combo.rating } : null,
        count: sent.length,
        newest: { id, received_at },
        messages: [...sent.filter(isNew), ...sent.filter((one) => !isNew(one))]
          .slice(0, PAGE)
          .map(({ id, description, contact, received_at, resolved_at }) => ({
            id,
            description,
            contact,
            received_at,
            resolved_at,
          })),
      }
    })
  }

  private having(status: string) {
    return this.pairs().filter((pair) => status === 'all' || (pair.messages[0].resolved_at === null) === (status === 'new'))
  }

  list(query: URLSearchParams): Answer {
    const before = query.get('before')
    const found = this.having(query.get('status') ?? 'new')
    const start = before ? found.findIndex((pair) => pair.newest.id === before) + 1 : 0
    if (before && start === 0) return [404, { detail: 'suggestion_not_found' }]
    return [200, { pairs: found.slice(start, start + PAGE), more: found.length > start + PAGE }]
  }

  counts(): Summary['suggestions'] {
    return { new: this.having('new').length }
  }

  resolve({ ids, resolved }: Schemas['ResolveRequest']): Answer {
    const changed = this.sent.filter((one) => ids.includes(one.id) && (one.resolved_at === null) === resolved)
    for (const one of changed) one.resolved_at = resolved ? '2026-12-15T12:00:00Z' : null
    return [200, { changed: changed.length }]
  }

  remove(id: string): Answer {
    if (!this.sent.some((one) => one.id === id)) return [404, { detail: 'suggestion_not_found' }]
    this.sent = this.sent.filter((one) => one.id !== id)
    return [204]
  }
}
