import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { CreatePlan, CreatePlanItem } from './createPlanTypes.ts'
import {
  createPlanFinishItemsBlock,
  createPlanFinishOpenItems,
  formatCreatePlanFinishOpenItemsMessage,
} from './createPlanReceipts.ts'

const ICON = { kind: 'catalog', id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' } as const

function plan(opts: {
  name?: string
  icon?: boolean
  items: Array<Partial<CreatePlanItem> & { id: string; label: string }>
}): CreatePlan {
  return {
    goal: '记花销',
    name: opts.name ?? '记花销',
    ...(opts.icon === false ? {} : { icon: ICON }),
    items: opts.items.map((row) => ({ status: 'todo' as const, ...row })),
    previewStatus: 'todo',
    edition: 1,
    revision: 1,
    updatedAt: 1,
  } as unknown as CreatePlan
}

const FULL = [
  { id: 'a', label: '按月翻页', status: 'done' as const },
  { id: 'b', label: '看合计', status: 'done' as const },
]

describe('createPlanFinishOpenItems ⇔ createPlanFinishItemsBlock', () => {
  it('only the name is open → not blocked and not listed', () => {
    const p = plan({ name: '', items: FULL })
    assert.equal(createPlanFinishItemsBlock(p), false)
    assert.deepEqual(createPlanFinishOpenItems(p), [])
    assert.equal(formatCreatePlanFinishOpenItemsMessage(p), null)
  })

  it('icon open → blocked, lists the icon and not the name', () => {
    const p = plan({ name: '', icon: false, items: FULL })
    assert.equal(createPlanFinishItemsBlock(p), true)
    const ids = createPlanFinishOpenItems(p).map((row) => row.id)
    assert.deepEqual(ids, ['icon'])
    const msg = formatCreatePlanFinishOpenItemsMessage(p) || ''
    assert.match(msg, /图标/)
    assert.doesNotMatch(msg, /名称/)
  })

  it('feature item todo → blocked, lists that item', () => {
    const p = plan({
      items: [
        { id: 'a', label: '按月翻页', status: 'todo' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
    })
    assert.equal(createPlanFinishItemsBlock(p), true)
    assert.deepEqual(
      createPlanFinishOpenItems(p).map((row) => row.id),
      ['a'],
    )
  })

  it('dropped without skipReason → blocked, lists that item', () => {
    const p = plan({
      items: [
        { id: 'a', label: '按月翻页', status: 'dropped' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
    })
    assert.equal(createPlanFinishItemsBlock(p), true)
    assert.deepEqual(
      createPlanFinishOpenItems(p).map((row) => row.id),
      ['a'],
    )
  })

  it('dropped with skipReason → not blocked', () => {
    const p = plan({
      items: [
        { id: 'a', label: '按月翻页', status: 'dropped', skipReason: '本版不做' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
    })
    assert.equal(createPlanFinishItemsBlock(p), false)
    assert.deepEqual(createPlanFinishOpenItems(p), [])
  })

  it('everything complete → blocked is false and the list is empty', () => {
    const p = plan({ items: FULL })
    assert.equal(createPlanFinishItemsBlock(p), false)
    assert.deepEqual(createPlanFinishOpenItems(p), [])
    assert.equal(formatCreatePlanFinishOpenItemsMessage(p), null)
  })

  it('unusable plan (single label) with icon open → not blocked, nothing listed', () => {
    const p = plan({ icon: false, items: [{ id: 'a', label: '只有一项', status: 'done' }] })
    assert.equal(createPlanFinishItemsBlock(p), false)
    assert.deepEqual(createPlanFinishOpenItems(p), [])
  })

  it('voxel mode: only the icon counts, feature rows are never listed', () => {
    const open = plan({
      items: [{ id: 'a', label: '按月翻页', status: 'todo' }],
    })
    assert.deepEqual(
      createPlanFinishOpenItems(open, { voxel: true }).map((row) => row.id),
      [],
    )
    const noIcon = plan({ icon: false, items: [{ id: 'a', label: '按月翻页', status: 'todo' }] })
    assert.deepEqual(
      createPlanFinishOpenItems(noIcon, { voxel: true }).map((row) => row.id),
      ['icon'],
    )
  })
})
