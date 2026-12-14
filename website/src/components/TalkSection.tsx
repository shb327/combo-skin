/** The home page's last section: the invitation to partners, who reach us by email, Report a Bug,
 * whose row opens its form, and Submit a Combo, whose form isn't connected yet and opens on the dev
 * server only (spec 038). The address is never written here: "Email us" opens it and "Copy address" copies
 * it. */
import { useEffect, useId, useRef, useState, type ComponentType, type RefObject } from 'react'
import type { IconType } from 'react-icons'
import { FiAlertCircle, FiArrowRight, FiCheck, FiCopy, FiMail, FiPlusCircle, FiX } from 'react-icons/fi'
import { CONTACT_EMAIL } from '@/contact'
import { ReportBug } from './ReportBug'
import { SubmitCombo } from './SubmitCombo'

/** How long "Copy address" shows what came of a click. */
const RESULT_MS = 2000

// Focus shows as the hover's look, as on every button of the site (index.css).
const BUTTON = 'inline-flex min-h-11 items-center justify-center gap-1.5 md:gap-2 rounded-lg cursor-pointer transition-colors'
const PRIMARY = `${BUTTON} px-4 md:px-6 bg-accent text-black font-semibold hover:bg-accent/85 focus-visible:bg-accent/85`
const SECONDARY = `${BUTTON} px-3 md:px-4`
/** "Copy address" at rest, and on a grey fill while it says what came of a click. */
const REST = 'text-white/80 hover:text-white focus-visible:text-white'
const RESULT = 'bg-white/10 text-white'

const SUBMIT = { icon: FiPlusCircle, title: 'Submit a Combo', line: "Got a great pair? We'd love to feature it." }
const REPORT = { icon: FiAlertCircle, title: 'Report a Bug', line: 'Found something broken? Let us know.' }

export function TalkSection() {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="px-4 md:px-16 lg:px-44 pt-16 md:pt-48 pb-16 md:pb-48">
      <div className="bg-accent/10 border-r-4 border-accent px-5 py-10 md:p-10 lg:p-14 wide:p-20">
        <h2
          id={headingId}
          // The hero title's sizes.
          className="text-4xl leading-[46px] font-semibold tracking-[-0.01em] text-white md:text-[44px] md:leading-[54px] wide:text-[56px] wide:leading-[68px]"
        >
          Want to work together? <br />
          <span className="text-accent font-bold">Let's talk</span>
        </h2>
        <div className="mt-4 md:mt-6 xl:flex xl:items-end xl:justify-between xl:gap-12">
          <p className="text-white/80 md:text-lg md:max-w-[480px]">
            We're looking for skin marketplaces and CS2 creators to work with.
          </p>
          <div className="mt-8 xl:mt-0 flex flex-wrap gap-2 shrink-0">
            <a href={`mailto:${CONTACT_EMAIL}`} className={PRIMARY}>
              <FiMail aria-hidden="true" className="size-4" />
              Email us
            </a>
            <CopyAddress />
          </div>
        </div>
      </div>

      <ul className="mt-2 md:mt-4 grid gap-2 md:gap-4 xl:grid-cols-2">
        {/* A build drops the form with this test: it would send nothing (spec 038, R28). */}
        {import.meta.env.DEV ? <FormRow {...SUBMIT} form={SubmitCombo} /> : <Row {...SUBMIT} />}
        <FormRow {...REPORT} form={ReportBug} />
      </ul>
    </section>
  )
}

interface RowText {
  icon: IconType
  title: string
  line: string
}

/** One of the two rows. With `onOpen`, its title is a button that covers the whole row; without, it
 * is text. The button's layer is above the arrow, which slides on hover and would take the click.
 * Focus shows as the hover's look. */
function Row({
  icon: Icon,
  title,
  line,
  onOpen,
  button,
}: RowText & {
  onOpen?(): void
  button?: RefObject<HTMLButtonElement | null>
}) {
  const lineId = useId()
  return (
    <li className="group relative flex items-center gap-4 md:gap-5 rounded-lg bg-white/6 px-4 py-6 md:py-9 md:pr-7 md:pl-5 transition-colors duration-200 hover:bg-white/10 has-focus-visible:bg-white/10">
      <span aria-hidden="true" className="hidden md:flex size-11 shrink-0 items-center justify-center text-accent">
        <Icon className="size-6" />
      </span>
      <div className="flex-1 min-w-0">
        <h3 className="text-[17px] md:text-xl font-medium text-white">
          {onOpen ? (
            <button
              ref={button}
              type="button"
              aria-haspopup="dialog"
              aria-describedby={lineId}
              onClick={onOpen}
              className="text-left cursor-pointer after:absolute after:inset-0 after:z-1 after:rounded-lg after:content-['']"
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h3>
        <p id={lineId} className="mt-1 text-sm md:text-base text-white/60 text-balance">
          {line}
        </p>
      </div>
      {/* The arrow of the hero's "Browse by" links. */}
      <span
        aria-hidden="true"
        data-arrow
        className="flex size-9 md:size-11 shrink-0 items-center justify-center rounded-lg bg-white/8 text-white transition-[translate,background-color,color] duration-200 group-hover:bg-accent group-hover:text-black motion-safe:group-hover:translate-x-[3px] group-has-focus-visible:bg-accent group-has-focus-visible:text-black motion-safe:group-has-focus-visible:translate-x-[3px]"
      >
        <FiArrowRight className="size-[18px] md:size-5" strokeWidth={2.25} />
      </span>
    </li>
  )
}

/** A row that opens its form. */
function FormRow({ form: Form, ...row }: RowText & { form: ComponentType<{ onClose(byKeyboard: boolean): void }> }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const closedBy = useRef<'keyboard' | 'pointer' | null>(null)

  // Back to the row once the window is gone. Closed with a mouse or a finger, the row isn't shown
  // as focused, where the browser can tell (`focusVisible`).
  useEffect(() => {
    if (open || closedBy.current === null) return
    const focusVisible = closedBy.current === 'keyboard'
    closedBy.current = null
    button.current?.focus({ preventScroll: true, focusVisible } as FocusOptions)
  }, [open])

  return (
    <>
      <Row {...row} onOpen={() => setOpen(true)} button={button} />
      {open && (
        <Form
          onClose={(byKeyboard) => {
            closedBy.current = byKeyboard ? 'keyboard' : 'pointer'
            setOpen(false)
          }}
        />
      )}
    </>
  )
}

const LABELS = {
  idle: { icon: FiCopy, text: 'Copy address' },
  copied: { icon: FiCheck, text: 'Copied' },
  failed: { icon: FiX, text: "Couldn't copy" },
}

/** Copies the address, for visitors without a mail app. The button says what came of it. */
function CopyAddress() {
  // `click` counts them: each one shows its result for the full time.
  const [{ result, click }, setState] = useState<{ result: keyof typeof LABELS; click: number }>({
    result: 'idle',
    click: 0,
  })

  useEffect(() => {
    if (result === 'idle') return
    const timer = setTimeout(() => setState((state) => ({ ...state, result: 'idle' })), RESULT_MS)
    return () => clearTimeout(timer)
  }, [result, click])

  const copy = async () => {
    let result: 'copied' | 'failed' = 'copied'
    try {
      // Missing on a page without HTTPS, which fails here too.
      await navigator.clipboard.writeText(CONTACT_EMAIL)
    } catch {
      result = 'failed'
    }
    setState((state) => ({ result, click: state.click + 1 }))
  }

  return (
    <>
      <button type="button" onClick={copy} className={`${SECONDARY} ${result === 'idle' ? REST : RESULT}`}>
        {/* Every label takes the same place, so the button keeps the longest one's width. */}
        <span className="grid">
          {Object.entries(LABELS).map(([key, { icon: Icon, text }]) => (
            <span
              key={key}
              aria-hidden={key === result ? undefined : true}
              className={`[grid-area:1/1] flex items-center justify-center gap-1.5 md:gap-2 ${key === result ? '' : 'invisible'}`}
            >
              <Icon aria-hidden="true" className="size-4" />
              {text}
            </span>
          ))}
        </span>
      </button>
      <span role="status" className="sr-only">
        {result === 'idle' ? '' : LABELS[result].text}
      </span>
    </>
  )
}
