import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { studioSendKind } from './sendKind.ts'

describe('studioSendKind', () => {
  it('keeps capture/annotate on the agent path', () => {
    assert.equal(
      studioSendKind({
        asModify: true,
        awaitingAsk: true,
      }),
      'agent',
    )
  })

  it('routes composer asks; typed continue stays on the agent path', () => {
    assert.equal(studioSendKind({ awaitingAsk: true }), 'ask')
    assert.equal(studioSendKind({}), 'agent')
  })
})
