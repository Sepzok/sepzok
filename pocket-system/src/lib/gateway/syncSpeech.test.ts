import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { POCKET_SPEECH_ROUTES, resolveSpeechSyncPrereq } from './syncSpeech.ts'

describe('syncSpeech routes', () => {
  it('exposes speech_synthesis and speech_recognize under /v1', () => {
    assert.deepEqual(
      POCKET_SPEECH_ROUTES.map((r) => r.name),
      ['speech_synthesis', 'speech_recognize'],
    )
    assert.equal(POCKET_SPEECH_ROUTES[0].path, '/speech/tts')
    assert.equal(POCKET_SPEECH_ROUTES[1].path, '/speech/asr')
    assert.ok(POCKET_SPEECH_ROUTES.every((r) => r.readOnly && !r.confirmRequired))
    assert.ok(POCKET_SPEECH_ROUTES.every((r) => r.invokeStyle === 'json_body'))
  })
})

describe('resolveSpeechSyncPrereq', () => {
  const ready = {
    paired: true,
    cloudEnabled: true,
    apiBase: 'https://api.example.com',
    session: 'tok',
  }

  it('ready when paired + cloud + session + apiBase', () => {
    assert.deepEqual(resolveSpeechSyncPrereq(ready), { ready: true })
  })

  it('skips not_paired', () => {
    assert.deepEqual(resolveSpeechSyncPrereq({ ...ready, paired: false }), {
      ready: false,
      reason: 'not_paired',
    })
  })
})
