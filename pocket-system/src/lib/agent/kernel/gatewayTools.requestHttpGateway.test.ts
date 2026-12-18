import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setHttpGatewaySetupPusher } from '../../gateway/httpGatewaySetupHost.ts'
import { setLocaleForTests } from '../../i18n/runtime.ts'
import { executeGatewayTool } from './gatewayTools.ts'

describe('executeGatewayTool request_http_gateway', () => {
  it('opens setup modal and returns saved connection id', async () => {
    setLocaleForTests('zh-CN')
    setHttpGatewaySetupPusher((state) => {
      assert.equal(state.source, 'agent')
      assert.equal(state.draft.id, 'vendor-cal')
      assert.equal(state.draft.baseUrl, 'https://api.example.com')
      // Model-supplied token must not reach the draft.
      assert.equal(state.draft.auth, undefined)
      state.resolve({ saved: true, connectionId: 'vendor-cal' })
    })
    try {
      const out = await executeGatewayTool({
        id: '1',
        name: 'request_http_gateway',
        arguments: JSON.stringify({
          hint: '需要日历接口',
          suggestedId: 'vendor-cal',
          suggestedBaseUrl: 'https://api.example.com',
          token: 'secret-should-ignore',
          auth: { type: 'bearer', token: 'nope' },
        }),
      })
      assert.equal(out.isError, undefined)
      assert.match(out.content, /vendor-cal/)
    } finally {
      setHttpGatewaySetupPusher(null)
    }
  })

  it('reports cancel as error content', async () => {
    setLocaleForTests('zh-CN')
    setHttpGatewaySetupPusher((state) => {
      state.resolve({ saved: false, reason: 'cancel' })
    })
    try {
      const out = await executeGatewayTool({
        id: '2',
        name: 'request_http_gateway',
        arguments: '{}',
      })
      assert.equal(out.isError, true)
      assert.match(out.content, /取消/)
    } finally {
      setHttpGatewaySetupPusher(null)
    }
  })
})
