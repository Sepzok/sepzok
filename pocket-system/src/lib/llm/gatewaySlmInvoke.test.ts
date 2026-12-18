import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { HOST_SETTINGS_PRINCIPAL } from '../gateway/principal.ts'
import { ZAOGET_SLM_CONNECTION } from './gatewaySlmInvoke.ts'

describe('gatewaySlmInvoke', () => {
  it('uses host:settings principal and sepzok-reply connection', () => {
    assert.equal(HOST_SETTINGS_PRINCIPAL, 'host:settings')
    assert.equal(ZAOGET_SLM_CONNECTION, 'sepzok-reply')
  })
})
