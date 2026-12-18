import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  isMinePeerOrigin,
  setMinePeerOriginTestOverride,
} from './peerSync.ts'

afterEach(() => setMinePeerOriginTestOverride(null))

describe('mine peer origin override', () => {
  it('marks only the listed origins as mine peers', () => {
    setMinePeerOriginTestOverride(['https://peer-a.example'])
    assert.equal(isMinePeerOrigin('https://peer-a.example'), true)
    assert.equal(isMinePeerOrigin('https://peer-b.example'), false)
  })

  it('clears with null or an empty list', () => {
    setMinePeerOriginTestOverride(['https://peer-a.example'])
    setMinePeerOriginTestOverride(null)
    assert.equal(isMinePeerOrigin('https://peer-a.example'), false)
    setMinePeerOriginTestOverride(['https://peer-a.example'])
    setMinePeerOriginTestOverride([])
    assert.equal(isMinePeerOrigin('https://peer-a.example'), false)
  })

  it('rejects an empty origin', () => {
    setMinePeerOriginTestOverride(['https://peer-a.example'])
    assert.equal(isMinePeerOrigin(''), false)
  })
})
