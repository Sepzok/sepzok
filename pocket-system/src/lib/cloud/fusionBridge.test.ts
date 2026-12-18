import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { fusionAuthAvailable, loginWithFusion } from './fusionLogin.ts'
import { startAndroidFusion } from './fusionBridge.ts'

describe('fusion gateway', () => {
  it('stays on the phone form when the account plugin is absent', async () => {
    assert.equal(fusionAuthAvailable(), false)
    assert.deepEqual(
      startAndroidFusion({ schemeCode: 'scheme', authToken: 'auth', apiBase: 'https://example.test' }),
      { ok: false, code: 'unavailable' },
    )
    assert.deepEqual(await loginWithFusion(), { status: 'fallback' })
    assert.deepEqual(
      await loginWithFusion({ phoneAppMethod: 'fusion' }),
      { status: 'fallback' },
    )
  })
})
