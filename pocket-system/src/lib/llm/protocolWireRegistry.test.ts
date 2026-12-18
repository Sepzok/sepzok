import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { normalizeProvider } from './aiProviders.ts'
import { PROTOCOL_WIRES } from './protocolWires.generated.ts'
import {
  __setProtocolWiresForTests,
  canonicalProviderKind,
  isByokHttpProviderKind,
  listProtocolWires,
  protocolWireById,
  type ProtocolWire,
} from './protocolWireRegistry.ts'

function fakeWire(id: string, legacyKinds: string[] = []): ProtocolWire {
  return {
    id,
    legacyKinds,
    gatewayProvider: id,
    gatewayPath: `/${id}`,
    gatewayHeaders: {},
    url: (base) => base,
    headers: () => ({}),
    post: async () => ({ status: 200, text: '' }),
  }
}

describe('protocol wire registry', () => {
  afterEach(() => {
    __setProtocolWiresForTests(PROTOCOL_WIRES)
  })

  it('loads the plugin wires from the generated index', () => {
    const ids = listProtocolWires().map((w) => w.id).sort()
    assert.deepEqual(ids, ['chat_completions', 'messages'])
    assert.equal(protocolWireById('messages').gatewayProvider, 'anthropic')
    assert.equal(protocolWireById('chat_completions').gatewayProvider, 'openai_compat')
  })

  it('throws on a duplicate wire id', () => {
    assert.throws(
      () => __setProtocolWiresForTests([fakeWire('messages'), fakeWire('messages')]),
      /duplicate protocol wire id/,
    )
  })

  it('throws when a legacy kind repeats or collides with an id', () => {
    assert.throws(
      () => __setProtocolWiresForTests([fakeWire('a', ['x']), fakeWire('b', ['x'])]),
      /duplicate protocol wire legacy kind/,
    )
    assert.throws(
      () => __setProtocolWiresForTests([fakeWire('a'), fakeWire('b', ['a'])]),
      /collides with id/,
    )
  })

  it('maps legacy kinds to neutral ids and passes unknown values through', () => {
    assert.equal(canonicalProviderKind('openai_compat'), 'chat_completions')
    assert.equal(canonicalProviderKind('anthropic'), 'messages')
    assert.equal(canonicalProviderKind('chat_completions'), 'chat_completions')
    assert.equal(canonicalProviderKind('something_else'), 'something_else')
  })

  it('recognises only registered wire ids as BYOK HTTP kinds', () => {
    assert.equal(isByokHttpProviderKind('chat_completions'), true)
    assert.equal(isByokHttpProviderKind('messages'), true)
    assert.equal(isByokHttpProviderKind('openai_compat'), false)
    assert.equal(isByokHttpProviderKind('pocket_official'), false)
    assert.equal(isByokHttpProviderKind(undefined), false)
  })

  it('throws for an unregistered wire id', () => {
    assert.throws(() => protocolWireById('nope'), /not registered/)
  })

  it('normalizeProvider migrates persisted legacy kinds and round-trips', () => {
    const legacy = normalizeProvider({
      id: 'byok_anthropic',
      kind: 'anthropic',
      name: 'Anthropic',
      apiKey: 'k',
      models: [{ id: 'claude-sonnet-5-5', billingEnabled: true, billingMethod: 'cny_token' }],
    })
    assert.equal(legacy!.kind, 'messages')
    const again = normalizeProvider(JSON.parse(JSON.stringify(legacy)))
    assert.equal(again!.kind, 'messages')

    const openai = normalizeProvider({ id: 'p', kind: 'openai_compat', name: 'x', apiKey: 'k' })
    assert.equal(openai!.kind, 'chat_completions')
    assert.equal(normalizeProvider(JSON.parse(JSON.stringify(openai)))!.kind, 'chat_completions')
  })
})
