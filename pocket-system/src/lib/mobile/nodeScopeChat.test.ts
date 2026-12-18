import assert from 'node:assert/strict'
import { describe, it, afterEach } from 'node:test'
import { setHostCapabilityMeshTestHooks } from '../meshBridge.ts'
import { setMinePeerOriginTestOverride } from '../mineBridge.ts'
import { applyHostPlugin } from '../capability/context.ts'
import { HOST_PLUGIN_UNITS } from '../capability/hostPlugins.assembled.ts'
import { registerCatalogHostPlugin } from '../capability/hostUnitRegistration.ts'
import {
  askNodeScopeChat,
  ensureNodeScopeChat,
  isLocalVoiceChatAuthority,
  loadNodeScopeHistory,
  NODE_WORKSPACE_SLOT,
} from './nodeScopeChat.ts'
import '../mineBridge.install.test.ts'

const meshUnit = HOST_PLUGIN_UNITS.find((item) => item.plugin.id === 'node-mesh')
if (!meshUnit?.registration.install) throw new Error('mesh host unit missing')
registerCatalogHostPlugin(meshUnit.plugin, meshUnit.registration)
applyHostPlugin(meshUnit.plugin.id)

const PEER = 'http://10.0.0.2:8791'

describe('nodeScopeChat', () => {
  afterEach(() => {
    setHostCapabilityMeshTestHooks(null)
    setMinePeerOriginTestOverride(null)
  })

  it('ensure returns node sessionId keyed by bindKey (not local voice key)', async () => {
    setMinePeerOriginTestOverride([PEER])
    setHostCapabilityMeshTestHooks({
      hostRpc: ({ slot, method, body }) => {
        assert.equal(slot, NODE_WORKSPACE_SLOT)
        assert.equal(method, 'ensure')
        assert.equal(body.bindKey, 'sv:menu:act.docs')
        assert.equal(body.spaceId, 'space-1')
        return {
          ok: true,
          status: 200,
          body: {
            ok: true,
            sessionId: 'node-sess-abc',
            cwd: '/node/workdir',
            bindKey: 'sv:menu:act.docs',
            spaceId: 'space-1',
          },
        }
      },
    })
    const r = await ensureNodeScopeChat({
      peerOrigin: PEER,
      spaceId: 'space-1',
      bindKey: 'sv:menu:act.docs',
    })
    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.sessionId, 'node-sess-abc')
    assert.equal(r.cwd, '/node/workdir')
    assert.equal(isLocalVoiceChatAuthority(r.sessionId), false)
  })

  it('negative: local voice chat key is not node authority', async () => {
    assert.equal(isLocalVoiceChatAuthority('sepzok.voice.chat'), true)
    assert.equal(isLocalVoiceChatAuthority('local:sv:menu:x'), true)
    assert.equal(isLocalVoiceChatAuthority('node-sess-abc'), false)
  })

  it('ask requires ensure-shaped body with bindKey', async () => {
    setMinePeerOriginTestOverride([PEER])
    setHostCapabilityMeshTestHooks({
      hostRpc: ({ method, body }) => {
        assert.equal(method, 'ask')
        assert.equal(body.bindKey, 'sv:group:s1:m1')
        return {
          ok: true,
          status: 200,
          body: { ok: true, turnId: 't1', sessionId: 'node-sess-1' },
        }
      },
    })
    const r = await askNodeScopeChat(
      {
        peerOrigin: PEER,
        spaceId: 's1',
        bindKey: 'sv:group:s1:m1',
      },
      'list files',
    )
    assert.equal(r.ok, true)
    if (!r.ok) return
    assert.equal(r.turnId, 't1')
  })

  it('history reads one page and does not store a transcript locally', async () => {
    setMinePeerOriginTestOverride([PEER])
    setHostCapabilityMeshTestHooks({
      hostRpc: ({ method, body }) => {
        assert.equal(method, 'history')
        assert.equal(body.bindKey, 'sv:menu:act.docs')
        assert.equal(body.spaceId, 'space-1')
        assert.equal(body.before, 50)
        return {
          ok: true,
          status: 200,
          body: {
            ok: true,
            sessionId: 'node-sess-abc',
            nextBefore: null,
            messages: [
              {
                id: 'm1',
                role: 'user',
                content: '早先',
                createdAt: 10,
                segmentStart: false,
              },
              {
                id: 'm2',
                role: 'assistant',
                content: '回答',
                createdAt: 20,
                segmentStart: true,
              },
            ],
          },
        }
      },
    })
    const page = await loadNodeScopeHistory(
      {
        peerOrigin: PEER,
        spaceId: 'space-1',
        bindKey: 'sv:menu:act.docs',
      },
      50,
    )
    assert.equal(page.ok, true)
    if (!page.ok) return
    assert.equal(page.messages.length, 2)
    assert.equal(page.messages[1].segmentStart, true)
    assert.equal(page.sessionId, 'node-sess-abc')
  })

  it('ensure fails closed without bindKey', async () => {
    setMinePeerOriginTestOverride([PEER])
    const r = await ensureNodeScopeChat({
      peerOrigin: PEER,
      spaceId: 's1',
      bindKey: '',
    })
    assert.equal(r.ok, false)
  })
})
