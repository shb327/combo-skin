import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it } from 'vitest'
import { fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'
import { frame, frames, stubFullscreen, stubScreen, stubWebGL2, viewer } from '@/test/viewer'
import { A_NAME, inWindow, loadWindowCode, open, site, windowElement } from '@/test/window'

const LINE = 'Rotate your phone to see the combo'
const LOCK_LINE = "Turn off rotation lock if the screen doesn't turn."
const UPRIGHT = [390, 844] as const
const SIDEWAYS = [844, 390] as const

const shown = () => screen.queryByText(LINE) !== null
const loadButton = () => inWindow().getByRole('button', { name: 'Load 3D view' })
const closeButton = () => inWindow().getByRole('button', { name: 'Close' })

beforeAll(loadWindowCode)

/** A combo's window on a device, past the download message where there is one. */
async function openOn(width: number, height: number, { touch }: { touch: boolean }) {
  stubWebGL2()
  stubFullscreen()
  const turn = stubScreen(width, height, { touch })
  await site()
  await open(0)
  if (touch || width < 768) await userEvent.click(loadButton())
  return turn
}

describe('the rotate screen', () => {
  it('shows on an upright phone, with the 3D view loading behind it', async () => {
    await openOn(...UPRIGHT, { touch: true })
    expect(inWindow().getByText(LINE)).toBeVisible()
    expect(inWindow().getByText(LOCK_LINE)).toBeVisible()
    expect(frames()).toHaveLength(1)
    viewer.ready2()
    viewer.loaded()
    expect(shown()).toBe(true)
  })

  it.each([
    ['a phone held sideways', 844, 390, true],
    ['a desktop', 1440, 900, false],
    ['a narrow desktop window', 390, 844, false],
    ['a tablet held upright', 768, 1024, true],
  ])('does not show on %s', async (_, width, height, touch) => {
    await openOn(width, height, { touch })
    expect(frames()).toHaveLength(1)
    expect(shown()).toBe(false)
    viewer.ready2()
    viewer.loaded()
    expect(shown()).toBe(false)
  })

  it('goes when the phone turns sideways and comes back upright, keeping the 3D view', async () => {
    const turn = await openOn(...UPRIGHT, { touch: true })
    const view = frame()
    viewer.ready2()
    viewer.loaded()
    turn(...SIDEWAYS)
    expect(shown()).toBe(false)
    expect(inWindow().getByRole('button', { name: 'Inspect' })).toBeEnabled()
    turn(...UPRIGHT)
    expect(shown()).toBe(true)
    turn(...SIDEWAYS)
    expect(shown()).toBe(false)
    expect(frame()).toBe(view)
  })

  it('leaves only Close to reach, with the focus on it', async () => {
    const turn = await openOn(...UPRIGHT, { touch: true })
    const name = inWindow().getByText(A_NAME, { selector: 'h2' })
    const fullScreen = inWindow().getByTitle('Full screen')
    expect(closeButton()).toHaveFocus()
    expect(name.closest('.invisible')).not.toBeNull()
    expect(fullScreen).toHaveClass('invisible')
    expect(closeButton().closest('.invisible, [inert]')).toBeNull()
    expect(frame().closest('[inert]')).not.toBeNull()
    expect(inWindow().getByText('Inspect').closest('[inert]')).not.toBeNull()

    turn(...SIDEWAYS)
    expect(name.closest('.invisible')).toBeNull()
    expect(fullScreen).not.toHaveClass('invisible')
    expect(windowElement().querySelector('[inert]')).toBeNull()

    turn(...UPRIGHT)
    expect(closeButton()).toHaveFocus()
    await userEvent.click(closeButton())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('waits for the download message', async () => {
    stubWebGL2()
    stubScreen(...UPRIGHT, { touch: true })
    await site()
    await open(0)
    expect(shown()).toBe(false)
    expect(frames()).toHaveLength(0)
    await userEvent.click(loadButton())
    expect(shown()).toBe(true)
  })

  it('gives way to an error', async () => {
    await openOn(...UPRIGHT, { touch: true })
    viewer.error('context-lost', true)
    expect(shown()).toBe(false)
    expect(inWindow().getByRole('button', { name: 'Try again' })).toHaveFocus()
    await userEvent.click(inWindow().getByRole('button', { name: 'Try again' }))
    expect(shown()).toBe(true)
  })

  it('is announced from a live region already in the window, without the icon', async () => {
    stubWebGL2()
    stubScreen(...UPRIGHT, { touch: true })
    await site()
    await open(0)
    const region = windowElement().querySelector('[aria-live="polite"]')
    expect(region).toBeEmptyDOMElement()
    await userEvent.click(loadButton())
    expect(region).toHaveTextContent(`${LINE}${LOCK_LINE}`)
    expect(region!.closest('[inert]')).toBeNull()
    expect(region!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it('never shows in the playground', async () => {
    stubWebGL2()
    stubScreen(...UPRIGHT, { touch: true })
    renderSite('/', { api: fakeApi() })
    const section = within(screen.getByRole('region', { name: 'Make your own combo' }))
    await act(async () => {
      fireEvent.click(section.getByRole('button', { name: 'Try it in 3D' }))
    })
    await userEvent.click(await section.findByRole('button', { name: 'Load 3D view' }))
    await waitFor(() => expect(frames()).toHaveLength(1))
    viewer.ready2()
    viewer.loaded()
    expect(shown()).toBe(false)
  })
})
