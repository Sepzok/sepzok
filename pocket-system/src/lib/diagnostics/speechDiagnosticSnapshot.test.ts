import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readSpeechDiagnosticSnapshot } from './speechDiagnosticSnapshot.ts'

describe('speechDiagnosticSnapshot', () => {
  it('returns prefs routes without throwing in node', () => {
    const snap = readSpeechDiagnosticSnapshot()
    assert.equal(typeof snap.asrRoute, 'string')
    assert.equal(typeof snap.ttsRoute, 'string')
    assert.equal(Array.isArray(snap.installedPackIds), true)
    assert.equal(snap.loadedAsrPackId, '')
    assert.equal(snap.loadedTtsPackId, '')
    assert.equal(snap.engine, null)
  })
})
