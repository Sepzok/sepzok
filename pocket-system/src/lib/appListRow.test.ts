import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  mergeListStubWrite,
  persistableAppRow,
  resolveHydratedApp,
  takeEmbeddedRestorePoint,
  toListAppRow,
} from './appListRow.ts'
import type { PocketApp } from '../types.ts'

function sample(partial: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'app-1',
    name: '记账',
    description: '',
    files: { 'index.html': 'live' },
    entry: 'index.html',
    messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
    createdAt: 1,
    updatedAt: 2,
    role: 'app',
    restorePoint: {
      createdAt: 50,
      entry: 'index.html',
      files: { 'index.html': 'old' },
      appStorage: {},
    },
    ...partial,
  }
}

describe('appListRow', () => {
  it('drops file bodies and the embedded restore point for list rows', () => {
    const row = toListAppRow(sample())
    assert.deepEqual(row.files, {})
    assert.deepEqual(row.messages, [])
    assert.equal(row.conversation?.preview, 'hi')
    assert.equal(row.restorePoint, undefined)
    assert.equal(row.restorePointAt, undefined)
    assert.equal(row.name, '记账')
  })

  it('keeps quickActions and ports on list rows for interconnection discovery', () => {
    const row = toListAppRow(
      sample({
        quickActions: [{ id: 'add', label: '加一条' }],
        ports: [
          {
            id: 'inbox',
            direction: 'input',
            payloadType: 'text',
            label: '收文',
          },
        ],
      }),
    )
    assert.equal(row.quickActions?.[0]?.id, 'add')
    assert.equal(row.ports?.[0]?.id, 'inbox')
    assert.deepEqual(row.files, {})
  })

  it('drops createPlan and createDraft from list rows', () => {
    const row = toListAppRow(
      sample({
        createPlan: {
          goal: '',
          name: '记花销',
          items: [
            { id: 'a', label: '记下金额', status: 'todo' as const },
            { id: 'b', label: '看本月合计', status: 'todo' as const },
          ],
          revision: 1,
          updatedAt: 1,
        },
        createDraft: {
          categoryId: 'finance',
          topicId: null,
          answers: {},
          customs: {},
        },
      }),
    )
    assert.equal(row.createPlan, undefined)
    assert.equal(row.createDraft, undefined)
  })

  it('keeps file bodies when persisting a row, without the embedded point', () => {
    const row = persistableAppRow(sample())
    assert.equal(row.files['index.html'], 'live')
    assert.equal(row.restorePoint, undefined)
    assert.equal(row.restorePointAt, 50)
  })

  it('keeps stored bodies when a list stub is written back', () => {
    const prev = sample()
    const incoming = toListAppRow({ ...prev, name: '新名' })
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.name, '新名')
    assert.equal(merged.files['index.html'], 'live')
    assert.equal(merged.messages[0]?.content, 'hi')
  })

  it('does not invent bodies for a new empty app', () => {
    const incoming = sample({ files: {}, messages: [] })
    const merged = mergeListStubWrite(undefined, incoming)
    assert.deepEqual(merged.files, {})
    assert.deepEqual(merged.messages, [])
  })

  it('keeps the restore marker when a catalog stub is written back', () => {
    const prev = persistableAppRow(sample())
    const incoming = toListAppRow(prev)
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.restorePointAt, 50)
    assert.equal(merged.restorePoint, undefined)
    assert.equal(merged.files['index.html'], 'live')
  })

  it('keeps stored quickActions when a catalog stub is written back', () => {
    const prev = sample({
      quickActions: [{ id: 'add-item', label: '加一条' }],
    })
    const incoming = toListAppRow({ ...prev, name: '新名' })
    delete incoming.quickActions
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.name, '新名')
    assert.equal(merged.quickActions?.[0]?.id, 'add-item')
  })

  it('keeps a usable createPlan when a thin meta stub is written back', () => {
    const prev = sample({
      createPlan: {
        goal: '',
        name: '记花销',
        items: [
          { id: 'a', label: '记下金额', status: 'todo' as const },
          { id: 'b', label: '看本月合计', status: 'todo' as const },
        ],
        revision: 2,
        updatedAt: 20,
      },
    })
    const incoming = toListAppRow({
      ...prev,
      name: '记花销',
      createPlan: {
        goal: '',
        name: '记花销',
        items: [],
        revision: 3,
        updatedAt: 30,
      },
    })
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.createPlan?.items?.[0]?.label, '记下金额')
    assert.equal(merged.createPlan?.items?.[1]?.label, '看本月合计')
  })

  it('keeps createPlan and createDraft when a slim list stub is written back', () => {
    const prev = sample({
      createPlan: {
        goal: '',
        name: '记花销',
        items: [
          { id: 'a', label: '记下金额', status: 'todo' as const },
          { id: 'b', label: '看本月合计', status: 'todo' as const },
        ],
        revision: 2,
        updatedAt: 20,
      },
      createDraft: {
        categoryId: 'finance',
        topicId: 'expense',
        answers: { q: 'a' },
        customs: {},
      },
    })
    const incoming = toListAppRow(prev)
    assert.equal(incoming.createPlan, undefined)
    assert.equal(incoming.createDraft, undefined)
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.createPlan?.items?.[0]?.label, '记下金额')
    assert.equal(merged.createDraft?.categoryId, 'finance')
  })

  it('keeps stored files when a stub gains chat and is written back', () => {
    const prev = sample()
    const incoming = {
      ...toListAppRow(prev),
      messages: [{ id: 'm2', role: 'user' as const, content: '新', createdAt: 3 }],
    }
    const merged = mergeListStubWrite(prev, incoming)
    assert.equal(merged.files['index.html'], 'live')
    assert.equal(merged.messages[0]?.content, '新')
  })

  it('hydrates from storage, or keeps a draft that already has files', () => {
    const listed = toListAppRow(sample())
    assert.equal(resolveHydratedApp(listed, undefined), undefined)
    assert.equal(resolveHydratedApp(listed, sample())?.files['index.html'], 'live')
    const draft = sample({ id: 'draft-1' })
    assert.equal(resolveHydratedApp(draft, undefined)?.id, 'draft-1')
  })

  it('peels the live row and skips a row that is already peeled', () => {
    const live = sample({ files: { 'index.html': 'newer' } })
    const taken = takeEmbeddedRestorePoint(live)
    assert.equal(taken?.row.files['index.html'], 'newer')
    assert.equal(taken?.point.files['index.html'], 'old')
    assert.equal(taken?.row.restorePoint, undefined)
    assert.equal(takeEmbeddedRestorePoint(persistableAppRow(live)), null)
  })
})
