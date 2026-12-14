import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderSite } from '@/test/render'

const talk = () => within(screen.getByRole('region', { name: "Want to work together? Let's talk" }))
const copyButton = () => talk().getAllByRole('button')[0]

/** jsdom has no clipboard: `writeText` stands in, and undefined leaves the browser without one. */
function stubClipboard(writeText?: (text: string) => Promise<void>) {
  vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: writeText && { writeText } } }))
}

async function copy() {
  await act(async () => {
    fireEvent.click(copyButton())
  })
}

describe("the home page's Let's talk section", () => {
  it('invites partners, by a link that opens an email to the contact address', () => {
    renderSite('/')
    expect(talk().getByText("We're looking for skin marketplaces and CS2 creators to work with.")).toBeInTheDocument()
    expect(talk().getByRole('link', { name: 'Email us' })).toHaveAttribute('href', 'mailto:contact@combo.skin')
  })

  it('shows Submit a Combo and Report a Bug with an arrow, each a button, in a build too', () => {
    vi.stubEnv('DEV', false)
    renderSite('/')
    const rows = talk().getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('heading', { name: 'Submit a Combo' })).toBeInTheDocument()
    expect(rows[0]).toHaveTextContent("Got a great pair? We'd love to feature it.")
    expect(within(rows[1]).getByRole('heading', { name: 'Report a Bug' })).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('Found something broken? Let us know.')
    for (const row of rows) {
      expect(row.querySelector('[data-arrow]')).toBeInTheDocument()
      expect(row).not.toHaveTextContent(/soon/i)
    }
    for (const [i, name, line] of [
      [0, 'Submit a Combo', "Got a great pair? We'd love to feature it."],
      [1, 'Report a Bug', 'Found something broken? Let us know.'],
    ] as const) {
      const button = within(rows[i]).getByRole('button', { name })
      expect(button).toHaveAttribute('aria-haspopup', 'dialog')
      expect(button).toHaveAccessibleDescription(line)
    }
    expect(talk().getAllByRole('link')).toHaveLength(1)
    expect(talk().getAllByRole('button')).toHaveLength(3)
  })

  it("keeps the rows' buttons over the arrow, which would take the click as it slides on hover", () => {
    renderSite('/')
    // jsdom lays nothing out: the class is what puts the button's layer on top.
    for (const name of ['Submit a Combo', 'Report a Bug']) {
      expect(talk().getByRole('button', { name })).toHaveClass('after:absolute', 'after:inset-0', 'after:z-1')
    }
  })

  it('writes no email address', () => {
    renderSite('/')
    expect(screen.getByRole('region', { name: "Want to work together? Let's talk" }).textContent).not.toContain('@')
  })

  describe('Copy address', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })
    afterEach(() => {
      vi.useRealTimers()
    })

    it('copies the contact address and says so for 2 seconds', async () => {
      const writeText = vi.fn(() => Promise.resolve())
      stubClipboard(writeText)
      renderSite('/')
      expect(copyButton()).toHaveAccessibleName('Copy address')
      expect(talk().getByRole('status')).toBeEmptyDOMElement()

      await copy()
      expect(writeText).toHaveBeenCalledExactlyOnceWith('contact@combo.skin')
      expect(copyButton()).toHaveAccessibleName('Copied')
      expect(talk().getByRole('status')).toHaveTextContent('Copied')

      act(() => vi.advanceTimersByTime(1999))
      expect(copyButton()).toHaveAccessibleName('Copied')
      act(() => vi.advanceTimersByTime(1))
      expect(copyButton()).toHaveAccessibleName('Copy address')
      expect(talk().getByRole('status')).toBeEmptyDOMElement()
    })

    it('starts the 2 seconds again on a second click', async () => {
      stubClipboard(() => Promise.resolve())
      renderSite('/')
      await copy()
      act(() => vi.advanceTimersByTime(1500))
      await copy()
      act(() => vi.advanceTimersByTime(1500))
      expect(copyButton()).toHaveAccessibleName('Copied')
      act(() => vi.advanceTimersByTime(500))
      expect(copyButton()).toHaveAccessibleName('Copy address')
    })

    it.each([
      ['refuses', () => Promise.reject(new Error('denied'))],
      ['has no clipboard', undefined],
    ])('says it could not copy when the browser %s', async (_, writeText) => {
      stubClipboard(writeText)
      renderSite('/')
      await copy()
      expect(copyButton()).toHaveAccessibleName("Couldn't copy")
      expect(talk().getByRole('status')).toHaveTextContent("Couldn't copy")
      act(() => vi.advanceTimersByTime(2000))
      expect(copyButton()).toHaveAccessibleName('Copy address')
    })
  })
})
