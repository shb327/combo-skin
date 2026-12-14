/** The window the site's forms open in, the 3D window's look: centred over the page from 768 px
 * wide, filling the screen below. A modal dialog: the page behind is inert and doesn't scroll.
 * Close, Escape and a press outside close it, through `onClose`, which says whether the keyboard
 * did it. Nothing in it moves. */
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { FiX } from 'react-icons/fi'
import { holdAboveKeyboard, touchFirst } from './keyboard'

const CLOSE =
  'flex items-center justify-center size-11 -mr-2 shrink-0 rounded-lg text-white/70 cursor-pointer transition-colors ' +
  'hover:text-white hover:bg-white/10 focus-visible:text-white focus-visible:bg-white/10'

export function FormWindow({
  title,
  titleHidden = false,
  firstField,
  onClose,
  cover,
  children,
}: {
  title: string
  /** For screen readers only, when the contents have a heading of their own. */
  titleHidden?: boolean
  /** Has the focus first, but on a touch screen, where it would bring the keyboard up. */
  firstField: RefObject<HTMLElement | null>
  onClose(byKeyboard: boolean): void
  /** Shown in place of the title and the contents, which stay as they are behind it. Escape and a
   * press outside still call `onClose`. */
  cover?: ReactNode
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const contents = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const pressedOutside = useRef(false)
  const titleId = useId()
  const latestClose = useRef(onClose)
  useEffect(() => {
    latestClose.current = onClose
  })

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const root = document.documentElement
    const before = { overflow: root.style.overflow, scrollbarGutter: root.style.scrollbarGutter }
    root.style.overflow = 'hidden'
    root.style.scrollbarGutter = 'stable'
    // On a phone the page behind is hidden too (index.css), as behind the 3D window.
    root.classList.add('form-open')
    // The opener gives the focus back itself: it knows whether the keyboard closed the window.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (!element.open) element.showModal()
    const first = touchFirst() ? heading.current : (firstField.current ?? heading.current)
    first?.focus({ preventScroll: true })
    return () => {
      if (element.open) element.close()
      root.classList.remove('form-open')
      root.style.overflow = before.overflow
      root.style.scrollbarGutter = before.scrollbarGutter
    }
  }, [firstField])

  useEffect(() => (contents.current ? holdAboveKeyboard(contents.current) : undefined), [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        latestClose.current(true)
      }}
      // A press that starts and ends on the dialog itself is outside its contents, which fill it.
      onPointerDown={(event) => {
        pressedOutside.current = event.target === dialog.current
      }}
      onClick={(event) => {
        if (pressedOutside.current && event.target === dialog.current) latestClose.current(false)
        pressedOutside.current = false
      }}
      className={
        'form-window m-0 p-0 w-full max-w-none h-[100lvh] max-h-none bg-background text-white backdrop:bg-black/70 ' +
        'md:m-auto md:w-[600px] md:h-fit md:max-h-[100dvh] md:rounded-xl md:border md:border-white/10'
      }
    >
      <div
        ref={contents}
        data-contents
        className={
          `${cover ? 'md:h-[680px]' : 'md:h-auto'} flex flex-col h-[100dvh] overflow-y-auto overscroll-contain md:max-h-[calc(100dvh-2px)] ` +
          'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] ' +
          'pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] md:p-0'
        }
      >
        <div hidden={Boolean(cover)} className="contents">
          <div className="flex shrink-0 items-center justify-between px-4 pt-2 md:pl-8 md:pr-6 md:pt-6">
            <h2
              ref={heading}
              id={titleId}
              tabIndex={-1}
              className={`text-xl md:text-2xl font-semibold text-white focus:outline-none ${titleHidden ? 'sr-only' : ''}`}
            >
              {title}
            </h2>
            <button
              type="button"
              aria-label="Close"
              onClick={(event) => latestClose.current(event.detail === 0)}
              className={`${CLOSE} ml-auto`}
            >
              <FiX aria-hidden="true" className="size-5" />
            </button>
          </div>
          {children}
        </div>
        {cover && <div className="relative flex-1 min-h-0">{cover}</div>}
      </div>
    </dialog>
  )
}
