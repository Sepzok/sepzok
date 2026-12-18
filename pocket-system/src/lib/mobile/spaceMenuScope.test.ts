import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  spaceMenuFolderScope,
  spaceMenuLeafScope,
  spaceMenuParentScope,
} from './spaceMenuScope.ts'

describe('spaceMenuScope', () => {
  it('builds leaf and folder keys and fails without spacePath', () => {
    assert.deepEqual(
      spaceMenuLeafScope({
        actionId: 'act.1',
        spacePath: '/tmp/space',
        title: 'Leaf',
      }),
      {
        ok: true,
        scopeKey: 'sv:menu:act.1',
        spacePath: '/tmp/space',
        title: 'Leaf',
      },
    )
    assert.equal(
      spaceMenuLeafScope({ actionId: 'act.1', spacePath: '' }).ok,
      false,
    )
    assert.deepEqual(
      spaceMenuFolderScope({
        spaceId: 'sp1',
        menuId: 'm1',
        spacePath: '/tmp/space',
      }),
      {
        ok: true,
        scopeKey: 'sv:group:sp1:m1',
        spacePath: '/tmp/space',
      },
    )
  })

  it('parent blank is voice at root and folder when stacked', () => {
    assert.deepEqual(
      spaceMenuParentScope({
        menuStack: [],
        spaceId: 'sp1',
        spacePath: '/tmp/space',
      }),
      { kind: 'voice' },
    )
    assert.deepEqual(
      spaceMenuParentScope({
        menuStack: ['folder-a'],
        spaceId: 'sp1',
        spacePath: '/tmp/space',
      }),
      {
        ok: true,
        scopeKey: 'sv:group:sp1:folder-a',
        spacePath: '/tmp/space',
      },
    )
  })
})
