/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { getAllGloves } from '@/data/gloves'
import { COUNTS_PATH, deferred, fakeApi, json, type FakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'

const countRequests = (api: FakeApi) =>
  api.requests.filter((request) => new URL(request.url).pathname === COUNTS_PATH)
/** Lets answered requests settle. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 0)))

/** The desktop dropdown's results (the mobile overlay renders the same list). */
function results(): HTMLElement[] {
  const lists = within(screen.getByRole('banner')).getAllByRole('list')
  return within(lists[lists.length - 1]).getAllByRole('button')
}
const result = (name: string) => results().find((button) => button.textContent?.startsWith(name))!
const secondLine = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-count]')!

async function search(text: string) {
  const user = userEvent.setup()
  await user.click(screen.getAllByRole('button', { name: /search/i }).at(-1)!)
  const inputs = screen.getAllByPlaceholderText('Search knives & gloves...')
  await user.type(inputs[inputs.length - 1], text)
}

function withCounts(): FakeApi {
  const api = fakeApi()
  api.counts({
    gloves: { specialist: { 'crimson-kimono': 3, mogul: 1 } },
    knives: {},
  })
  return api
}

describe('header search counts', () => {
  it('asks for counts only once the search is opened', async () => {
    const { api } = renderSite('/', { api: withCounts() })
    await settle()
    expect(countRequests(api)).toHaveLength(0)
    await search('specialist')
    await settle()
    expect(countRequests(api)).toHaveLength(1)
  })

  it('shows each result’s published combos on its second line, and says so for none', async () => {
    renderSite('/', { api: withCounts() })
    await search('specialist')
    expect(await within(result('Specialist Gloves | Crimson Kimono')).findByText('3 combos')).toBeInTheDocument()
    expect(secondLine(result('Specialist Gloves | Crimson Kimono'))).toHaveTextContent(/^3 combos$/)
    expect(secondLine(result('Specialist Gloves | Mogul'))).toHaveTextContent(/^1 combo$/)
    const other = results().find((button) => !/Crimson Kimono|Mogul/.test(button.textContent!))!
    expect(secondLine(other)).toHaveTextContent(/^No combos yet$/)
  })

  it('keeps an empty second line while counts load and when they fail', async () => {
    const empty = () => {
      expect(results()).toHaveLength(6)
      for (const button of results()) {
        expect(button).not.toHaveTextContent(/combo/)
        expect(secondLine(button)).toBeEmptyDOMElement()
        // As tall as a line of text, so the row keeps its height.
        expect(secondLine(button)).toHaveClass('block', 'h-5')
      }
    }
    const api = fakeApi()
    const pending = deferred()
    api.reply(pending.reply)
    renderSite('/', { api })
    await search('specialist')
    empty()
    await act(async () => pending.resolve(json({ detail: 'boom' }, 500)))
    await settle()
    empty()
  })
})

describe('a search result', () => {
  const NAME = 'Specialist Gloves | Crimson Kimono'
  const finish = getAllGloves().find((glove) => glove.fullName === NAME)!

  it('has the item’s picture: our copy, then the game’s, loaded lazily and without a referrer', async () => {
    renderSite('/', { api: withCounts() })
    await search('crimson kimono')
    const picture = result(NAME).querySelector('img')!
    expect(picture).toHaveAttribute('src', `http://localhost:9000/local-images/${finish.imageKey}`)
    expect(picture).toHaveAttribute('loading', 'lazy')
    expect(picture).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(picture).toHaveAttribute('alt', '')
    fireEvent.error(picture)
    expect(result(NAME).querySelector('img')).toHaveAttribute('src', finish.image)
  })

  it('is named by the item and its combos', async () => {
    renderSite('/', { api: withCounts() })
    await search('crimson kimono')
    await within(result(NAME)).findByText('3 combos')
    expect(result(NAME)).toHaveAccessibleName(`${NAME} 3 combos`)
  })

  it('cuts a long name in its type, never in its finish', async () => {
    renderSite('/', { api: withCounts() })
    await search('crimson kimono')
    const row = within(result(NAME))
    expect(row.getByText('Specialist Gloves')).toHaveClass('truncate', 'min-w-0')
    // Unless the finish alone is wider than the line.
    expect(row.getByText('| Crimson Kimono')).toHaveClass('shrink-0', 'max-w-full', 'truncate')
  })

  it('opens the item’s combos from the keyboard', async () => {
    const user = userEvent.setup()
    const { url } = renderSite('/', { api: withCounts() })
    await search('crimson kimono')
    result(NAME).focus()
    await user.keyboard('{Enter}')
    expect(url()).toBe('/gloves/specialist/crimson-kimono/combos')
  })
})

describe('opening the search', () => {
  const buttons = () => screen.getAllByRole('button', { name: 'Search' })
  const fields = () => screen.getAllByPlaceholderText('Search knives & gloves...')

  it.each([
    ['phone', 0],
    ['desktop', 1],
  ])('focuses its own field from the %s button, in the same tap', (_, index) => {
    renderSite('/', { api: withCounts() })
    expect(buttons()).toHaveLength(2)
    // Not awaited: iOS opens the keyboard only for a focus made during the tap.
    buttons()[index].click()
    expect(fields()[index]).toHaveFocus()
  })

  it('locks the page behind it on phones until it closes', async () => {
    const user = userEvent.setup()
    const root = document.documentElement
    const { unmount } = renderSite('/', { api: withCounts() })
    expect(root).not.toHaveClass('search-open')
    await user.click(buttons()[0])
    expect(root).toHaveClass('search-open')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(root).not.toHaveClass('search-open')

    await user.click(buttons()[0])
    unmount()
    expect(root).not.toHaveClass('search-open')
  })

  it('locks it only under 768 px wide', () => {
    const css = readFileSync(resolve('src/index.css'), 'utf8')
    expect(css).toMatch(/@media \(width < 768px\) \{\s*html\.search-open \{\s*overflow: hidden;\s*\}\s*\}/)
  })
})
