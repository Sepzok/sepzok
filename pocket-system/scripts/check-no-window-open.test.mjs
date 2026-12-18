import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  findLegalDocPathViolations,
  findWindowOpenViolations,
} from './check-no-window-open.mjs'

describe('check-no-window-open', () => {
  it('allows window.open only in openExternalUrl', () => {
    assert.deepEqual(findWindowOpenViolations(), [])
  })

  it('keeps bundled legal paths inside the in-app viewer and settings page', () => {
    assert.deepEqual(findLegalDocPathViolations(), [])
  })
})
