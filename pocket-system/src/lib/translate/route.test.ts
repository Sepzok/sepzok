import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isTranslateOnlineReady, resolveTranslateRoute } from './route.ts'
import type { ApiSettings } from '../../types.ts'
import { TRANSLATE_MAX_CHARS } from './prompt.ts'

describe('translate route', () => {
  const both = { offlineReady: true, onlineReady: true }
  const onlineOnly = { offlineReady: false, onlineReady: true }
  const offlineOnly = { offlineReady: true, onlineReady: false }
  const none = { offlineReady: false, onlineReady: false }

  it('auto prefers offline when 0.8B is ready', () => {
    assert.deepEqual(resolveTranslateRoute('今天天气真好', 'auto', both), { kind: 'offline' })
    assert.deepEqual(resolveTranslateRoute('今天天气真好', 'auto', onlineOnly), { kind: 'online' })
    assert.deepEqual(resolveTranslateRoute('今天天气真好', 'auto', none), { kind: 'none' })
  })

  it('does not fall through a missing preferred engine', () => {
    assert.deepEqual(resolveTranslateRoute('今天天气真好', 'offline', onlineOnly), { kind: 'none' })
    assert.deepEqual(resolveTranslateRoute('今天天气真好', 'online', offlineOnly), { kind: 'none' })
  })

  it('does not treat BYOK as ready without a model', () => {
    assert.equal(
      isTranslateOnlineReady({
        baseUrl: 'https://api.example.com/v1',
        apiKey: 'k',
        model: '',
      } as ApiSettings),
      false,
    )
    assert.equal(
      isTranslateOnlineReady({
        baseUrl: 'https://api.example.com/v1',
        apiKey: 'k',
        model: 'test-model',
      } as ApiSettings),
      true,
    )
  })

  it('rejects empty or overlong text before picking an engine', () => {
    assert.deepEqual(resolveTranslateRoute('', 'auto', both), { kind: 'none' })
    assert.deepEqual(
      resolveTranslateRoute('字'.repeat(TRANSLATE_MAX_CHARS + 1), 'auto', both),
      { kind: 'none' },
    )
  })
})
