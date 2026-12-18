import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { GatewayError } from '../gateway/client.ts'
import { applyJsonMap } from './adapters/jsonMap.ts'
import { INVOKE_STYLE_CONTRACT, isKnownInvokeStyle } from './adapters/registry.ts'
import { toGatewayFailure, formatGatewayFailureForAgent, isStructuredGatewayFailureText } from './errors.ts'
import {
  getFiber,
  listFibers,
  resetFibersForTests,
  setFiber,
} from './fiber.ts'
import { disposeConnectionFiber, noteSyncSkip } from './kernel.ts'
import {
  communityTemplates,
  getCapabilityPackage,
  listCapabilityPackages,
  officialHostPackages,
} from './packages/catalog.ts'
import { resolveTemplateInstallFields } from './packages/install.ts'
import { installChannelSlot } from './query.ts'
import { INVOKE_STYLE_IDS } from './types.ts'

describe('capability fiber', () => {
  it('stores and lists fibers', () => {
    resetFibersForTests()
    setFiber('gateway', { state: 'active', code: 'ok' })
    setFiber('sepzok-llm', { state: 'pending', code: 'sync_skipped', reason: 'not_paired' })
    assert.equal(getFiber('gateway')?.state, 'active')
    assert.equal(listFibers().length, 2)
  })
})

describe('gateway failure', () => {
  it('classifies GatewayError and formats for Agent', () => {
    const err = new GatewayError('尚未配对本机互联', 0, false)
    const failure = toGatewayFailure(err, { connectionId: 'sepzok-llm' })
    assert.equal(failure.code, 'not_paired')
    assert.equal(failure.connectionId, 'sepzok-llm')
    const text = formatGatewayFailureForAgent(failure)
    assert.equal(isStructuredGatewayFailureText(text), true)
    assert.equal(isStructuredGatewayFailureText('普通错误'), false)
  })

  it('does not treat Node system errors as GatewayFailure', () => {
    const err = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:9'), {
      code: 'ECONNREFUSED',
    })
    const failure = toGatewayFailure(err, { connectionId: 'http-json' })
    assert.equal(failure.code, 'connect_failed')
    assert.equal(failure.retryable, true)
    assert.equal(failure.connectionId, 'http-json')
  })

  it('keeps an already structured GatewayFailure', () => {
    const failure = toGatewayFailure({
      code: 'confirm_required',
      message: 'need confirm',
      retryable: false,
      confirmRequired: true,
    })
    assert.equal(failure.code, 'confirm_required')
    assert.equal(failure.retryable, false)
    assert.equal(failure.confirmRequired, true)
  })
})

describe('sync skip fiber', () => {
  it('marks pending without throwing', () => {
    resetFibersForTests()
    noteSyncSkip('sepzok-web', 'not_paired', 'not paired')
    const fiber = getFiber('sepzok-web')
    assert.equal(fiber?.state, 'pending')
    assert.equal(fiber?.code, 'sync_skipped')
  })

  it('disposes a connection fiber', () => {
    resetFibersForTests()
    setFiber('http-json', { state: 'active', code: 'ok' })
    disposeConnectionFiber('http-json')
    assert.equal(getFiber('http-json')?.state, 'disposed')
  })
})

describe('template install fields', () => {
  it('requires http(s) baseUrl and does not use the catalog draft', () => {
    setLocaleForTests('zh-CN')
    const pack = getCapabilityPackage('template-http-json')
    assert.ok(pack)
    assert.throws(
      () => resolveTemplateInstallFields(pack, { packageId: pack.id }),
      /http\(s\)/,
    )
    assert.throws(
      () =>
        resolveTemplateInstallFields(pack, {
          packageId: pack.id,
          baseUrl: 'javascript:alert(1)',
        }),
      /http\(s\)/,
    )
    const ok = resolveTemplateInstallFields(pack, {
      packageId: pack.id,
      baseUrl: 'https://api.example.com/',
    })
    assert.equal(ok.baseUrl, 'https://api.example.com')
  })

})

describe('json_map', () => {
  it('renames fields and rejects baseUrl override', () => {
    const mapped = applyJsonMap(
      { body: { q: 'hello', extra: 1 } },
      { fields: { q: 'query' } },
    )
    assert.deepEqual(mapped.body, { query: 'hello', extra: 1 })
    assert.throws(() => applyJsonMap({ baseUrl: 'https://evil.example' }, { fields: {} }))
  })
})

describe('invoke style contract', () => {
  it('lists the same ids as the kernel', () => {
    assert.deepEqual(
      INVOKE_STYLE_CONTRACT.map((s) => s.id),
      [...INVOKE_STYLE_IDS],
    )
    assert.equal(isKnownInvokeStyle('json_map'), true)
    assert.equal(isKnownInvokeStyle('eval_js'), false)
  })
})

describe('capability packages', () => {
  it('exposes sepzok-web only when web search is enabled', (t) => {
    t.after(() => installChannelSlot(null))
    for (const state of ['off', 'on', 'stub'] as const) {
      installChannelSlot({ capabilities: { 'web.search': state } })
      for (const packages of [officialHostPackages(), listCapabilityPackages()]) {
        assert.equal(packages.some((p) => p.id === 'sepzok-web'), state === 'on', state)
      }
    }
  })

  it('has official host packages and community templates without secrets', () => {
    const official = officialHostPackages()
    assert.ok(official.some((p) => p.id === 'sepzok-llm'))
    assert.ok(official.some((p) => p.id === 'sepzok-reply'))
    assert.ok(official.some((p) => p.id === 'sepzok-speech'))
    const slm = official.find((p) => p.id === 'sepzok-reply')
    assert.equal(slm?.hostSyncId, 'sepzok-reply')
    assert.equal(slm?.provider, 'ondevice_llm')
    assert.equal(slm?.needsCredential, false)
    assert.ok(slm?.draft.routes.some((r) => r.name === 'chat_completions'))
    const mcp = getCapabilityPackage('template-mcp')
    assert.ok(mcp?.mcpInstallExample?.includes('https://'))
    assert.equal(getCapabilityPackage('p3d-mcp'), undefined)
    assert.ok(!JSON.stringify(communityTemplates()).includes('sk-'))
  })
})
