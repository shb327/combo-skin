/** The fake API's bug reports: a list in memory, and how collecting goes. */
import type { components } from '../api/schema'
import type { Answer } from './fakeCatalog'

type Report = components['schemas']['ReportOut']
type Summary = components['schemas']['ReportSummary']

const PAGE = 50
const START = Date.parse('2026-12-14T10:00:00Z')

const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export class ReportStore {
  /** Newest first. */
  reports: Report[] = []
  /** What "Collect now" finds. */
  waiting: Partial<Report>[] = []
  state: Omit<Summary, 'new'> = {
    collecting: true,
    last_collected_at: '2026-12-14T10:05:00Z',
    last_error: null,
    unreadable: 0,
  }
  private made = 0

  /** Adds reports, each a minute newer than the last. */
  add(...reports: (Partial<Report> & { done?: boolean })[]) {
    for (const { done, ...report } of reports) {
      this.made += 1
      this.reports.unshift({
        id: idOf(this.made),
        description: `Report ${this.made}`,
        contact: null,
        browser: 'TestBrowser/1.0 (Test OS)',
        screen: null,
        window: null,
        received_at: new Date(START + this.made * 60_000).toISOString(),
        done_at: done ? '2026-12-14T12:00:00Z' : null,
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
      .filter((one) => status === 'all' || (one.done_at === null) === (status === 'new'))
    return [200, { reports: found.slice(0, PAGE), more: found.length > PAGE }]
  }

  summary(): Summary {
    return { new: this.reports.filter((one) => one.done_at === null).length, ...this.state }
  }

  collect(): Answer {
    if (!this.state.collecting) return [409, { detail: 'collecting_off' }]
    if (this.state.last_error === null) {
      this.add(...this.waiting)
      this.waiting = []
      this.state.last_collected_at = '2026-12-14T11:30:00Z'
    }
    return [200, this.summary()]
  }

  update(id: string, { done }: { done: boolean }): Answer {
    const report = this.reports.find((one) => one.id === id)
    if (!report) return [404, { detail: 'report_not_found' }]
    report.done_at = done ? (report.done_at ?? '2026-12-14T12:00:00Z') : null
    return [200, report]
  }

  remove(id: string): Answer {
    if (!this.reports.some((one) => one.id === id)) return [404, { detail: 'report_not_found' }]
    this.reports = this.reports.filter((one) => one.id !== id)
    return [204, null]
  }
}
