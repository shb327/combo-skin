import { screen, within } from '@testing-library/react'
import { expect } from 'vitest'

/** The finish cards of a type page: links to the finishes' combos pages. */
export const finishCards = () =>
  screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.endsWith('/combos'))

/** A finish card with no count: only its name, and no strip. */
export function expectNoCount(card: HTMLElement) {
  expect(card.textContent).toBe(within(card).getByRole('heading').textContent)
  expect(card.querySelector('p')).toBeNull()
}

/** A finish card whose finish has no combos, once the counts have loaded: phones say so where the
 * others show their count; from 768 px wide it shows only its name. */
export function expectNoCombos(card: HTMLElement) {
  const name = within(card).getByRole('heading').textContent
  expect(card.textContent).toBe(`${name}No combos yet`)
  expect(within(card).getByText('No combos yet').closest('[class~="md:hidden"]')).not.toBeNull()
}
