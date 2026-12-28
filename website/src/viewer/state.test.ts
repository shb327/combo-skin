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

  it('holds the open window’s agent over a retry, and forgets it when a window opens', () => {
    let state = viewerReducer(loaded(), { type: 'agent', comboId: 'playground', agent: 4613 })
    expect(state.active).toMatchObject({ agent: 4613, ownRefused: false })
    state = viewerReducer(state, { type: 'agent', comboId: 'playground', agent: null, ownRefused: true })
    state = viewerReducer(state, { type: 'fail', comboId: 'playground', attempt: 1, failure: { ...FAILED, retryable: true } })
    state = viewerReducer(state, { type: 'retry', comboId: 'playground' })
    expect(state.active).toMatchObject({ attempt: 2, agent: null, ownRefused: true })
    expect(viewerReducer(state, { type: 'agent', comboId: 'other', agent: 1 })).toBe(state)
    state = viewerReducer(state, { type: 'open', comboId: 'other', warn: false })
    expect(state.active).toMatchObject({ agent: undefined, ownRefused: false })
  })

  it('keeps the playground’s agent over a restart, and forgets it, not the map, when a window opens', () => {
    let state = viewerReducer(loaded(), { type: 'choose', choice: { map: 'de_nuke', agent: 4613 } })
    state = viewerReducer(state, { type: 'fail', comboId: 'playground', attempt: 1, failure: FAILED })
    state = viewerReducer(state, { type: 'restart', comboId: 'playground' })
    expect(state.choice).toEqual({ map: 'de_nuke', agent: 4613 })
    state = viewerReducer(state, { type: 'close', comboId: 'playground' })
    state = viewerReducer(state, { type: 'open', comboId: 'playground', warn: false })
    expect(state.choice).toEqual({ map: 'de_nuke', agent: null })
  })
})
