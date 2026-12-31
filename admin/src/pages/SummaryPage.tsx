import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router'
import { PRIMARY, SECONDARY } from '../combos/styles'
import { QueryState } from '../combos/ui'
import { useStatsSummary } from '../stats/queries'
import { periodName, problemOf, yesterday, type Period } from '../stats/summary/period'
import { Sheet } from '../stats/summary/Sheet'
import type { Visits } from '../stats/summary/visits'

const settled = (image: HTMLImageElement) =>
  image.complete
    ? undefined
    : new Promise<void>((done) => {
        image.addEventListener('load', () => done(), { once: true })
        image.addEventListener('error', () => done(), { once: true })
      })

function periodOf(search: string): Period | null {
  const query = new URLSearchParams(search)
  const period = { first: query.get('first') ?? '', last: query.get('last') ?? '' }
  return problemOf(period, yesterday()) ? null : period
}

/** A report of the site's numbers (spec 047), made on the Stats page. The browser saves it as a
 * PDF; only the sheet is printed. Not the Reports page, which has the bug reports. */
export function SummaryPage() {
  const { search, state } = useLocation()
  const period = periodOf(search)
  const summary = useStatsSummary(period)
  // Typed in on the Stats page, and kept only in the browser's history entry.
  const visits = (state as { visits?: Visits } | null)?.visits ?? null
  const sheet = useRef<HTMLDivElement>(null)

  // The browser names the PDF after it.
  const title = period ? `Combo Skin, ${periodName(period)}` : 'Combo Skin admin'
  useEffect(() => {
    document.title = title
  }, [title])

  async function save() {
    await Promise.all([...sheet.current!.querySelectorAll('img')].map(settled))
    window.print()
  }

  return (
    <div className="min-h-screen bg-[#26262b] print:min-h-0 print:bg-white">
      <div className="sticky top-0 flex items-center justify-between gap-4 border-b border-white/10 bg-background px-6 py-3 print:hidden">
        <Link to="/stats" className={SECONDARY}>
          Back to Stats
        </Link>
        {summary.data && (
          <button type="button" className={PRIMARY} onClick={() => void save()}>
            Save as PDF
          </button>
        )}
      </div>
      {summary.data ? (
        <div ref={sheet} className="mx-auto w-[794px] py-8 print:m-0 print:py-0">
          <Sheet summary={summary.data} visits={visits} />
        </div>
      ) : (
        <div className="mx-auto max-w-[794px] px-6 py-4">
          {period ? (
            <QueryState error={summary.error} onRetry={() => void summary.refetch()} />
          ) : (
            <p role="alert" className="mt-4">
              No report for this address. Make one on the Stats page.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
