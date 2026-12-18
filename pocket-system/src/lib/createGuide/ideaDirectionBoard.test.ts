import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  defaultL1Focus,
  directionKids,
  directionLabel,
  displayIdeaBranch,
  emptyFocusMap,
  emptyLeafSelection,
  focusAfterL2,
  l1HasLeaves,
  l4Leaves,
  leafParentLabel,
  listIdeaL0Sections,
  pinsFromLeafSelection,
  setIdeaLeafPrimary,
  toggleIdeaLeaf,
} from './ideaDirectionBoard.ts'

describe('ideaDirectionBoard', () => {
  it('groups L0 as 应用|游戏 and lists every L1 under them', () => {
    const sections = listIdeaL0Sections()
    assert.equal(sections.length, 2)
    assert.deepEqual(
      sections.map((row) => row.root.labelZh),
      ['应用', '游戏'],
    )
    assert.ok(sections[0]!.l1.length >= 10)
    assert.ok(sections[1]!.l1.length >= 10)
    assert.ok(sections.every((row) => row.root.depth === 0))
    assert.ok(sections.every((sec) => sec.l1.every((n) => n.depth === 1)))
  })

  it('L3 click targets L4 leaves; L3 labels are not the leaf text', () => {
    const sections = listIdeaL0Sections()
    const l1 = sections[0]!.l1.find((n) => n.labelZh === '生活')
    assert.ok(l1)
    const l2 = directionKids(l1.id)[0]
    assert.ok(l2)
    const l3 = directionKids(l2.id).find((n) => l4Leaves(n.id).length > 0)
    assert.ok(l3)
    const leaves = l4Leaves(l3.id)
    assert.ok(leaves.length > 0)
    assert.ok(leaves.every((n) => n.depth === 4))
    assert.ok(leaves.every((n) => n.labelZh !== l3.labelZh))
  })

  it('catalog demotes short 安全 branch so leaves sit at L4', () => {
    const l1 = listIdeaL0Sections()[0]!.l1.find((n) => n.labelZh === '安全')
    assert.ok(l1)
    const view = displayIdeaBranch(l1, defaultL1Focus(l1))
    assert.ok(view.l2s.some((n) => n.labelZh === '防护'))
    assert.ok(view.l3s.some((n) => n.labelZh === '细目'))
    assert.ok(view.l3Id)
    const leaves = l4Leaves(view.l3Id)
    const labels = leaves.map((n) => n.labelZh)
    assert.ok(labels.includes('口令'))
    assert.ok(labels.includes('防诈'))
    assert.ok(leaves.every((n) => n.depth === 4))
  })

  it('catalog promotes deep branches so former L5 sit at L4', () => {
    const l1 = listIdeaL0Sections()[1]!.l1.find((n) => n.labelZh === '动作')
    assert.ok(l1)
    const l2 = directionKids(l1.id).find((n) => n.labelZh === '潜行')
    assert.ok(l2)
    const shiye = directionKids(l2.id).find((n) => n.labelZh === '视野')
    assert.ok(shiye)
    assert.equal(shiye.depth, 3)
    const leaves = l4Leaves(shiye.id)
    const labels = leaves.map((n) => n.labelZh)
    assert.deepEqual(labels.sort(), ['巡逻', '影子', '警报'].sort())
    assert.ok(leaves.every((n) => n.depth === 4))
    const cover = directionKids(l2.id).find((n) => n.labelZh === '掩护')
    assert.ok(cover)
    const coverLeaves = l4Leaves(cover.id)
    assert.ok(coverLeaves.some((n) => n.labelZh === '贴墙'))
    assert.ok(coverLeaves.every((n) => n.depth === 4))
  })

  it('leaf multi-select sets primary on first pick; later picks are helpers', () => {
    const leaves = l4Leaves(
      directionKids(directionKids(listIdeaL0Sections()[0]!.l1[0]!.id)[0]!.id).find(
        (n) => l4Leaves(n.id).length > 1,
      )!.id,
    )
    assert.ok(leaves.length > 1)
    let sel = emptyLeafSelection()
    sel = toggleIdeaLeaf(sel, leaves[0]!.id)
    sel = toggleIdeaLeaf(sel, leaves[1]!.id)
    assert.equal(sel.primaryId, leaves[0]!.id)
    assert.deepEqual(sel.ids, [leaves[0]!.id, leaves[1]!.id])
    sel = setIdeaLeafPrimary(sel, leaves[1]!.id)
    assert.equal(sel.primaryId, leaves[1]!.id)
    const pins = pinsFromLeafSelection(sel, leaves, 'zh-CN')
    assert.equal(pins.primary, directionLabel(leaves[1]!, 'zh-CN'))
    assert.deepEqual(pins.helpers, [directionLabel(leaves[0]!, 'zh-CN')])
    assert.deepEqual(pins.trees, [leaves[1]!.tree, leaves[0]!.tree])
    sel = toggleIdeaLeaf(sel, leaves[1]!.id)
    assert.equal(sel.primaryId, leaves[0]!.id)
  })

  it('browse focus starts empty; no L2/L3 until the user taps', () => {
    const sections = listIdeaL0Sections()
    assert.deepEqual(emptyFocusMap(), {})
    const first = sections[0]?.l1[0]
    assert.ok(first)
    const view = displayIdeaBranch(first)
    assert.equal(view.l2Id, null)
    assert.equal(view.l3Id, null)
    assert.equal(view.leaves.length, 0)
    assert.ok(view.l2s.length > 0)
    assert.equal(view.l3s.length, 0)
    const afterL2 = focusAfterL2(first.id, view.l2s[0]!.id)
    assert.equal(afterL2.l2Id, view.l2s[0]!.id)
    assert.equal(afterL2.l3Id, null)
    const withL2 = displayIdeaBranch(first, afterL2)
    assert.equal(withL2.l2Id, view.l2s[0]!.id)
    assert.equal(withL2.l3Id, null)
    assert.ok(withL2.l3s.length > 0)
    assert.equal(withL2.leaves.length, 0)
  })

  it('first catalog branch leaves are the fixed 目标 set when focused', () => {
    const sections = listIdeaL0Sections()
    const first = sections[0]?.l1[0]
    assert.ok(first)
    const view = displayIdeaBranch(first, defaultL1Focus(first))
    const labels = view.leaves.map((n) => n.labelZh)
    assert.ok(labels.includes('年度'))
    assert.ok(labels.includes('季度'))
  })

  it('l1HasLeaves is true for catalog L1 with playable L4', () => {
    const sections = listIdeaL0Sections()
    assert.ok(sections[0]!.l1.some((l1) => l1HasLeaves(l1)))
  })

  it('leafParentLabel returns the L3 name for an L4 leaf', () => {
    const l1 = listIdeaL0Sections()[0]!.l1.find((n) => n.labelZh === '安全')
    assert.ok(l1)
    const view = displayIdeaBranch(l1, defaultL1Focus(l1))
    assert.ok(view.l3Id)
    const leaf = l4Leaves(view.l3Id)[0]
    assert.ok(leaf)
    const l3Name = directionLabel(
      directionKids(view.l2Id!).find((n) => n.id === view.l3Id)!,
      'zh-CN',
    )
    assert.equal(leafParentLabel(leaf, 'zh-CN'), l3Name)
    assert.notEqual(leafParentLabel(leaf, 'zh-CN'), directionLabel(leaf, 'zh-CN'))
  })
})
