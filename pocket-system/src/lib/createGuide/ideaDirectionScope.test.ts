import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  collectL4Under,
  directionPathLabel,
  emptyIdeaDirectionScope,
  ideaMixPathLines,
  ideaScopeHasDescendant,
  resolveIdeaDirectionMenu,
  toggleIdeaDirectionScopeId,
} from './ideaDirectionScope.ts'
import {
  directionKids,
  l4Leaves,
  listIdeaL0Sections,
} from './ideaDirectionBoard.ts'
import { getDirectionNode } from './directionTaxonomy/index.ts'

describe('ideaDirectionScope', () => {
  it('empty scope yields a system L4 menu', () => {
    const a = resolveIdeaDirectionMenu({
      scopeIds: [],
      locale: 'zh-CN',
      salt: 11,
    })
    assert.equal(a.systemMenu, true)
    assert.equal(a.anchors.length, 0)
    assert.ok(a.menu.length >= 8)
    const b = resolveIdeaDirectionMenu({
      scopeIds: [],
      locale: 'zh-CN',
      salt: 99,
    })
    assert.notEqual(a.menu.join(','), b.menu.join(','))
  })

  it('L0/L1 scope widens to descendant L4; L4 picks stay as anchors', () => {
    const sections = listIdeaL0Sections()
    const appRoot = sections[0]!.root
    const l1 = sections[0]!.l1.find((n) => n.labelZh === '安全')
    assert.ok(l1)
    const under = collectL4Under(l1.id)
    assert.ok(under.length >= 2)
    const leaf = under[0]!
    const mixed = resolveIdeaDirectionMenu({
      scopeIds: [appRoot.id, l1.id, leaf.id],
      locale: 'zh-CN',
      salt: 3,
    })
    assert.equal(mixed.systemMenu, false)
    assert.ok(mixed.anchors.includes(leaf.labelZh))
    assert.ok(mixed.menu.includes(leaf.labelZh))
    assert.ok(mixed.menu.length >= mixed.anchors.length)
  })

  it('only L4 picks pad menu from siblings and keep anchors', () => {
    const l1 = listIdeaL0Sections()[0]!.l1.find((n) => n.labelZh === '安全')
    assert.ok(l1)
    const l2 = directionKids(l1.id)[0]
    assert.ok(l2)
    const l3 = directionKids(l2.id).find((n) => l4Leaves(n.id).length > 1)
    assert.ok(l3)
    const leaves = l4Leaves(l3.id)
    const one = leaves[0]!
    const resolved = resolveIdeaDirectionMenu({
      scopeIds: [one.id],
      locale: 'zh-CN',
      salt: 5,
    })
    assert.deepEqual(resolved.anchors, [one.labelZh])
    assert.ok(resolved.menu.includes(one.labelZh))
    assert.ok(resolved.menu.length >= 2)
    assert.ok(resolved.menu.every((label) => label.trim()))
  })

  it('marks an ancestor when a descendant is selected', () => {
    const sections = listIdeaL0Sections()
    const appRoot = sections[0]!.root
    const l1 = sections[0]!.l1.find((n) => n.labelZh === '安全')
    assert.ok(l1)
    const leaf = collectL4Under(l1.id)[0]
    assert.ok(leaf)
    const scope = { ids: [leaf.id] }
    assert.equal(ideaScopeHasDescendant(scope, l1.id), true)
    assert.equal(ideaScopeHasDescendant(scope, appRoot.id), true)
    assert.equal(ideaScopeHasDescendant(scope, leaf.id), false)
    const other = sections[0]!.l1.find((n) => n.id !== l1.id)
    assert.ok(other)
    assert.equal(ideaScopeHasDescendant(scope, other.id), false)
    assert.equal(ideaScopeHasDescendant({ ids: [l1.id] }, l1.id), false)
    const gameRoot = sections[1]!.root
    assert.equal(ideaScopeHasDescendant(scope, gameRoot.id), false)
  })

  it('toggle adds and removes scope ids', () => {
    let scope = emptyIdeaDirectionScope()
    scope = toggleIdeaDirectionScopeId(scope, 'a')
    scope = toggleIdeaDirectionScopeId(scope, 'b')
    assert.deepEqual(scope.ids, ['a', 'b'])
    scope = toggleIdeaDirectionScopeId(scope, 'a')
    assert.deepEqual(scope.ids, ['b'])
    assert.ok(getDirectionNode(listIdeaL0Sections()[0]!.root.id))
  })

  it('path label skips L0 and joins L1–L4 with /', () => {
    const l1 = listIdeaL0Sections()[1]!.l1.find((n) => n.labelZh === '模拟生活')
    assert.ok(l1)
    const l2 = directionKids(l1.id).find((n) => n.labelZh === '家园')
    assert.ok(l2)
    const l3 = directionKids(l2.id).find((n) => n.labelZh === '园艺')
    assert.ok(l3)
    const leaf = l4Leaves(l3.id).find((n) => n.labelZh === '修剪')
    assert.ok(leaf)
    assert.equal(
      directionPathLabel(leaf, 'zh-CN'),
      '模拟生活/家园/园艺/修剪',
    )
    const lines = ideaMixPathLines({
      mix: '修剪+逛街',
      locale: 'zh-CN',
      preferAncestorIds: [l1.id],
    })
    assert.ok(lines.some((row) => row.includes('修剪')))
    assert.ok(lines.every((row) => !row.startsWith('游戏/') && !row.startsWith('应用/')))
  })
})
