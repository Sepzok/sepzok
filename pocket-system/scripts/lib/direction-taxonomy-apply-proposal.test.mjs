import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyLeafParentProposal,
  normalizeProposal,
} from './direction-taxonomy-apply-proposal.mjs'

describe('normalizeProposal', () => {
  it('accepts string children from L3 expanders', () => {
    const p = normalizeProposal({
      path: ['游戏', '关卡编辑', '关卡分享', '关卡码'],
      action: 'expand',
      children: ['短码', '种子', '编号'],
      removed: [],
    })
    assert.deepEqual(
      p.children.map((c) => c.labelZh),
      ['短码', '种子', '编号'],
    )
  })
})

describe('applyLeafParentProposal', () => {
  it('fills empty object L3 nodes as leaf arrays', () => {
    const trees = { game: { 关卡编辑: { 关卡分享: { 关卡码: {} } } } }
    applyLeafParentProposal(trees, {
      path: ['游戏', '关卡编辑', '关卡分享', '关卡码'],
      children: [{ labelZh: '短码' }, { labelZh: '种子' }],
      removed: [],
    })
    assert.deepEqual(trees.game.关卡编辑.关卡分享.关卡码, ['短码', '种子'])
  })
})
