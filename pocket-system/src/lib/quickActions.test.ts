import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  clearPendingQuickAction,
  consumePendingQuickAction,
  handleQuickActionBridgeRequest,
  normalizeQuickActions,
  normalizeQuickActionsArg,
  peekPendingQuickAction,
  setPendingQuickAction,
} from './quickActions.ts'

afterEach(() => {
  clearPendingQuickAction()
})

describe('normalizeQuickActionsArg', () => {
  it('normalizes id/label and drops duplicate ids', () => {
    const next = normalizeQuickActionsArg([
      { id: 'New-Note', label: '  记一笔  ', description: '  记下一条  ' },
      { id: 'new-note', label: '重复' },
      { id: 'search', label: '查找' },
    ])
    assert.deepEqual(next, [
      { id: 'new-note', label: '记一笔', description: '记下一条' },
      { id: 'search', label: '查找' },
    ])
  })

  it('rejects empty / oversized / bad id', () => {
    assert.throws(() => normalizeQuickActionsArg('nope'), /数组/)
    assert.throws(
      () =>
        normalizeQuickActionsArg([
          { id: 'a', label: '1' },
          { id: 'b', label: '2' },
          { id: 'c', label: '3' },
          { id: 'd', label: '4' },
          { id: 'e', label: '5' },
          { id: 'f', label: '6' },
          { id: 'g', label: '7' },
        ]),
      /最多 6/,
    )
    assert.throws(
      () => normalizeQuickActionsArg([{ id: '1bad', label: 'x' }]),
      /slug/,
    )
    assert.throws(
      () => normalizeQuickActionsArg([{ id: 'ok', label: '<b>' }]),
      /非空/,
    )
  })
})

describe('normalizeQuickActions', () => {
  it('keeps valid rows and skips junk on import', () => {
    assert.equal(normalizeQuickActions(null), undefined)
    assert.deepEqual(
      normalizeQuickActions([
        { id: 'ok', label: '好' },
        { id: '1bad', label: 'x' },
        { id: 'ok', label: '重复' },
      ]),
      [{ id: 'ok', label: '好' }],
    )
  })
})

describe('pending quick action', () => {
  it('peeks then consume is one-shot and app-scoped', () => {
    setPendingQuickAction('app-a', 'new-note')
    assert.deepEqual(peekPendingQuickAction('app-a'), { id: 'new-note' })
    assert.equal(peekPendingQuickAction('app-b'), null)
    assert.deepEqual(consumePendingQuickAction('app-a'), { id: 'new-note' })
    assert.equal(consumePendingQuickAction('app-a'), null)
  })

  it('keeps optional arguments for consume', () => {
    setPendingQuickAction('app-a', {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
    assert.deepEqual(peekPendingQuickAction('app-a'), {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
    assert.deepEqual(consumePendingQuickAction('app-a'), {
      id: 'write',
      arguments: { text: '买牛奶' },
    })
  })

  it('scrubs HTML and javascript: in pending arguments', () => {
    setPendingQuickAction('app-a', {
      id: 'write',
      arguments: {
        text: '<script>alert(1)</script>买牛奶',
        href: 'javascript:alert(1)',
      },
    })
    assert.deepEqual(peekPendingQuickAction('app-a'), {
      id: 'write',
      arguments: { text: '买牛奶', href: '' },
    })
  })

  it('bridge getPending / consume', () => {
    setPendingQuickAction('app-a', 'search')
    assert.deepEqual(
      handleQuickActionBridgeRequest('app-a', {
        source: 'sepzap-quick-action',
        type: 'request',
        id: 1,
        method: 'getPending',
      }),
      { id: 'search' },
    )
    assert.deepEqual(
      handleQuickActionBridgeRequest('app-a', {
        source: 'sepzap-quick-action',
        type: 'request',
        id: 2,
        method: 'consume',
      }),
      { id: 'search' },
    )
    assert.equal(
      handleQuickActionBridgeRequest('app-a', {
        source: 'sepzap-quick-action',
        type: 'request',
        id: 3,
        method: 'consume',
      }),
      null,
    )
  })
})
