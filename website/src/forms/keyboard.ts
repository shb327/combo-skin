/** A finger first and no mouse: focusing a field brings the keyboard up. */
export const touchFirst = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches

/** Less than this is a browser's toolbar, not a keyboard. */
const KEYBOARD_MIN = 100

/** The nearest element at or above `from`, inside `contents`, that scrolls. */
function scroller(from: EventTarget | null, contents: HTMLElement): HTMLElement {
  let element = from instanceof HTMLElement ? from : contents
  while (element !== contents && element.scrollHeight <= element.clientHeight) {
    element = element.parentElement ?? contents
  }
  return element
}

/** Keeps a full-screen window's contents in the space a phone's keyboard leaves. The keyboard
 * covers the page without resizing it, and iOS then moves the whole page under a swipe, whatever
 * its overflow: the contents take the height that is left, where it is, and a swipe that would
 * move the page does nothing. The field that brought the keyboard up is scrolled into that space:
 * iOS made room for it before the contents shrank. Returns what undoes it. */
export function holdAboveKeyboard(contents: HTMLElement): (() => void) | undefined {
  const viewport = window.visualViewport
  if (!viewport) return undefined
  let open = false
  let startY = 0

  const reveal = () => {
    const field = document.activeElement
    if (open && field && contents.contains(field)) field.scrollIntoView?.({ block: 'nearest' })
  }
  const fit = () => {
    // Zooming in makes it smaller too.
    open = viewport.scale === 1 && window.innerHeight - viewport.height > KEYBOARD_MIN
    contents.style.height = open ? `${viewport.height}px` : ''
    contents.style.transform = open && viewport.offsetTop > 0 ? `translateY(${viewport.offsetTop}px)` : ''
  }
  const resize = () => {
    fit()
    reveal()
  }
  const start = (event: TouchEvent) => {
    startY = event.touches[0].clientY
  }
  const hold = (event: TouchEvent) => {
    if (!open || event.touches.length > 1) return
    const { scrollTop, clientHeight, scrollHeight } = scroller(event.target, contents)
    const down = event.touches[0].clientY > startY
    if (down ? scrollTop <= 0 : scrollTop + clientHeight >= scrollHeight - 1) event.preventDefault()
  }

  fit()
  viewport.addEventListener('resize', resize)
  viewport.addEventListener('scroll', fit)
  contents.addEventListener('focusin', reveal)
  contents.addEventListener('touchstart', start, { passive: true })
  contents.addEventListener('touchmove', hold, { passive: false })
  return () => {
    viewport.removeEventListener('resize', resize)
    viewport.removeEventListener('scroll', fit)
    contents.removeEventListener('focusin', reveal)
    contents.removeEventListener('touchstart', start)
    contents.removeEventListener('touchmove', hold)
  }
}
