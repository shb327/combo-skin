import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubMatchMedia } from '@/test/viewer'
import { TypeRow } from './TypeRow'

const TYPES = 10
const WIDTH = 100
/** Each arrow's room, as the stylesheet gives it where the main pointer is a mouse. */
const ROOM = 48

let scrollTo: ReturnType<typeof vi.fn>

/** A row `visible` px wide of ten types, 100 px each: jsdom has no layout. */
function typeRow({ visible = 400, chosen = 0, room = ROOM } = {}) {
  const left = (element: Element) => {
    const row = element.parentElement!
    return Array.from(row.children).indexOf(element) * WIDTH - row.scrollLeft
  }
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.hasAttribute('data-type') ? new DOMRect(left(this), 0, WIDTH, 32) : new DOMRect(0, 0, visible, 48)
  })
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(visible)
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(Math.max(TYPES * WIDTH, visible))
  // As a browser does, it stops at the row's ends.
  let at = 0
  vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockImplementation(() => at)
  vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation((to) => {
    at = Math.max(0, Math.min(to, TYPES * WIDTH - visible))
  })
  const style = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const found = style(element, pseudo)
    Object.defineProperty(found, 'scrollPaddingLeft', { value: room ? `${room}px` : 'auto', configurable: true })
    return found
  })
  render(
    <TypeRow fills={false}>
      {Array.from({ length: TYPES }, (_, i) => (
        <button key={i} data-type aria-pressed={i === chosen}>{`Type ${i}`}</button>
      ))}
    </TypeRow>,
  )
  const row = screen.getByRole('group', { name: 'Types' })
  fireEvent.scroll(row)
  return row
}

const arrows = () => ({
  before: screen.queryByRole('button', { name: 'Previous types' }) !== null,
  after: screen.queryByRole('button', { name: 'More types' }) !== null,
})

/** Scrolls the row to `left`, as the browser would. */
function scrolled(row: HTMLElement, left: number) {
  row.scrollLeft = left
  fireEvent.scroll(row)
}

/** Turns the wheel over `target`; true if the page is kept still. */
function wheel(target: Element, init: WheelEventInit) {
  const event = createEvent.wheel(target, init)
  act(() => {
    target.dispatchEvent(event)
  })
  return event.defaultPrevented
}

beforeEach(() => {
  scrollTo = vi.fn(function (this: Element, { left }: ScrollToOptions) {
    this.scrollLeft = left!
    fireEvent.scroll(this)
  })
  Object.defineProperty(Element.prototype, 'scrollTo', { value: scrollTo, configurable: true, writable: true })
})

describe('the mouse wheel', () => {
  it('moves the row, down for right and up for left, and not the page', () => {
    const row = typeRow()
    expect(wheel(screen.getByText('Type 1'), { deltaY: 120 })).toBe(true)
    expect(row.scrollLeft).toBe(120)
    expect(wheel(row, { deltaY: -50 })).toBe(true)
    expect(row.scrollLeft).toBe(70)
  })

  it('keeps the page still at the row’s ends and over an arrow', () => {
    const row = typeRow()
    expect(wheel(row, { deltaY: -120 })).toBe(true)
    scrolled(row, 600)
    expect(wheel(row, { deltaY: 120 })).toBe(true)
    expect(wheel(screen.getByRole('button', { name: 'Previous types' }), { deltaY: -120 })).toBe(true)
    expect(row.scrollLeft).toBe(480)
  })

  it('reads a wheel counted in lines', () => {
    const row = typeRow()
    expect(wheel(row, { deltaY: 3, deltaMode: WheelEvent.DOM_DELTA_LINE })).toBe(true)
    expect(row.scrollLeft).toBe(99)
  })

  it.each([
    ['a sideways swipe', { deltaX: 80, deltaY: 10 }],
    ['Shift + wheel', { deltaY: 120, shiftKey: true }],
    ['a zoom', { deltaY: 120, ctrlKey: true }],
  ])('leaves %s to the browser', (_, init) => {
    const row = typeRow()
    expect(wheel(row, init)).toBe(false)
    expect(row.scrollLeft).toBe(0)
  })

  it('scrolls the page when every type fits', () => {
    const row = typeRow({ visible: 1200 })
    expect(wheel(row, { deltaY: 120 })).toBe(false)
    expect(row.scrollLeft).toBe(0)
  })
})

describe('the arrows', () => {
  it('show only at an end with more', () => {
    const row = typeRow()
    expect(arrows()).toEqual({ before: false, after: true })
    scrolled(row, 300)
    expect(arrows()).toEqual({ before: true, after: true })
    scrolled(row, 600)
    expect(arrows()).toEqual({ before: true, after: false })
  })

  it('do not show when every type fits', () => {
    typeRow({ visible: 1200 })
    expect(arrows()).toEqual({ before: false, after: false })
  })

  it('go on to the first type not fully in sight, clear of the other arrow', () => {
    const row = typeRow()
    // Types 0 to 2 are clear of the right arrow, which starts at 352.
    fireEvent.click(screen.getByRole('button', { name: 'More types' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 300 - ROOM, behavior: 'smooth' })
    // Back: type 2 ends before the right arrow.
    fireEvent.click(screen.getByRole('button', { name: 'Previous types' }))
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, behavior: 'smooth' })
    expect(row.scrollLeft).toBe(0)
  })

  it('reach every type', () => {
    const row = typeRow()
    const seen = new Set<number>()
    const look = () => {
      const from = row.scrollLeft + (arrows().before ? ROOM : 0)
      const to = row.scrollLeft + 400 - (arrows().after ? ROOM : 0)
      for (let i = 0; i < TYPES; i++) if (i * WIDTH >= from && (i + 1) * WIDTH <= to) seen.add(i)
    }
    look()
    for (let i = 0; i < TYPES && arrows().after; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'More types' }))
      look()
    }
    expect(arrows().after).toBe(false)
    expect(seen.size).toBe(TYPES)
  })

  it('go on from where the last click is still sliding to', () => {
    scrollTo.mockImplementation(() => {})
    typeRow()
    const next = screen.getByRole('button', { name: 'More types' })
    fireEvent.click(next)
    fireEvent.click(next)
    expect(scrollTo.mock.calls.map(([options]) => options.left)).toEqual([252, 552])
  })

  it('jump with reduced motion', () => {
    stubMatchMedia((query) => query.includes('prefers-reduced-motion'))
    typeRow()
    fireEvent.click(screen.getByRole('button', { name: 'More types' }))
    expect(scrollTo).toHaveBeenCalledWith({ left: 252, behavior: 'instant' })
  })

  it('are no Tab stops, take no focus, and show for a mouse or trackpad only', () => {
    typeRow()
    const next = screen.getByRole('button', { name: 'More types' })
    expect(next).toHaveAttribute('tabindex', '-1')
    expect(fireEvent.mouseDown(next)).toBe(false)
    expect(next.parentElement).toHaveClass('hidden', 'mouse:flex')
  })
})

describe('a type brought into sight', () => {
  it('is clear of the arrow when the row opens on it', () => {
    expect(typeRow({ chosen: 5 }).scrollLeft).toBe(500 - ROOM)
  })

  it('is as far from the edge as the first where there are no arrows', () => {
    expect(typeRow({ chosen: 5, room: 0 }).scrollLeft).toBe(500)
  })

  it('is clear of the arrows when the keyboard reaches it', () => {
    const row = typeRow()
    const matches = Element.prototype.matches
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, query) {
      return query === ':focus-visible' ? this === document.activeElement : matches.call(this, query)
    })
    act(() => screen.getByText('Type 3').focus())
    expect(row.scrollLeft).toBe(400 - 400 + ROOM)
    scrolled(row, 320)
    act(() => screen.getByText('Type 2').focus())
    expect(row.scrollLeft).toBe(200 - ROOM)
  })
})
