import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { KARAMBIT_RUBY, MOGUL, combo, deferred, fakeApi, json } from '@/test/fakeApi'
import { renderSite } from '@/test/render'

/** Each level of the site, and the page one level up. */
const LEVELS: [path: string, name: string, up: string][] = [
  ['/gloves', 'Home', '/'],
  ['/knives', 'Home', '/'],
  ['/gloves/specialist', 'Gloves', '/gloves'],
  ['/knives/karambit', 'Knives', '/knives'],
  ['/gloves/specialist/mogul/combos', 'Specialist Gloves', '/gloves/specialist'],
  ['/knives/karambit/doppler-ruby/combos', 'Karambit', '/knives/karambit'],
]

describe('the way back', () => {
  it.each(LEVELS)('links %s up to %s, above the title', (path, name, up) => {
    renderSite(path)
    const link = screen.getByRole('link', { name: `Back to ${name}` })
    expect(link).toHaveAttribute('href', up)
    expect(link).toHaveTextContent(name)
    expect(screen.getAllByRole('link', { name: /^Back to / })).toHaveLength(1)
    const title = screen.getByRole('heading', { level: 1 })
    expect(link.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is there while the combos load, and after', async () => {
    const api = fakeApi()
    const answer = deferred()
    api.reply(answer.reply)
    renderSite('/gloves/specialist/mogul/combos', { api })
    expect(await screen.findByText('Loading combos…')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Specialist Gloves' })).toBeInTheDocument()
    await act(async () => answer.resolve(json([combo('c1', 9, MOGUL, KARAMBIT_RUBY)])))
    expect(await screen.findByText('Karambit | Doppler (Ruby)')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Specialist Gloves' })).toBeInTheDocument()
  })

  it.each(['/', '/terms', '/nowhere', '/gloves/nowhere', '/knives/karambit/nowhere/combos'])(
    'is not on %s',
    (path) => {
      renderSite(path)
      expect(screen.queryByRole('link', { name: /^Back to / })).toBeNull()
    },
  )

  it('climbs to Home by keyboard and by click', async () => {
    const user = userEvent.setup()
    const { url } = renderSite('/gloves/specialist/mogul/combos')
    const link = screen.getByRole('link', { name: 'Back to Specialist Gloves' })
    for (let i = 0; i < 10 && document.activeElement !== link; i++) await user.tab()
    expect(link).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(url()).toBe('/gloves/specialist')
    await user.click(screen.getByRole('link', { name: 'Back to Gloves' }))
    expect(url()).toBe('/gloves')
    await user.click(screen.getByRole('link', { name: 'Back to Home' }))
    expect(url()).toBe('/')
  })
})
