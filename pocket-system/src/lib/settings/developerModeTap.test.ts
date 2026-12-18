import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEV_MODE_TAP_WINDOW_MS,
  INITIAL_DEV_MODE_TAP,
  nextDevModeTap,
  type DevModeTapState,
} from './developerModeTap.ts'

function tapN(
  n: number,
  startAt: number,
  stepMs: number,
  on = false,
): { state: DevModeTapState; actions: string[] } {
  let state = INITIAL_DEV_MODE_TAP
  const actions: string[] = []
  for (let i = 0; i < n; i += 1) {
    const r = nextDevModeTap(state, startAt + i * stepMs, on)
    state = r.state
    actions.push(
      r.action.kind === 'countdown'
        ? `countdown:${r.action.remaining}`
        : r.action.kind,
    )
  }
  return { state, actions }
}

describe('nextDevModeTap', () => {
  it('stays silent for taps 1-3, counts down from the 4th, enables on the 7th', () => {
    const { actions } = tapN(7, 1000, 500)
    assert.deepEqual(actions, [
      'idle',
      'idle',
      'idle',
      'countdown:3',
      'countdown:2',
      'countdown:1',
      'enabled',
    ])
  })

  it('resets the count when the gap exceeds the window', () => {
    const first = tapN(5, 0, 100)
    const late = nextDevModeTap(
      first.state,
      first.state.lastAt + DEV_MODE_TAP_WINDOW_MS + 1,
      false,
    )
    assert.equal(late.state.count, 1)
    assert.equal(late.action.kind, 'idle')
  })

  it('keeps counting when the gap is exactly the window', () => {
    const first = tapN(5, 0, 100)
    const edge = nextDevModeTap(
      first.state,
      first.state.lastAt + DEV_MODE_TAP_WINDOW_MS,
      false,
    )
    assert.equal(edge.state.count, 6)
    assert.equal(edge.action.kind, 'countdown')
  })

  it('after enabling, the counter is cleared', () => {
    const { state } = tapN(7, 0, 100)
    assert.equal(state.count, 0)
  })

  it('reports already-on without turning anything else', () => {
    const r = nextDevModeTap(INITIAL_DEV_MODE_TAP, 0, true)
    assert.equal(r.action.kind, 'already')
    assert.equal(r.state.count, 0)
  })
})
