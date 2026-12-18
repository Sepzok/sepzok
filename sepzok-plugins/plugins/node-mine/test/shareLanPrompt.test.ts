import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { shouldPromptShareLanModal } from '../web/mineDevices/shareLanPrompt.ts'

describe('shouldPromptShareLanModal', () => {
  it('auto-prompts once per origin until cleared', () => {
    const prompted = new Set<string>()
    assert.equal(
      shouldPromptShareLanModal({
        origin: 'http://peer-a/',
        userInitiated: false,
        alreadyAutoPrompted: prompted,
      }),
      true,
    )
    prompted.add('http://peer-a/')
    assert.equal(
      shouldPromptShareLanModal({
        origin: 'http://peer-a/',
        userInitiated: false,
        alreadyAutoPrompted: prompted,
      }),
      false,
    )
    assert.equal(
      shouldPromptShareLanModal({
        origin: 'http://peer-b/',
        userInitiated: false,
        alreadyAutoPrompted: prompted,
      }),
      true,
    )
  })

  it('user-initiated always prompts even after auto', () => {
    const prompted = new Set(['http://peer-a/'])
    assert.equal(
      shouldPromptShareLanModal({
        origin: 'http://peer-a/',
        userInitiated: true,
        alreadyAutoPrompted: prompted,
      }),
      true,
    )
  })

  it('after success clear, auto can prompt again', () => {
    const prompted = new Set(['http://peer-a/'])
    prompted.delete('http://peer-a/')
    assert.equal(
      shouldPromptShareLanModal({
        origin: 'http://peer-a/',
        userInitiated: false,
        alreadyAutoPrompted: prompted,
      }),
      true,
    )
  })
})
