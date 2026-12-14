/** The Submit a Combo form (spec 038, R28 to R33), which is not connected: it opens on the dev
 * server only, as here, and sends nothing. */
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { KARAMBIT_RUBY, MOGUL, combo, fakeApi } from '@/test/fakeApi'
import { renderSite } from '@/test/render'

const ID = 'aaaaaaaaaaa1'
const row = () => screen.getByRole('button', { name: 'Submit a Combo' })
const form = () => screen.getByRole('dialog', { name: 'Submit a Combo' })
const button = (name: string | RegExp) => within(form()).getByRole('button', { name })
const field = (name: RegExp) => within(form()).getByRole<HTMLTextAreaElement>('textbox', { name })
const picker = (name: string) => within(form()).queryByRole('region', { name })
const THANKS = 'Thanks, your combo is in'

type User = ReturnType<typeof userEvent.setup>

/** The home page with the form open. The site has one combo: Mogul with the Ruby karambit. */
async function openForm({ known = true } = {}) {
  const user = userEvent.setup()
  const api = fakeApi()
  if (known) api.combos('/gloves/specialist/mogul/combos', [combo(ID, 9.5, MOGUL, KARAMBIT_RUBY)])
  const site = renderSite('/', { api })
  await act(async () => {})
  await user.click(row())
  return { user, api, site }
}

async function pick(user: User, tile: string | RegExp, search: string, name: string) {
  await user.click(button(tile))
  await user.type(within(form()).getByRole('searchbox'), search)
  await user.click(button(name))
}
const pickGloves = (user: User) => pick(user, 'Choose gloves', 'mogul', 'Specialist Gloves | Mogul')
const pickRuby = (user: User, tile: string | RegExp = 'Choose a knife') =>
  pick(user, tile, 'karambit ruby', 'Karambit | Doppler (Ruby)')
const pickVanilla = (user: User) => pick(user, 'Choose a knife', 'karambit vanilla', 'Karambit | Vanilla')

function asksBeforeLeaving() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('Submit a Combo', () => {
  // Criterion 35
  it('opens a window from its row', async () => {
    await openForm()
    expect(form()).toHaveAttribute('open')
    expect(button('Choose gloves')).toHaveFocus()
    expect(button('Choose a knife')).toBeInTheDocument()
    expect(field(/^Description ?\(optional\)$/)).not.toBeRequired()
    expect(field(/^Contact ?\(optional\)$/)).not.toBeRequired()
    expect(within(form()).getAllByRole('textbox')).toHaveLength(2)
  })

  // Criterion 36
  it('chooses gloves and a knife in the window', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Choose gloves'))
    expect(picker('Choose gloves')).toBeVisible()
    expect(within(form()).getByRole('searchbox', { name: 'Search gloves' })).toHaveFocus()
    expect(within(form()).queryByRole('button', { name: 'Send combo' })).toBeNull()
    await user.click(button('Close gloves'))
    expect(button('Choose gloves')).toHaveFocus()

    await pickGloves(user)
    expect(picker('Choose gloves')).toBeNull()
    expect(button('Gloves: Specialist Gloves | Mogul')).toHaveFocus()
    expect(button('Gloves: Specialist Gloves | Mogul')).toHaveTextContent('Specialist GlovesMogul')

    await pickRuby(user)
    expect(button('Knife: Karambit | Doppler (Ruby)')).toHaveFocus()
    // It opens again on what was chosen.
    await user.click(button('Knife: Karambit | Doppler (Ruby)'))
    expect(button('Karambit | Doppler (Ruby)')).toHaveAttribute('aria-current', 'true')
  })

  it('scrolls the types from edge to edge of the window, without a scroll bar', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Choose a knife'))
    // jsdom lays nothing out: the negative margins undo the picker's padding, and the row's own
    // padding is inside what scrolls.
    const types = within(form()).getByRole('group', { name: 'Types' })
    expect(types).toHaveClass('[scrollbar-width:none]', '[&::-webkit-scrollbar]:hidden')
    expect(picker('Choose a knife')).toHaveClass('px-2', 'md:px-6')
    expect(types).toHaveClass('-mx-2', 'px-4', 'md:-mx-6', 'md:px-8')
  })

  it('goes back from the picker to the form, not to the page', async () => {
    const { user } = await openForm()
    await user.click(button('Choose a knife'))
    await user.keyboard('{Escape}')
    expect(picker('Choose a knife')).toBeNull()
    expect(button('Choose a knife')).toHaveFocus()

    await user.click(button('Choose a knife'))
    await user.click(form())
    expect(picker('Choose a knife')).toBeNull()
    expect(button('Choose a knife')).toHaveFocus()

    await user.click(form())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(row()).toHaveFocus()
  })

  // Criterion 37
  it('needs gloves and a knife', async () => {
    const { user } = await openForm({ known: false })
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent('Choose gloves and a knife.')
    expect(button('Choose gloves')).toHaveFocus()
    expect(button('Choose gloves')).toHaveAccessibleDescription('Choose gloves and a knife.')

    await pickGloves(user)
    expect(form()).not.toHaveTextContent('Choose gloves and a knife.')
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent('Choose a knife.')
    expect(button('Choose a knife')).toHaveFocus()
    expect(form()).not.toHaveTextContent(THANKS)
  })

  it('thanks for a new pair, and sends nothing', async () => {
    const { user, api } = await openForm()
    await pickGloves(user)
    await pickVanilla(user)
    await user.click(button('Send combo'))
    expect(within(form()).getByRole('status')).toHaveTextContent(THANKS)
    expect(button('Done')).toHaveFocus()
    expect(api.sent).toEqual([])
    await user.click(button('Done'))
    await user.click(row())
    expect(button('Choose gloves')).toBeInTheDocument()
  })

  // Criterion 38
  it('says that a pair is on the site, and asks why', async () => {
    const { user } = await openForm()
    await user.type(field(/^Description/), 'They match')
    await pickGloves(user)
    await pickRuby(user)
    const link = await within(form()).findByRole('link', { name: 'See it' })
    expect(link).toHaveAttribute('href', `/gloves/specialist/mogul#${ID}`)
    expect(link).toHaveAttribute('target', '_blank')
    expect(form()).toHaveTextContent('This combo is already on the site.')
    const why = field(/^Why submit it anyway\?$/)
    expect(why).toHaveValue('They match')
    expect(why).toBeRequired()

    await user.clear(why)
    await user.click(button('Send combo'))
    expect(why).toBeInvalid()
    expect(why).toHaveFocus()
    expect(why).toHaveAccessibleDescription('Tell us why, as we already have this one.')
    expect(form()).not.toHaveTextContent(THANKS)

    await user.type(why, 'A better one')
    expect(why).toBeValid()
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent(THANKS)
  })

  it('gives no notice for another pair', async () => {
    const { user } = await openForm()
    await pickGloves(user)
    await pickVanilla(user)
    expect(form()).not.toHaveTextContent('already on the site')
    await pickRuby(user, /^Knife:/)
    await within(form()).findByText(/already on the site/)
  })

  it('takes a pair when the combos do not load', async () => {
    const { user, api } = await openForm({ known: false })
    await pickGloves(user)
    await pickRuby(user)
    await waitFor(() => expect(api.requests.some(({ url }) => url.endsWith('/data/gloves/specialist/mogul.json'))).toBe(true))
    expect(form()).not.toHaveTextContent('already on the site')
    await user.click(button('Send combo'))
    expect(form()).toHaveTextContent(THANKS)
  })

  // Criterion 39
  it('keeps what was chosen and typed for the visit', async () => {
    const { user } = await openForm({ known: false })
    expect(asksBeforeLeaving()).toBe(false)
    await pickGloves(user)
    expect(asksBeforeLeaving()).toBe(true)
    await user.type(field(/^Contact/), 'me on Discord')
    await user.keyboard('{Escape}')
    await user.click(row())
    expect(button('Gloves: Specialist Gloves | Mogul')).toBeInTheDocument()
    expect(field(/^Contact/)).toHaveValue('me on Discord')
  })
})
