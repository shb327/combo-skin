import { describe, expect, it } from 'vitest'
import { INITIAL, viewerReducer, type ViewerState } from './state'

const FAILED = { kind: 'cannot-draw' as const, text: "This pair couldn't be drawn.", retryable: false }

function loaded(): ViewerState {
  let state = viewerReducer(INITIAL, { type: 'open', comboId: 'playground', warn: false })
  state = viewerReducer(state, { type: 'loaded', comboId: 'playground', attempt: 1 })
  return state
}

describe('the visit state', () => {
  it('marks the pair a failure names, not the window', () => {
    const state = viewerReducer(loaded(), {
      type: 'fail',
      comboId: 'playground',
      attempt: 1,
      failure: FAILED,
      drawKey: 'pair:sport.hedge-maze+karambit.nope',
    })
    expect(state.active?.phase).toBe('error')
    expect([...state.cannotDraw]).toEqual(['pair:sport.hedge-maze+karambit.nope'])
  })

  it('restarts after any failure with a new attempt, and only after a failure', () => {
    expect(viewerReducer(loaded(), { type: 'restart', comboId: 'playground' }).active?.phase).toBe('loaded')
    const failed = viewerReducer(loaded(), { type: 'fail', comboId: 'playground', attempt: 1, failure: FAILED })
    expect(viewerReducer(failed, { type: 'retry', comboId: 'playground' })).toBe(failed)
    const restarted = viewerReducer(failed, { type: 'restart', comboId: 'playground' })
    expect(restarted.active).toMatchObject({ phase: 'loading', attempt: 2, failure: null })
  })
})
