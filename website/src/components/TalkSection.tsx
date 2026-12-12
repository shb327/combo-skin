/** The home page's last section: the invitation to partners, who reach us by email, and the two
 * things that will each get a form, marked "Soon" until then (spec 036). The address is never
 * written here: "Email us" opens it and "Copy address" copies it. */
import { useEffect, useId, useState } from 'react'
import { FiAlertCircle, FiCheck, FiCopy, FiMail, FiPlusCircle, FiX } from 'react-icons/fi'
import { CONTACT_EMAIL } from '@/contact'

/** How long "Copy address" shows what came of a click. */
const RESULT_MS = 2000

// Focus shows as the hover's look, as on every button of the site (index.css).
const BUTTON = 'inline-flex min-h-11 items-center justify-center gap-1.5 md:gap-2 rounded-lg cursor-pointer transition-colors'
const PRIMARY = `${BUTTON} px-4 md:px-6 bg-accent text-black font-semibold hover:bg-accent/85 focus-visible:bg-accent/85`
const SECONDARY = `${BUTTON} px-3 md:px-4`
/** "Copy address" at rest, and on a grey fill while it says what came of a click. */
const REST = 'text-white/80 hover:text-white focus-visible:text-white'
const RESULT = 'bg-white/10 text-white'

const SOON = [
  { icon: FiPlusCircle, title: 'Submit a Combo', line: "Got a great pair? We'd love to feature it." },
  { icon: FiAlertCircle, title: 'Report a Bug', line: 'Found something broken? Let us know.' },
]

export function TalkSection() {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="px-4 md:px-16 lg:px-44 pt-16 md:pt-48 pb-16 md:pb-48">
      <div className="bg-accent/10 border-r-4 md:border-r-[6px] border-accent px-5 py-10 md:p-10 lg:p-14 wide:p-20">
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
        {SOON.map(({ icon: Icon, title, line }) => (
          <li key={title} className="flex items-center gap-4 md:gap-5 rounded-lg bg-white/3 px-4 py-5 md:py-7 md:pr-7 md:pl-5">
            <span aria-hidden="true" className="hidden md:flex size-11 shrink-0 items-center justify-center text-white/45">
              <Icon className="size-6" />
            </span>
            <div className="flex-1 min-w-0">
              <h3 className="text-[17px] md:text-xl font-medium text-white/80">{title}</h3>
              <p className="mt-1 text-sm md:text-base text-white/60 text-balance">{line}</p>
            </div>
            <p className="flex shrink-0 items-center gap-2 font-mono text-[11px] md:text-xs tracking-[0.08em] text-white/55 uppercase">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-white/35" />
              Soon
            </p>
          </li>
        ))}
      </ul>
    </section>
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
