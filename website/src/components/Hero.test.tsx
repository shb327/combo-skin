import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { copyUrl, pictureUrl } from '@/api/images'
import { gloveTypes, knifeTypes } from '@/data'
import { stubMatchMedia } from '@/test/viewer'
import { Hero } from './Hero'
import { HERO_PAIRS } from './heroPairs'

/** A preloader's image that decodes at once, as a fast connection would. */
class DecodedImage {
  src = ''
  srcset = ''
  sizes = ''
  get currentSrc() {
    return this.src
  }
  decode() {
    return Promise.resolve()
  }
}

const reduceMotion = () => stubMatchMedia((query) => query.includes('prefers-reduced-motion'))

function renderHero() {
  vi.stubGlobal('Image', DecodedImage)
  return render(
    <MemoryRouter>
      <Hero />
    </MemoryRouter>,
  )
}

/** The pair's render, loaded. */
function loadRender() {
  fireEvent.load(screen.getByRole('img', { name: /holding/ }))
}

const counter = () => document.querySelector('[data-hero-current]')!.parentElement!.textContent

/** The caption under the picture, without the words leaving it. */
function caption() {
  const copy = document.querySelector('[data-hero-caption]')!.cloneNode(true) as Element
  copy.querySelectorAll('[data-leaving]').forEach((node) => node.remove())
  return copy.textContent
}

/** The details in the picture's corner: the gloves, then the knife. */
const details = () => Array.from(document.querySelectorAll('[data-hero-item]'))
/** Moves the clock on in 100 ms steps, letting React apply each step's changes, as a browser
 * would between frames. */
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= 100) {
    await act(() => vi.advanceTimersByTimeAsync(Math.min(100, left)))
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Hero', () => {
  it('has the heading and the two Browse links', () => {
    renderHero()
    expect(screen.getByRole('heading', { level: 1, name: 'Find your perfect combo' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse by gloves' })).toHaveAttribute('href', '/gloves')
    expect(screen.getByRole('link', { name: 'Browse by knives' })).toHaveAttribute('href', '/knives')
  })

  it('shows pair 1 first', () => {
    renderHero()
    expect(counter()).toBe('01 / 10')
    expect(caption()).toBe('Sport Gloves + Karambit')
    const render = screen.getByRole('img', { name: /holding/ })
    expect(render).toHaveAccessibleName(expect.stringContaining("Pandora's Box"))
    expect(render).toHaveAccessibleName(expect.stringContaining('Karambit'))
  })

  it('steps to the next pair, and from the first back to the last', () => {
    reduceMotion()
    renderHero()
    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(counter()).toBe('02 / 10')
    expect(caption()).toBe('Sport Gloves + M9 Bayonet')
    fireEvent.click(screen.getByRole('button', { name: 'Previous pair' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous pair' }))
    expect(counter()).toBe('10 / 10')
    expect(caption()).toBe('Moto Gloves + Talon Knife')
  })

  it('steps with motion too', async () => {
    vi.useFakeTimers()
    renderHero()
    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(counter()).toBe('02 / 10')
    await advance(1500)
    expect(caption()).toBe('Sport Gloves + M9 Bayonet')
  })

  it('changes to the next pair 5 s after the first render loads', async () => {
    vi.useFakeTimers()
    renderHero()
    await advance(6000)
    // Not loaded yet: the 5 s have not started.
    expect(counter()).toBe('01 / 10')
    loadRender()
    await advance(4900)
    expect(counter()).toBe('01 / 10')
    await advance(200)
    expect(counter()).toBe('02 / 10')
    // The next 5 s start when the render has landed.
    await advance(5500)
    expect(counter()).toBe('02 / 10')
    await advance(500)
    expect(counter()).toBe('03 / 10')
  })

  it('stays on a pair while paused, and finishes the time left when played', async () => {
    vi.useFakeTimers()
    renderHero()
    loadRender()
    await advance(3000)
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await advance(10_000)
    expect(counter()).toBe('01 / 10')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    await advance(1900)
    expect(counter()).toBe('01 / 10')
    await advance(200)
    expect(counter()).toBe('02 / 10')
  })

  it('keeps playing while the mouse is over the picture or the focus is in the hero', async () => {
    vi.useFakeTimers()
    renderHero()
    loadRender()
    const picture = screen.getByRole('img', { name: /holding/ }).closest('[data-hero-picture]')!
    fireEvent.pointerEnter(picture, { pointerType: 'mouse' })
    screen.getByRole('button', { name: 'Next pair' }).focus()
    await advance(5100)
    expect(counter()).toBe('02 / 10')
  })

  it('steps on a horizontal swipe over the picture', () => {
    reduceMotion()
    renderHero()
    const picture = screen.getByRole('img', { name: /holding/ }).closest('[data-hero-picture]')!
    const touch = { pointerType: 'touch', pointerId: 1, isPrimary: true }
    fireEvent.pointerDown(picture, { ...touch, clientX: 200, clientY: 100 })
    fireEvent.pointerUp(picture, { ...touch, clientX: 120, clientY: 110 })
    expect(counter()).toBe('02 / 10')
    fireEvent.pointerDown(picture, { ...touch, clientX: 120, clientY: 100 })
    fireEvent.pointerUp(picture, { ...touch, clientX: 200, clientY: 105 })
    expect(counter()).toBe('01 / 10')
    // A short move is not a swipe.
    fireEvent.pointerDown(picture, { ...touch, clientX: 120, clientY: 100 })
    fireEvent.pointerUp(picture, { ...touch, clientX: 150, clientY: 100 })
    expect(counter()).toBe('01 / 10')
  })

  it('with reduced motion, does not change on its own and has no Pause', async () => {
    reduceMotion()
    vi.useFakeTimers()
    renderHero()
    loadRender()
    await advance(10_000)
    expect(counter()).toBe('01 / 10')
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull()
  })

  it('shows " Knife" in the caption only on wide screens', () => {
    reduceMotion()
    renderHero()
    fireEvent.click(screen.getByRole('button', { name: 'Previous pair' }))
    expect(caption()).toBe('Moto Gloves + Talon Knife')
    const knifeWord = document.querySelector('[data-hero-caption] [data-knife-word]')!
    expect(knifeWord).toHaveTextContent('Knife')
    expect(knifeWord).toHaveClass('hidden', '2xl:inline')
  })

  it('shows the current number in green, and earlier segments of the playback line in green', () => {
    reduceMotion()
    renderHero()
    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(document.querySelector('[data-hero-current]')).toHaveTextContent(/^03$/)
    expect(document.querySelector('[data-hero-current]')).toHaveClass('text-accent')
    const segments = document.querySelector('[data-playback-line]')!.children
    expect(segments[1]).toHaveClass('bg-accent/35')
    expect(segments[3]).toHaveClass('bg-white/8')
  })

  it('shows each item’s details, with the wear tag in green', () => {
    reduceMotion()
    renderHero()
    const [gloves, knife] = details()
    expect(gloves).toHaveTextContent("Sport Gloves | Pandora's Box FT")
    expect(gloves.querySelector('.text-accent')).toHaveTextContent(/^FT$/)
    expect(knife.querySelector('.text-accent')).toHaveTextContent(/^FN$/)

    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(details()[1]).toHaveTextContent(/^M9 Bayonet \| VanillaNo finish$/)
    expect(details()[1].querySelector('.text-accent')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(details()[0]).toHaveTextContent('Specialist Gloves | Crimson Kimono FT')
    expect(details()[0]).toHaveTextContent('Pattern 560')
  })

  it('announces the pair after Previous or Next, and not during autoplay', async () => {
    vi.useFakeTimers()
    renderHero()
    const live = () => document.querySelector('[aria-live]')!
    expect(live()).toHaveAttribute('aria-live', 'off')
    fireEvent.click(screen.getByRole('button', { name: 'Next pair' }))
    expect(live()).toHaveAttribute('aria-live', 'polite')
    expect(live()).toHaveTextContent('Sport Gloves + M9 Bayonet')
    expect(live()).toHaveTextContent('No finish')
    loadRender()
    await advance(7000)
    expect(counter()).toBe('03 / 10')
    expect(live()).toHaveAttribute('aria-live', 'off')
  })
})

describe('HERO_PAIRS', () => {
  it('lists the 10 pairs, each with its own two renders', () => {
    expect(HERO_PAIRS).toHaveLength(10)
    const files = HERO_PAIRS.flatMap((pair) => [pair.held.src800, pair.held.src1600])
    expect(new Set(files).size).toBe(20)
  })

  it('gives the doors the catalog pictures of the very gloves and knife', () => {
    const [first] = HERO_PAIRS
    const finish = (kind: 'gloves' | 'knives', type: string, name: string) =>
      (kind === 'gloves' ? gloveTypes : knifeTypes)
        .find((entry) => entry.name === type)!
        .finishes.find((entry) => entry.name === name)!
    const box = finish('gloves', 'Sport Gloves', "Pandora's Box")
    const pearl = finish('knives', 'Karambit', 'Doppler (Black Pearl)')
    expect(first.door.gloves).toEqual({ src: copyUrl(box.image_key), fallback: pictureUrl(box.image) })
    expect(first.door.knife).toEqual({ src: copyUrl(pearl.image_key), fallback: pictureUrl(pearl.image) })
  })
})
