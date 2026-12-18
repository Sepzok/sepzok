import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  actionGroupIsPriority,
  actionGroupLabel,
  partitionActionItemsByGroup,
} from './actionMenuGroups.ts'

type ActionMenuItem = {
  id: string
  group?: string
  priority?: boolean
  groupLabel?: string
}

describe('partitionActionItemsByGroup', () => {
  it('keeps a flat list as one group when keys match', () => {
    const groups = partitionActionItemsByGroup<ActionMenuItem>([
      { id: 'open' },
      { id: 'edit' },
    ])
    assert.equal(groups.length, 1)
    assert.deepEqual(
      groups[0]?.map((item) => item.id),
      ['open', 'edit'],
    )
  })

  it('splits open and edit when they use different group keys', () => {
    const groups = partitionActionItemsByGroup<ActionMenuItem>([
      { id: 'open', group: 'use', priority: true },
      { id: 'edit', group: 'edit' },
    ])
    assert.deepEqual(
      groups.map((group) => group.map((item) => item.id)),
      [['open'], ['edit']],
    )
    assert.equal(actionGroupIsPriority(groups[0] ?? []), true)
    assert.equal(actionGroupIsPriority(groups[1] ?? []), false)
  })

  it('splits when the group key changes', () => {
    const groups = partitionActionItemsByGroup<ActionMenuItem>([
      { id: 'checkOfficialUpdate', group: 'update' },
      { id: 'followOfficialUpdate', group: 'update' },
      { id: 'open' },
      { id: 'edit' },
    ])
    assert.deepEqual(
      groups.map((group) => group.map((item) => item.id)),
      [['checkOfficialUpdate', 'followOfficialUpdate'], ['open', 'edit']],
    )
    assert.equal(actionGroupIsPriority(groups[0] ?? []), false)
    assert.equal(
      actionGroupIsPriority<ActionMenuItem>([
        { id: 'checkOfficialUpdate', group: 'update', priority: true },
      ]),
      true,
    )
  })

  it('shows a heading only when a groupLabel is set', () => {
    assert.equal(
      actionGroupLabel<ActionMenuItem>([{ id: 'open', group: 'use' }]),
      undefined,
    )
    assert.equal(
      actionGroupLabel<ActionMenuItem>([
        { id: 'open', group: 'use' },
        { id: 'edit', group: 'use', groupLabel: '使用' },
      ]),
      '使用',
    )
    assert.equal(
      actionGroupLabel<ActionMenuItem>([{ id: 'open', groupLabel: '   ' }]),
      undefined,
    )
  })
})
