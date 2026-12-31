import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ERROR_TEXT, INPUT, PRIMARY, SECONDARY } from '../../combos/styles'
import { addDays, dateName, periodBefore, periodName, problemOf, yesterday, type Period } from './period'
import { visitsOf, type Boxes, type Problems, type Visits } from './visits'

const LENGTHS = ['7', '30', '90'] as const
type Choice = (typeof LENGTHS)[number] | 'dates'
const LISTS = [
  ['countries', 'Top countries', 'Germany 412'],
  ['devices', 'Devices', 'Desktop 1690'],
  ['sources', 'Top traffic sources', 'google.com 820'],
] as const

/** What the period is compared with, if anything. */
function comparison(period: Period, countedFrom: string | null): string {
  if (!countedFrom) return 'Nothing was counted yet.'
  if (period.first < countedFrom) return `Counting started on ${dateName(countedFrom)}. The days before it stay empty.`
  const before = periodBefore(period)
  return before.first < countedFrom
    ? "The period before this one wasn't fully counted, so no change is shown."
    : `Compared with ${periodName(before)}.`
}

/** Asks for the period of a report, and for the visits, which only the owner can look up. */
export function SummaryDialog({
  countedFrom,
  onCancel,
  onMake,
}: {
  countedFrom: string | null
  onCancel(): void
  onMake(period: Period, visits: Visits | null): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  const [latest] = useState(yesterday)
  const [choice, setChoice] = useState<Choice>('30')
  const [dates, setDates] = useState<Period>({ first: addDays(latest, -29), last: latest })
  const [boxes, setBoxes] = useState<Boxes>({ total: '', countries: '', devices: '', sources: '' })
  const [problems, setProblems] = useState<Problems>({})
  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    element?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus()
    return () => element?.close()
  }, [])

  const period = choice === 'dates' ? dates : { first: addDays(latest, 1 - Number(choice)), last: latest }
  const wrong = problemOf(period, latest)

  function make(event: FormEvent) {
    event.preventDefault()
    const read = visitsOf(boxes)
    setProblems(read.problems)
    if (!wrong && !Object.keys(read.problems).length) onMake(period, read.visits)
  }

  const field = (key: keyof Boxes) => ({
    id: `${id}-${key}`,
    value: boxes[key],
    'aria-invalid': Boolean(problems[key]),
    'aria-describedby': problems[key] ? `${id}-${key}-problem` : undefined,
    onChange: (event: { target: { value: string } }) => setBoxes({ ...boxes, [key]: event.target.value }),
  })
  const problem = (key: keyof Boxes) =>
    problems[key] && (
      <p id={`${id}-${key}-problem`} className={ERROR_TEXT}>
        {problems[key]}
      </p>
    )

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      className="m-auto w-[640px] max-w-[calc(100vw-2rem)] rounded-xl border border-white/15 bg-background p-6 text-white backdrop:bg-black/70"
    >
      <form noValidate onSubmit={make}>
        <h2 id={id} className="text-lg font-semibold">
          Make a report
        </h2>
        <div role="group" aria-label="Period" className="mt-4 flex flex-wrap gap-2">
          {[...LENGTHS, 'dates' as const].map((one) => (
            <button
              key={one}
              type="button"
              aria-pressed={one === choice}
              className={`${SECONDARY} aria-pressed:border-accent aria-pressed:text-accent`}
              onClick={() => setChoice(one)}
            >
              {one === 'dates' ? 'Two dates' : `Last ${one} days`}
            </button>
          ))}
        </div>
        {choice === 'dates' && (
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            {(['first', 'last'] as const).map((end) => (
              <label key={end}>
                {end === 'first' ? 'First day' : 'Last day'}
                <input
                  type="date"
                  className={INPUT}
                  max={latest}
                  value={dates[end]}
                  onChange={(event) => setDates({ ...dates, [end]: event.target.value })}
                />
              </label>
            ))}
          </div>
        )}
        <div aria-live="polite" className="mt-4">
          {wrong ? (
            <p className={ERROR_TEXT}>{wrong}</p>
          ) : (
            <>
              <p className="font-semibold">{periodName(period)}</p>
              <p className="mt-0.5 text-sm text-white/70">{comparison(period, countedFrom)}</p>
            </>
          )}
        </div>
        <div role="group" aria-labelledby={`${id}-visits`} className="mt-5 border-t border-white/10 pt-4 text-sm">
          <h3 id={`${id}-visits`} className="text-base font-semibold">
            Visits
          </h3>
          <p className="mt-0.5 text-white/70">
            Copy them from Cloudflare Web Analytics for the same dates, or leave them empty to leave this section out.
          </p>
          <label htmlFor={`${id}-total`} className="mt-3 block">
            All visits
          </label>
          <input inputMode="numeric" autoComplete="off" className={INPUT} {...field('total')} />
          {problem('total')}
          <div className="mt-3 grid grid-cols-3 gap-3">
            {LISTS.map(([key, label, example]) => (
              <div key={key} className="min-w-0">
                <label htmlFor={`${id}-${key}`}>{label}</label>
                <textarea
                  rows={5}
                  className={`${INPUT} resize-none text-[13px] whitespace-pre placeholder:text-white/35`}
                  placeholder={example}
                  {...field(key)}
                />
                {problem(key)}
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[13px] text-white/60">
            One to a line, with its visits. The report shows them as percentages.
          </p>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className={SECONDARY} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className={PRIMARY} disabled={Boolean(wrong)}>
            Make the report
          </button>
        </div>
      </form>
    </dialog>
  )
}
