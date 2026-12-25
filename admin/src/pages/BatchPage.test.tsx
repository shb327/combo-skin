import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { COMBO_MESSAGES } from '../combos/messages'
import { FakeApi, refusal } from '../test/fakeApi'
import { layOutListItems } from '../test/layout'
import { renderApp, where } from '../test/render'

const BATCH = '/gloves/specialist/crimson-kimono/batch'
const RUBY = `${BATCH}/doppler-ruby`

const names = () =>
  within(screen.getByRole('list', { name: 'Knives' }))
    .getAllByRole('listitem')
    .map((r) => r.getAttribute('aria-label'))
const ratings = () => ['Karambit', 'Butterfly Knife', 'M9 Bayonet'].map((name) => [name, (rating(name) as HTMLInputElement).value])
const row = (name: string) => within(screen.getByRole('list', { name: 'Knives' })).getByRole('listitem', { name })
const rating = (name: string) => screen.getByLabelText(`Rating for ${name}`)

function withKarambit() {
  const fake = new FakeApi().withSession()
  const existing = fake.store.add({
    glove: 'specialist/crimson-kimono',
    knife: 'karambit/doppler-ruby',
    rating: 9.1,
    status: 'published',
    description: 'old',
  })
  return { fake, existing }
}

describe('choosing the knife finish', () => {
  it('lists the batch finish names, searchable, and opens the rows', async () => {
    const { fake, user } = renderApp(BATCH, new FakeApi().withSession())
    expect(await screen.findByRole('link', { name: /Doppler \(Ruby\)/ })).toHaveTextContent('3 knives')
    expect(fake.to('GET /admin/batches/finishes')).toHaveLength(1)
    await user.type(screen.getByLabelText('Find a knife finish'), 'sapph')
    expect(screen.queryByRole('link', { name: /Doppler \(Ruby\)/ })).toBeNull()
    await user.click(screen.getByRole('link', { name: /Doppler \(Sapphire\)/ }))
    await waitFor(() => expect(where()).toBe(`${BATCH}/doppler-sapphire`))
  })
})

describe('the batch rows', () => {
  it('lists every knife type in knife order, new ones ticked and the existing one not', async () => {
    const { fake } = withKarambit()
    renderApp(RUBY, fake)
    expect(await screen.findByRole('heading', { name: 'Specialist Gloves | Crimson Kimono with Doppler (Ruby)' })).toBeInTheDocument()
    const [request] = fake.to('GET /admin/batches/candidates')
    expect(Object.fromEntries(new URL(request.url).searchParams)).toEqual({
      glove_type: 'specialist',
      glove_finish: 'crimson-kimono',
      knife_finish: 'doppler-ruby',
    })
    const rows = within(screen.getByRole('list', { name: 'Knives' })).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Karambit', 'Butterfly Knife', 'M9 Bayonet'])
    expect(screen.getByRole('checkbox', { name: 'Update Karambit' })).not.toBeChecked()
    expect(row('Karambit')).toHaveTextContent('Already exists')
    expect(row('Karambit')).toHaveTextContent('Published')
    expect(row('Karambit')).toHaveTextContent('now 9.10')
    expect(row('Karambit')).toHaveTextContent('Description now: old')
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' })).toBeChecked()
  })

  it('fills ratings 0.05 apart, follows hand-set rows, and keeps the order', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    expect(rating('Karambit')).toHaveValue('9.50')
    expect(rating('Butterfly Knife')).toHaveValue('9.45')
    expect(rating('M9 Bayonet')).toHaveValue('9.40')

    await user.clear(rating('Butterfly Knife'))
    await user.type(rating('Butterfly Knife'), '9.8')
    expect(rating('M9 Bayonet')).toHaveValue('9.75')

    await user.click(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' }))
    expect(rating('M9 Bayonet')).toHaveValue('9.45')
    await user.click(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' }))

    await user.clear(screen.getByLabelText('Top rating'))
    await user.type(screen.getByLabelText('Top rating'), '8')
    expect(rating('Karambit')).toHaveValue('8.00')
    expect(rating('Butterfly Knife')).toHaveValue('9.80')
    expect(rating('M9 Bayonet')).toHaveValue('9.75')

    await user.click(screen.getByRole('button', { name: 'Refill from top' }))
    expect(rating('Butterfly Knife')).toHaveValue('7.95')
    expect(rating('M9 Bayonet')).toHaveValue('7.90')
    const rows = within(screen.getByRole('list', { name: 'Knives' })).getAllByRole('listitem')
    expect(rows.map((r) => r.getAttribute('aria-label'))).toEqual(['Karambit', 'Butterfly Knife', 'M9 Bayonet'])
  })

  it('gives one knife its own rating without moving the others', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '8.49')
    await user.click(screen.getByRole('button', { name: 'Own rating for Karambit' }))
    const ownField = screen.getByLabelText('Rating, Karambit only')
    expect(ownField).toHaveValue('8.49')
    expect(ownField).toHaveFocus()
    await user.clear(ownField)
    await user.type(ownField, '7')
    expect(ownField).toHaveValue('7')
    expect(screen.queryByLabelText('Rating for Karambit')).toBeNull()
    expect(row('Karambit')).toHaveTextContent('Own rating, not passed on')
    expect(rating('Butterfly Knife')).toHaveValue('8.44')
    expect(rating('M9 Bayonet')).toHaveValue('8.39')

    // A rating typed in a row still carries on down; Refill from top keeps the own rating.
    await user.clear(rating('Butterfly Knife'))
    await user.type(rating('Butterfly Knife'), '6')
    expect(rating('M9 Bayonet')).toHaveValue('5.95')
    await user.click(screen.getByRole('button', { name: 'Refill from top' }))
    expect(ownField).toHaveValue('7.00')
    expect(rating('Butterfly Knife')).toHaveValue('8.44')

    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(body.create.map((c: { knife_type: string; rating: number }) => [c.knife_type, c.rating])).toEqual([
      ['karambit', 7],
      ['butterfly', 8.44],
      ['m9-bayonet', 8.39],
    ])
  })

  it('returns a knife to the fill when its own rating is turned off', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await user.type(await screen.findByLabelText('Top rating'), '8.49')
    const toggle = screen.getByRole('button', { name: 'Own rating for Karambit' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await user.clear(screen.getByLabelText('Rating, Karambit only'))
    await user.type(screen.getByLabelText('Rating, Karambit only'), '7')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(rating('Karambit')).toHaveValue('8.49')
    expect(rating('Karambit')).toBeEnabled()
  })

  it('moves no other knife when a typed knife gets its own rating', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await user.type(await screen.findByLabelText('Top rating'), '8.49')
    await user.clear(rating('Butterfly Knife'))
    await user.type(rating('Butterfly Knife'), '9')
    expect(rating('M9 Bayonet')).toHaveValue('8.95')

    await user.click(screen.getByRole('button', { name: 'Own rating for Butterfly Knife' }))
    expect(screen.getByRole('button', { name: 'Own rating for Butterfly Knife' })).toHaveAttribute('aria-pressed', 'true')
    const ownField = screen.getByLabelText('Rating, Butterfly Knife only')
    expect(within(row('Butterfly Knife')).getAllByRole('textbox')).toEqual([ownField])
    expect(ownField).toHaveValue('9.00')
    expect(ownField).toHaveFocus()
    expect(rating('M9 Bayonet')).toHaveValue('8.95')

    await user.clear(ownField)
    await user.type(ownField, '7')
    expect(rating('M9 Bayonet')).toHaveValue('8.95')
    await user.tab()
    expect(ownField).toHaveValue('7.00')

    await user.click(screen.getByRole('button', { name: 'Own rating for Butterfly Knife' }))
    expect(rating('Butterfly Knife')).toHaveValue('9.00')
    expect(rating('M9 Bayonet')).toHaveValue('8.95')
  })

  it('keeps no rating among a knife own values', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await user.type(await screen.findByLabelText('Top rating'), '8.49')
    await user.click(screen.getByRole('button', { name: 'Own rating for Karambit' }))
    const ownValues = screen.getByRole('button', { name: 'Own values for Karambit' })
    expect(ownValues).toHaveTextContent(/^Own values for Karambit$/)
    await user.click(ownValues)
    expect(screen.queryByRole('button', { name: 'Set own rating for Karambit' })).toBeNull()
    expect(within(row('Karambit')).getAllByRole('textbox')).toHaveLength(1)
  })

  it('applies batch-wide values, overrides per row, and checks each row against its finish', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(`${BATCH}/blue-steel`, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9')
    const everyKnife = screen.getByRole('group', { name: 'Knife' })
    await user.type(within(everyKnife).getByLabelText('Float from'), '0')
    await user.type(within(everyKnife).getByLabelText('Float to'), '0.5')
    await user.type(within(screen.getByRole('group', { name: 'Gloves' })).getByLabelText('Pattern seeds'), '7')
    await user.type(screen.getByLabelText('Description'), 'Steel')

    // M9 Bayonet's Blue Steel starts at 0.06: the batch-wide range does not fit it.
    expect(row('M9 Bayonet')).toHaveTextContent("Knife float from: Outside this finish's range, 0.06 to 0.80.")
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    expect(fake.to('POST /admin/batches')).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Own values for M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Set own knife values for M9 Bayonet' }))
    const own = screen.getByRole('group', { name: 'Knife, M9 Bayonet only' })
    await user.clear(within(own).getByLabelText('Float from'))
    await user.type(within(own).getByLabelText('Float from'), '0.06')
    expect(row('M9 Bayonet')).not.toHaveTextContent('Outside')
    // Clear returns a row to the batch-wide range, and its error with it.
    await user.click(screen.getByRole('button', { name: 'Clear own knife values for M9 Bayonet' }))
    expect(row('M9 Bayonet')).toHaveTextContent('Outside')
    await user.click(screen.getByRole('button', { name: 'Set own knife values for M9 Bayonet' }))
    const again = screen.getByRole('group', { name: 'Knife, M9 Bayonet only' })
    await user.clear(within(again).getByLabelText('Float from'))
    await user.type(within(again).getByLabelText('Float from'), '0.06')

    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    const glove = { float_from: null, float_to: null, seeds: [7] }
    expect(body).toEqual({
      glove: { type_slug: 'specialist', finish_slug: 'crimson-kimono' },
      knife_finish: 'blue-steel',
      create: [
        { knife_type: 'karambit', rating: 9, description: 'Steel', glove, knife: { float_from: 0, float_to: 0.5, seeds: [] }, screenshot_agent: null },
        { knife_type: 'butterfly', rating: 8.95, description: 'Steel', glove, knife: { float_from: 0, float_to: 0.5, seeds: [] }, screenshot_agent: null },
        { knife_type: 'm9-bayonet', rating: 8.9, description: 'Steel', glove, knife: { float_from: 0.06, float_to: 0.5, seeds: [] }, screenshot_agent: null },
      ],
      update: [],
    })
  })

  it('clears an override back to the batch-wide value, and takes no knife values on Vanilla', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(`${BATCH}/vanilla`, fake)
    await user.type(await screen.findByLabelText('Top rating'), '5')
    expect(within(screen.getByRole('group', { name: 'Knife' })).getByText('Vanilla has no float or pattern.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Own values for Karambit' }))
    expect(screen.queryByRole('button', { name: 'Set own knife values for Karambit' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Set own description for Karambit' }))
    await user.type(screen.getByLabelText('Description, Karambit only'), 'Plain')
    await user.click(screen.getByRole('button', { name: 'Clear own description for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const { create } = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(create.map((c: { description: string | null }) => c.description)).toEqual([null, null, null])
    expect(create[0].knife).toEqual({ float_from: null, float_to: null, seeds: [] })
  })
})

describe('the batch order', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reorders this batch only, and the fill follows the order', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    expect(screen.queryByRole('button', { name: /^Move / })).toBeNull()
    expect(screen.getByRole('button', { name: 'Drag Karambit' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Position of M9 Bayonet'), '1')
    expect(names()).toEqual(['M9 Bayonet', 'Karambit', 'Butterfly Knife'])
    expect(screen.getByText('M9 Bayonet moved to position 1.')).toBeInTheDocument()
    expect(rating('M9 Bayonet')).toHaveValue('9.50')
    expect(rating('Karambit')).toHaveValue('9.45')
    expect(rating('Butterfly Knife')).toHaveValue('9.40')
    expect(fake.to('PUT /admin/knife-order')).toHaveLength(0)

    // Another knife finish starts from the shared order.
    await user.click(screen.getByRole('link', { name: 'Choose another knife finish' }))
    await user.click(await screen.findByRole('link', { name: /Blue Steel/ }))
    await waitFor(() => expect(names()).toEqual(['Karambit', 'Butterfly Knife', 'M9 Bayonet']))
  })

  it('moves a knife by dragging its handle with the keyboard, and the fill follows', async () => {
    layOutListItems()
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    const handle = screen.getByRole('button', { name: 'Drag M9 Bayonet' })
    handle.focus()
    await user.keyboard('[Space]')
    await user.keyboard('[ArrowUp]')
    await user.keyboard('[ArrowUp]')
    await user.keyboard('[Space]')
    await waitFor(() => expect(names()).toEqual(['M9 Bayonet', 'Karambit', 'Butterfly Knife']))
    expect(rating('M9 Bayonet')).toHaveValue('9.50')
    expect(rating('Karambit')).toHaveValue('9.45')
    expect(rating('Butterfly Knife')).toHaveValue('9.40')
    expect(await screen.findByText('M9 Bayonet moved to position 1.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Drag M9 Bayonet' })).toHaveFocus())
    expect(fake.to('PUT /admin/knife-order')).toHaveLength(0)
  })

  it('leaves the order as it was when a drag is cancelled', async () => {
    layOutListItems()
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await screen.findByLabelText('Top rating')
    screen.getByRole('button', { name: 'Drag Karambit' }).focus()
    await user.keyboard('[Space]')
    await user.keyboard('[ArrowDown]')
    await user.keyboard('[Escape]')
    expect(await screen.findByText('Moving Karambit was cancelled.')).toBeInTheDocument()
    expect(names()).toEqual(['Karambit', 'Butterfly Knife', 'M9 Bayonet'])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Drag Karambit' })).toHaveFocus())
  })

  it('locks the order after Refill from top until Change order, and saves in the batch order', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.selectOptions(screen.getByLabelText('Position of M9 Bayonet'), '1')
    await user.click(screen.getByRole('button', { name: 'Refill from top' }))
    expect(screen.queryByRole('button', { name: /^Drag / })).toBeNull()
    expect(screen.queryByLabelText(/^Position of /)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Change order' }))
    expect(screen.queryByRole('button', { name: 'Change order' })).toBeNull()
    expect(screen.getByLabelText('Position of Karambit')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Drag Karambit' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Refill from top' }))
    expect(screen.queryByLabelText('Position of Karambit')).toBeNull()
    expect(screen.getByRole('button', { name: 'Change order' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(body.create.map((c: { knife_type: string; rating: number }) => [c.knife_type, c.rating])).toEqual([
      ['m9-bayonet', 9.5],
      ['karambit', 9.45],
      ['butterfly', 9.4],
    ])
  })

  it('keeps the order, lock and step when the page is left and opened again', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.selectOptions(screen.getByLabelText('Position of M9 Bayonet'), '1')
    await user.clear(screen.getByLabelText('Step'))
    await user.type(screen.getByLabelText('Step'), '0.1')
    await user.click(screen.getByRole('button', { name: 'Refill from top' }))
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(where()).toBe(BATCH.replace('/batch', '')))
    window.history.back()
    await waitFor(() => expect(where()).toBe(RUBY))
    await waitFor(() => expect(names()).toEqual(['M9 Bayonet', 'Karambit', 'Butterfly Knife']))
    expect(screen.getByLabelText('Step')).toHaveValue('0.10')
    expect(screen.getByRole('button', { name: 'Change order' })).toBeInTheDocument()
    expect(rating('Karambit')).toHaveValue('9.40')
  })
})

describe('the batch step', () => {
  it('starts at 0.05 and sets how much less each next knife gets', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    const step = await screen.findByLabelText('Step')
    expect(step).toHaveValue('0.05')
    expect(screen.getByText('Each next knife gets the step less, never below 0.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Top rating'), '9.5')
    await user.clear(step)
    await user.type(step, '0.10')
    expect(ratings()).toEqual([
      ['Karambit', '9.50'],
      ['Butterfly Knife', '9.40'],
      ['M9 Bayonet', '9.30'],
    ])
    await user.keyboard('{ArrowUp}')
    expect(step).toHaveValue('0.11')
    expect(rating('M9 Bayonet')).toHaveValue('9.28')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(step).toHaveValue('0.09')
  })

  it.each([
    ['0', 'Step must be from 0.01 to 1.00.'],
    ['1.01', 'Step must be from 0.01 to 1.00.'],
    ['abc', 'Enter a number such as 0.05.'],
    ['0.055', 'Use at most 2 decimals.'],
  ])('refuses %s and saves nothing while a knife follows the fill', async (typed, message) => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.clear(screen.getByLabelText('Step'))
    await user.type(screen.getByLabelText('Step'), typed)
    expect(screen.getByLabelText('Step')).toHaveAccessibleDescription(message)
    expect(rating('Butterfly Knife')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    expect(screen.getByRole('alert')).toHaveTextContent(`Step: ${message}`)
    expect(fake.to('POST /admin/batches')).toHaveLength(0)
  })

  it('asks for a step only when a knife follows the fill', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.clear(screen.getByLabelText('Step'))
    expect(screen.getByLabelText('Step')).not.toHaveAccessibleDescription()
    for (const name of ['Butterfly Knife', 'M9 Bayonet']) {
      await user.click(screen.getByRole('checkbox', { name: `Include ${name}` }))
    }
    await user.click(screen.getByRole('button', { name: 'Save 1 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
  })
})

describe('saving a batch', () => {
  it('creates the ticked rows, updates the chosen existing one, and publishes the new ones', async () => {
    const { fake, existing } = withKarambit()
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    expect(row('Karambit')).toHaveTextContent('Description now: old · after saving: old')
    await user.type(screen.getByLabelText('Top rating'), '9.5')
    await user.type(screen.getByLabelText('Description'), 'Ruby')
    expect(row('Karambit')).toHaveTextContent('after saving: Ruby')
    await user.click(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Save 2 as drafts' }))

    expect(await screen.findByText('Saved 1 new combo as drafts and updated 1.')).toBeInTheDocument()
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(body.create.map((c: { knife_type: string; rating: number }) => [c.knife_type, c.rating])).toEqual([['butterfly', 9.45]])
    expect(screen.queryByText(/Description now/)).toBeNull()
    expect(body.update).toEqual([{ id: existing.id, version: 1, rating: 9.5, description: 'Ruby' }])
    const saved = screen.getByRole('list', { name: 'Saved' })
    expect(saved).toHaveTextContent('Butterfly Knife | Doppler (Ruby)9.45Created')
    expect(saved).toHaveTextContent('Karambit | Doppler (Ruby)9.50Updated')

    await user.click(screen.getByRole('button', { name: 'Publish these 1 new combo' }))
    expect(await screen.findByText('Published 1 combo.')).toBeInTheDocument()
    const created = fake.store.combos.find((c) => c.knife.type_slug === 'butterfly')
    expect(JSON.parse(fake.to('POST /admin/combos/publish')[0].body)).toEqual({ ids: [created?.id] })
  })

  it('keeps an updated combo description unless one is typed', async () => {
    const { fake, existing } = withKarambit()
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await user.type(screen.getByLabelText('Top rating'), '9.5')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(JSON.parse(fake.to('POST /admin/batches')[0].body).update).toEqual([
      { id: existing.id, version: 1, rating: 9.5, description: 'old' },
    ])
    expect(fake.store.get(existing.id)?.description).toBe('old')
  })

  it('clears an updated combo description with an empty own description', async () => {
    const { fake, existing } = withKarambit()
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await user.type(screen.getByLabelText('Top rating'), '9.5')
    await user.click(screen.getByRole('button', { name: 'Own values for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Set own description for Karambit' }))
    await user.clear(screen.getByLabelText('Description, Karambit only'))
    expect(row('Karambit')).toHaveTextContent('after saving: none')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(JSON.parse(fake.to('POST /admin/batches')[0].body).update[0]).toMatchObject({ id: existing.id, description: null })
  })

  it.each([
    ['null', null, '', null],
    ['blank batch text', 'old', '   ', 'old'],
  ])('handles an existing description: %s', async (_, current, batchText, sent) => {
    const { fake, existing } = withKarambit()
    existing.description = current
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await user.type(screen.getByLabelText('Top rating'), '9.5')
    if (batchText) await user.type(screen.getByLabelText('Description'), batchText)
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(JSON.parse(fake.to('POST /admin/batches')[0].body).update[0].description).toBe(sent)
  })

  it('starts an existing combo own description from its current one', async () => {
    const { fake } = withKarambit()
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Own values for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Set own description for Karambit' }))
    expect(screen.getByLabelText('Description, Karambit only')).toHaveValue('old')
    expect(row('Karambit')).toHaveTextContent('after saving: old')
  })

  it('sends nothing with no row ticked', async () => {
    const { user } = renderApp(RUBY, new FakeApi().withSession())
    for (const name of ['Karambit', 'Butterfly Knife', 'M9 Bayonet']) {
      await user.click(await screen.findByRole('checkbox', { name: `Include ${name}` }))
    }
    expect(screen.getByRole('button', { name: 'Save 0 as drafts' })).toBeDisabled()
  })

  it('shows a refusal on the row it points at and keeps every value', async () => {
    const fake = new FakeApi().withSession()
    fake.next('POST /admin/batches', refusal([['body', 'create', 1, 'knife', 'float_to'], 'float_outside_finish']))
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    // With Butterfly Knife unticked, the second row sent is M9 Bayonet.
    await user.click(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' }))
    await user.click(screen.getByRole('button', { name: 'Save 2 as drafts' }))
    await waitFor(() => expect(row('M9 Bayonet')).toHaveTextContent("Knife float to: Outside this finish's range."))
    expect(row('Butterfly Knife')).not.toHaveTextContent('Outside')
    expect(screen.getByRole('alert')).toHaveTextContent('M9 Bayonet, knife float to')
    expect(screen.getByLabelText('Top rating')).toHaveValue('9.50')
    expect(rating('M9 Bayonet')).toHaveValue('9.45')
  })

  it('reloads the rows when combos changed, keeping the owner values', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.clear(rating('Butterfly Knife'))
    await user.type(rating('Butterfly Knife'), '9.9')
    // Another admin adds Butterfly Knife meanwhile.
    fake.store.add({ glove: 'specialist/crimson-kimono', knife: 'butterfly/doppler-ruby', rating: 7, by: 'another-admin' })
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(COMBO_MESSAGES.batchChanged)
    await waitFor(() => expect(row('Butterfly Knife')).toHaveTextContent('Already exists'))
    expect(fake.to('GET /admin/batches/candidates')).toHaveLength(2)
    expect(screen.getByRole('checkbox', { name: 'Update Butterfly Knife' })).not.toBeChecked()
    await user.click(screen.getByRole('checkbox', { name: 'Update Butterfly Knife' }))
    expect(rating('Butterfly Knife')).toHaveValue('9.90')
    expect(rating('Karambit')).toHaveValue('9.50')
  })
})

describe('screenshot agents in a batch', () => {
  it('gives every new knife the batch-wide agent, with own agents per knife', async () => {
    const { fake, existing } = withKarambit()
    const { user } = renderApp(RUBY, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await user.type(screen.getByLabelText('Top rating'), '9')
    const everyKnife = screen.getByRole('group', { name: 'Screenshot agent' })
    expect(await within(everyKnife).findByText('Default')).toBeInTheDocument()
    await user.type(within(everyKnife).getByRole('combobox', { name: 'Find a screenshot agent' }), 'darryl')
    await user.keyboard('{ArrowDown}{Enter}')

    // Butterfly: its own agent. M9 Bayonet: its own "Default", while the batch has Darryl.
    await user.click(screen.getByRole('button', { name: 'Own values for Butterfly Knife' }))
    await user.click(screen.getByRole('button', { name: 'Set own screenshot agent for Butterfly Knife' }))
    const butterfly = screen.getByRole('group', { name: 'Screenshot agent, Butterfly Knife only' })
    await user.type(within(butterfly).getByRole('combobox'), 'buckshot')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.click(screen.getByRole('button', { name: 'Own values for M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Set own screenshot agent for M9 Bayonet' }))
    const m9 = screen.getByRole('group', { name: 'Screenshot agent, M9 Bayonet only' })
    await user.click(within(m9).getByRole('button', { name: 'Use default' }))
    expect(within(m9).getByText('Default')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set own screenshot agent for Karambit' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(body.create.map((c: { knife_type: string; screenshot_agent: number | null }) => [c.knife_type, c.screenshot_agent])).toEqual([
      ['butterfly', 4619],
      ['m9-bayonet', null],
    ])
    expect(body.update).toEqual([{ id: existing.id, version: 1, rating: 9, description: 'old' }])
  })

  it('returns a knife to the batch-wide agent when its own is cleared', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9')
    const everyKnife = screen.getByRole('group', { name: 'Screenshot agent' })
    await user.type(await within(everyKnife).findByRole('combobox'), 'darryl')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.click(screen.getByRole('button', { name: 'Own values for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Set own screenshot agent for Karambit' }))
    const own = screen.getByRole('group', { name: 'Screenshot agent, Karambit only' })
    await user.type(within(own).getByRole('combobox'), 'buckshot')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.click(screen.getByRole('button', { name: 'Clear own screenshot agent for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const { create } = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(create.map((c: { screenshot_agent: number }) => c.screenshot_agent)).toEqual([4613, 4613, 4613])
  })
})

describe('an agent refused in a batch', () => {
  it('shows the refusal on the row it points at', async () => {
    const fake = new FakeApi().withSession()
    fake.next('POST /admin/batches', refusal([['body', 'create', 1, 'screenshot_agent'], 'agent_retired']))
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(row('Butterfly Knife')).toHaveTextContent('Screenshot agent: This agent is no longer in the game.'))
    expect(row('Karambit')).not.toHaveTextContent('no longer in the game')
    expect(screen.getByRole('alert')).toHaveTextContent('Butterfly Knife, screenshot agent')
  })

  it('shows it at the knife own agent when it has one', async () => {
    const fake = new FakeApi().withSession()
    fake.next('POST /admin/batches', refusal([['body', 'create', 0, 'screenshot_agent'], 'agent_retired']))
    const { user } = renderApp(RUBY, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9.5')
    await user.click(screen.getByRole('button', { name: 'Own values for Karambit' }))
    await user.click(screen.getByRole('button', { name: 'Set own screenshot agent for Karambit' }))
    const own = screen.getByRole('group', { name: 'Screenshot agent, Karambit only' })
    await user.type(within(own).getByRole('combobox'), 'darryl')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    const search = within(own).getByRole('combobox')
    await waitFor(() => expect(search).toHaveAccessibleDescription('This agent is no longer in the game.'))
  })
})

describe('a special pattern for the batch', () => {
  const CASE = `${BATCH}/case-hardened`
  const everyKnife = () => screen.getByRole('group', { name: 'Knife' })
  type Created = { knife_type: string; knife: Record<string, unknown> }
  const sentKnives = (fake: FakeApi) =>
    (JSON.parse(fake.to('POST /admin/batches')[0].body).create as Created[]).map((c) => [c.knife_type, c.knife])

  async function pickForBatch(user: ReturnType<typeof renderApp>['user'], name: string) {
    await user.type(await screen.findByLabelText('Top rating'), '9')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Add special pattern' }))
    await user.click(within(everyKnife()).getByRole('button', { name }))
  }

  it('gives every new knife its own seed of the group', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(CASE, fake)
    await user.type(await screen.findByLabelText('Top rating'), '9')
    expect(row('Karambit')).not.toHaveTextContent('Blue Gem')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Add special pattern' }))
    const list = within(everyKnife()).getByRole('list', { name: 'Special patterns' })
    expect(within(list).getAllByRole('button').map((b) => b.textContent)).toEqual(['Gold Gem', 'Blue Gem', 'Test Pattern'])
    await user.click(within(list).getByRole('button', { name: 'Blue Gem' }))

    expect(within(everyKnife()).getByRole('group', { name: 'Special pattern' })).toHaveTextContent('Blue Gem')
    expect(within(everyKnife()).queryByLabelText('Pattern seeds')).toBeNull()
    expect(everyKnife()).toHaveTextContent('Each knife gets its own Blue Gem seed.')
    expect(row('Karambit')).toHaveTextContent('Blue Gem · 387')
    expect(row('Butterfly Knife')).toHaveTextContent('Blue Gem · 670')
    expect(row('M9 Bayonet')).toHaveTextContent('Blue Gem · 601')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const knife = (seed: number) => ({ float_from: null, float_to: null, seeds: [seed], pattern_group: 'blue-gem' })
    expect(sentKnives(fake)).toEqual([
      ['karambit', knife(387)],
      ['butterfly', knife(670)],
      ['m9-bayonet', knife(601)],
    ])
    expect(fake.store.combos.map((c) => c.knife.pattern_group?.name)).toEqual(['Blue Gem', 'Blue Gem', 'Blue Gem'])
  })

  it('unticks the knife the group does not cover, and says why', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await pickForBatch(user, 'Gold Gem')
    expect(row('Karambit')).toHaveTextContent('Gold Gem · 128')
    expect(row('M9 Bayonet')).toHaveTextContent('Gold Gem · 92')
    const butterfly = screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })
    expect(butterfly).not.toBeChecked()
    expect(row('Butterfly Knife')).toHaveTextContent('Unticked: no Gold Gem for this knife')
    expect(butterfly).toHaveAccessibleDescription('Unticked: no Gold Gem for this knife')
    expect(screen.getByRole('checkbox', { name: 'Include Karambit' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Save 2 as drafts' })).toBeInTheDocument()
    expect(everyKnife()).toHaveTextContent(
      '1 knife with no Gold Gem unticked and moved to the end: Butterfly Knife. Tick one to include it with any pattern.',
    )
    expect(screen.getByText('Unticked 1 knife with no Gold Gem and moved it to the end: Butterfly Knife.')).toBeInTheDocument()
  })

  it('moves the knives the group unticks to the end of the batch', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await user.selectOptions(await screen.findByLabelText('Position of M9 Bayonet'), '1')
    expect(names()).toEqual(['M9 Bayonet', 'Karambit', 'Butterfly Knife'])
    await pickForBatch(user, 'Test Pattern')
    expect(names()).toEqual(['Karambit', 'M9 Bayonet', 'Butterfly Knife'])
    expect(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).not.toBeChecked()
    expect(everyKnife()).toHaveTextContent('2 knives with no Test Pattern unticked and moved to the end: M9 Bayonet, Butterfly Knife.')
    expect(
      screen.getByText('Unticked 2 knives with no Test Pattern and moved them to the end: M9 Bayonet, Butterfly Knife.'),
    ).toBeInTheDocument()
  })

  it('stops saying the knives were moved to the end once one is moved away', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await pickForBatch(user, 'Gold Gem')
    await user.selectOptions(screen.getByLabelText('Position of Butterfly Knife'), '1')
    expect(names()).toEqual(['Butterfly Knife', 'Karambit', 'M9 Bayonet'])
    expect(everyKnife()).toHaveTextContent(
      '1 knife with no Gold Gem unticked: Butterfly Knife. Tick one to include it with any pattern.',
    )
    expect(everyKnife()).not.toHaveTextContent('moved to the end')
  })

  it('keeps the order the group made when the page is left and opened again', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await user.selectOptions(await screen.findByLabelText('Position of M9 Bayonet'), '1')
    await pickForBatch(user, 'Test Pattern')
    expect(names()).toEqual(['Karambit', 'M9 Bayonet', 'Butterfly Knife'])
    await user.click(screen.getByRole('link', { name: 'Back' }))
    await waitFor(() => expect(where()).not.toBe(CASE))
    window.history.back()
    await waitFor(() => expect(where()).toBe(CASE))
    await waitFor(() => expect(names()).toEqual(['Karambit', 'M9 Bayonet', 'Butterfly Knife']))
    expect(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).not.toBeChecked()
  })

  it('changes no rating when it moves knives', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await pickForBatch(user, 'Gold Gem')
    expect(names()).toEqual(['Karambit', 'M9 Bayonet', 'Butterfly Knife'])
    expect(rating('Karambit')).toHaveValue('9.00')
    expect(rating('M9 Bayonet')).toHaveValue('8.95')
  })

  it('sends a knife ticked again by hand with any pattern', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(CASE, fake)
    await pickForBatch(user, 'Gold Gem')
    await user.click(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' }))
    expect(row('Butterfly Knife')).toHaveTextContent('No Gold Gem for this knife')
    expect(row('Butterfly Knife')).not.toHaveTextContent('Unticked')
    expect(everyKnife()).not.toHaveTextContent('unticked')
    // Ticked again by hand, it stays at the end, where the group moved it (spec 025).
    expect(names()).toEqual(['Karambit', 'M9 Bayonet', 'Butterfly Knife'])
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(sentKnives(fake)).toEqual([
      ['karambit', { float_from: null, float_to: null, seeds: [128], pattern_group: 'gold-gem' }],
      ['m9-bayonet', { float_from: null, float_to: null, seeds: [92], pattern_group: 'gold-gem' }],
      ['butterfly', { float_from: null, float_to: null, seeds: [] }],
    ])
  })

  it('ticks the knife again when the group is removed, and another group decides again', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await pickForBatch(user, 'Gold Gem')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Remove special pattern Gold Gem' }))
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).toBeChecked()
    expect(screen.getByText('Ticked again: Butterfly Knife.')).toBeInTheDocument()
    expect(everyKnife()).not.toHaveTextContent('unticked')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Add special pattern' }))
    await user.click(within(everyKnife()).getByRole('button', { name: 'Blue Gem' }))
    for (const name of ['Karambit', 'Butterfly Knife', 'M9 Bayonet']) {
      expect(screen.getByRole('checkbox', { name: `Include ${name}` })).toBeChecked()
    }
    expect(row('Butterfly Knife')).toHaveTextContent('Blue Gem · 670')
  })

  it('never ticks a knife unticked by hand', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await user.click(await screen.findByRole('checkbox', { name: 'Include Butterfly Knife' }))
    await pickForBatch(user, 'Gold Gem')
    expect(row('Butterfly Knife')).not.toHaveTextContent('Unticked')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Remove special pattern Gold Gem' }))
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).not.toBeChecked()
  })

  it('unticks a knife ticked by hand again after the group is removed and picked again', async () => {
    const { user } = renderApp(CASE, new FakeApi().withSession())
    await pickForBatch(user, 'Gold Gem')
    await user.click(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' }))
    await user.click(within(everyKnife()).getByRole('button', { name: 'Remove special pattern Gold Gem' }))
    await user.click(within(everyKnife()).getByRole('button', { name: 'Add special pattern' }))
    await user.click(within(everyKnife()).getByRole('button', { name: 'Gold Gem' }))
    expect(screen.getByRole('checkbox', { name: 'Include Butterfly Knife' })).not.toBeChecked()
    expect(row('Butterfly Knife')).toHaveTextContent('Unticked: no Gold Gem for this knife')
  })

  it('leaves a combo that exists and a knife with own knife values ticked', async () => {
    const fake = new FakeApi().withSession()
    fake.store.add({ glove: 'specialist/crimson-kimono', knife: 'butterfly/case-hardened', rating: 9.5 })
    const { user } = renderApp(CASE, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Butterfly Knife' }))
    await user.click(screen.getByRole('button', { name: 'Own values for M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Set own knife values for M9 Bayonet' }))
    await pickForBatch(user, 'Test Pattern')
    expect(screen.getByRole('checkbox', { name: 'Update Butterfly Knife' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Include M9 Bayonet' })).toBeChecked()
    expect(screen.queryByText(/Unticked/)).toBeNull()
  })

  it('takes a knife own seeds and no group from its own knife values', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(CASE, fake)
    await pickForBatch(user, 'Gold Gem')
    await user.click(screen.getByRole('button', { name: 'Own values for M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Set own knife values for M9 Bayonet' }))
    const own = screen.getByRole('group', { name: 'Knife, M9 Bayonet only' })
    expect(within(own).getByLabelText('Pattern seeds')).toHaveValue('92')
    expect(within(own).getByRole('group', { name: 'Special pattern' })).toHaveTextContent('Gold Gem')
    await user.click(within(own).getByRole('button', { name: 'Remove special pattern Gold Gem' }))
    await user.clear(within(own).getByLabelText('Pattern seeds'))
    await user.type(within(own).getByLabelText('Pattern seeds'), '1')
    expect(row('M9 Bayonet')).not.toHaveTextContent('Gold Gem')
    await user.click(screen.getByRole('button', { name: 'Save 2 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(sentKnives(fake)[1]).toEqual(['m9-bayonet', { float_from: null, float_to: null, seeds: [1] }])
    expect(sentKnives(fake)[0]).toEqual(['karambit', { float_from: null, float_to: null, seeds: [128], pattern_group: 'gold-gem' }])
  })

  it('returns a knife to the batch-wide group when its own values are cleared, and leaves existing combos alone', async () => {
    const fake = new FakeApi().withSession()
    const existing = fake.store.add({ glove: 'specialist/crimson-kimono', knife: 'karambit/case-hardened', rating: 9.5 })
    const { user } = renderApp(CASE, fake)
    await user.click(await screen.findByRole('checkbox', { name: 'Update Karambit' }))
    await pickForBatch(user, 'Gold Gem')
    expect(row('Karambit')).not.toHaveTextContent('Gold Gem')
    await user.click(screen.getByRole('button', { name: 'Own values for M9 Bayonet' }))
    await user.click(screen.getByRole('button', { name: 'Set own knife values for M9 Bayonet' }))
    const own = screen.getByRole('group', { name: 'Knife, M9 Bayonet only' })
    await user.click(within(own).getByRole('button', { name: 'Remove special pattern Gold Gem' }))
    await user.click(within(own).getByRole('button', { name: 'Add special pattern' }))
    expect(within(own).getAllByRole('button', { name: / · / }).map((b) => b.textContent)).toEqual(['Gold Gem · 92', 'Blue Gem · 601'])
    await user.click(within(own).getByRole('button', { name: 'Blue Gem · 601' }))
    expect(row('M9 Bayonet')).toHaveTextContent('Blue Gem · 601')
    await user.click(screen.getByRole('button', { name: 'Clear own knife values for M9 Bayonet' }))
    expect(row('M9 Bayonet')).toHaveTextContent('Gold Gem · 92')

    // Butterfly Knife has no Gold Gem seed, so it was unticked.
    await user.click(screen.getByRole('button', { name: 'Save 2 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    const body = JSON.parse(fake.to('POST /admin/batches')[0].body)
    expect(body.create.map((c: Created) => [c.knife_type, c.knife])).toEqual([
      ['m9-bayonet', { float_from: null, float_to: null, seeds: [92], pattern_group: 'gold-gem' }],
    ])
    expect(body.update).toEqual([{ id: existing.id, version: 1, rating: 9, description: null }])
    expect(fake.store.get(existing.id)?.knife.pattern_group).toBeNull()
  })

  it('returns to typed seeds when the batch-wide group is removed', async () => {
    const fake = new FakeApi().withSession()
    const { user } = renderApp(CASE, fake)
    await pickForBatch(user, 'Blue Gem')
    await user.click(within(everyKnife()).getByRole('button', { name: 'Remove special pattern Blue Gem' }))
    expect(row('Karambit')).not.toHaveTextContent('Blue Gem')
    await user.type(within(everyKnife()).getByLabelText('Pattern seeds'), '5')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(fake.to('POST /admin/batches')).toHaveLength(1))
    expect(sentKnives(fake).map(([, knife]) => knife)).toEqual(Array(3).fill({ float_from: null, float_to: null, seeds: [5] }))
  })

  it('offers nothing for a finish without groups', async () => {
    renderApp(RUBY, new FakeApi().withSession())
    await screen.findByLabelText('Top rating')
    expect(screen.queryByRole('button', { name: 'Add special pattern' })).toBeNull()
  })

  it('shows a refusal of a row group on that row', async () => {
    const fake = new FakeApi().withSession()
    fake.next('POST /admin/batches', refusal([['body', 'create', 2, 'knife', 'pattern_group'], 'pattern_group_not_for_item']))
    const { user } = renderApp(CASE, fake)
    await pickForBatch(user, 'Blue Gem')
    await user.click(screen.getByRole('button', { name: 'Save 3 as drafts' }))
    await waitFor(() => expect(row('M9 Bayonet')).toHaveTextContent('Knife special pattern: This pattern group is not for this item.'))
    expect(screen.getByRole('alert')).toHaveTextContent('M9 Bayonet, knife special pattern: This pattern group is not for this item.')
  })
})
