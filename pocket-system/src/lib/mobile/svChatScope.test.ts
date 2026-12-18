import assert from 'node:assert/strict'
import { describe, it, afterEach } from 'node:test'
import {
  ensureSvChatScopeFromPeerSurface,
  publishSvChatScope,
  publishSvChatScopeForPeerLeaf,
  readSvChatScope,
} from './svChatScope.ts'

describe('svChatScope peer leaf', () => {
  afterEach(() => {
    publishSvChatScope(null)
  })

  it('publishSvChatScopeForPeerLeaf sets node bindKey and peerOrigin', () => {
    assert.equal(
      publishSvChatScopeForPeerLeaf({
        peerOrigin: 'http://10.0.0.2:8791',
        spaceId: 'space-1',
        spacePath: '/node/cwd',
        actionId: 'act.docs',
        title: '文档',
        workspaceSlot: 'sepzok.workspace',
      }),
      true,
    )
    const s = readSvChatScope()
    assert.ok(s)
    assert.equal(s?.scopeKey, 'sv:menu:act.docs')
    assert.equal(s?.peerOrigin, 'http://10.0.0.2:8791')
    assert.equal(s?.spaceId, 'space-1')
    assert.equal(s?.workspaceSlot, 'sepzok.workspace')
  })

  it('fails closed without spacePath (no chats-list fallback)', () => {
    assert.equal(
      publishSvChatScopeForPeerLeaf({
        peerOrigin: 'http://10.0.0.2:8791',
        spacePath: '',
        actionId: 'act.docs',
      }),
      false,
    )
    assert.equal(readSvChatScope(), null)
  })

  it('ensureSvChatScopeFromPeerSurface rebuilds from run surface', () => {
    assert.equal(
      ensureSvChatScopeFromPeerSurface({
        peerOrigin: 'http://10.0.0.3:8791',
        actionId: 'note.action',
        title: '笔记',
        url: 'http://peer/v1/space-ui/note',
        kind: 'webpage',
        spaceId: 'sp',
        spacePath: '/peer/notes',
      }),
      true,
    )
    assert.equal(readSvChatScope()?.scopeKey, 'sv:menu:note.action')
    assert.equal(readSvChatScope()?.peerOrigin, 'http://10.0.0.3:8791')
  })
})
