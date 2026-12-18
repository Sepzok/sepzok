import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  HOME_SNAPSHOT_KEY,
  readHomeSnapshot,
  readHomeSnapshotWidgets,
  snapshotWidgetPlaceholderApp,
  writeHomeSnapshot,
  writeHomeSnapshotWidgets,
} from './homeSnapshot.ts'
import type { PocketApp } from '../types.ts'

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
})

describe('home snapshot', () => {
  it('returns empty without a snapshot and restores written apps', () => {
    installLocalStorageMock()
    assert.deepEqual(readHomeSnapshot(), [])
    const apps = [
      {
        id: 'a1',
        name: '记账',
        updatedAt: 10,
      },
    ] as PocketApp[]
    writeHomeSnapshot(apps)
    const restored = readHomeSnapshot()
    assert.equal(restored.length, 1)
    assert.equal(restored[0]?.id, 'a1')
    assert.equal(restored[0]?.name, '记账')
    assert.ok(memory.get(HOME_SNAPSHOT_KEY))
  })

  it('keeps launcher filter and sort fields so cold start matches the library', () => {
    installLocalStorageMock()
    const apps = [
      {
        id: 'kept',
        name: '记账',
        updatedAt: 2,
        createdAt: 20,
        lastOpenedAt: 30,
      },
      {
        id: 'archived',
        name: '旧的',
        updatedAt: 3,
        createdAt: 10,
        archivedAt: 40,
      },
      {
        id: 'draft',
        name: '新应用',
        updatedAt: 4,
        createdAt: 50,
        createPending: true,
      },
    ] as PocketApp[]
    writeHomeSnapshot(apps)
    const restored = readHomeSnapshot()
    assert.equal(restored.find((row) => row.id === 'kept')?.createdAt, 20)
    assert.equal(restored.find((row) => row.id === 'kept')?.lastOpenedAt, 30)
    assert.equal(restored.find((row) => row.id === 'archived')?.archivedAt, 40)
    assert.equal(restored.find((row) => row.id === 'draft')?.createPending, true)
  })

  it('keeps slim conversation so chats can paint title/icon before preview hydrate', () => {
    installLocalStorageMock()
    writeHomeSnapshot([
      {
        id: 'chat',
        name: '记花销',
        updatedAt: 10,
        conversation: { preview: '午饭面', at: 42 },
      },
      {
        id: 'pending',
        name: '待补预览',
        updatedAt: 11,
        conversation: { preview: '', at: 41 },
      },
      {
        id: 'idle',
        name: '无对话',
        updatedAt: 12,
      },
    ] as PocketApp[])
    const restored = readHomeSnapshot()
    assert.deepEqual(restored.find((row) => row.id === 'chat')?.conversation, {
      preview: '午饭面',
      at: 42,
    })
    assert.deepEqual(restored.find((row) => row.id === 'pending')?.conversation, {
      preview: '',
      at: 41,
    })
    assert.equal(restored.find((row) => row.id === 'idle')?.conversation, undefined)
    const raw = JSON.parse(memory.get(HOME_SNAPSHOT_KEY) ?? '{}') as {
      apps?: { id: string; conversation?: { preview: string; at: number } }[]
    }
    assert.equal(raw.apps?.find((row) => row.id === 'chat')?.conversation?.preview, '午饭面')
    assert.equal(raw.apps?.find((row) => row.id === 'idle')?.conversation, undefined)
  })

  it('never embeds iconPng data urls in the launcher snapshot', () => {
    installLocalStorageMock()
    const icon = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#1d3a2d',
      background: '#ffffff',
    }
    writeHomeSnapshot([
      {
        id: 'a1',
        name: '记账',
        updatedAt: 10,
        icon,
      } as PocketApp,
    ])
    const raw = JSON.parse(memory.get(HOME_SNAPSHOT_KEY) ?? '{}') as {
      apps?: { id: string; iconPng?: string; icon?: { id: string } }[]
    }
    assert.equal(raw.apps?.[0]?.id, 'a1')
    assert.equal(raw.apps?.[0]?.icon?.id, 'wallet')
    assert.equal(raw.apps?.[0]?.iconPng, undefined)
    assert.doesNotMatch(memory.get(HOME_SNAPSHOT_KEY) ?? '', /data:image\/png/)
  })

  it('strips legacy iconPng fields on read', () => {
    installLocalStorageMock()
    memory.set(
      HOME_SNAPSHOT_KEY,
      JSON.stringify({
        apps: [
          {
            id: 'a1',
            name: '记账',
            icon: { kind: 'catalog', id: 'wallet' },
            iconPng: 'data:image/png;base64,aGVsbG8=',
          },
        ],
        widgets: [],
        savedAt: 1,
      }),
    )
    const restored = readHomeSnapshot()
    assert.equal(restored[0]?.id, 'a1')
    assert.equal('iconPng' in (restored[0] ?? {}), false)
  })

  it('keeps apps when writing widgets and restores widget page order', () => {
    installLocalStorageMock()
    writeHomeSnapshot([
      {
        id: 'a1',
        name: '记账',
        updatedAt: 10,
        homeWidget: { entry: 'widget.html', size: 's' },
      } as PocketApp,
    ])
    writeHomeSnapshotWidgets([
      { appId: 'a1', name: '记账', size: 'm', pageIndex: 0 },
    ])
    const apps = readHomeSnapshot()
    assert.equal(apps[0]?.id, 'a1')
    assert.deepEqual(apps[0]?.homeWidget, { entry: 'widget.html', size: 's' })
    const widgets = readHomeSnapshotWidgets()
    assert.equal(widgets.length, 1)
    assert.equal(widgets[0]?.appId, 'a1')
    assert.equal(widgets[0]?.size, 'm')
    assert.equal(widgets[0]?.pageIndex, 0)
    const raw = JSON.parse(memory.get(HOME_SNAPSHOT_KEY) ?? '{}') as {
      apps?: unknown[]
      widgets?: unknown[]
    }
    assert.equal(raw.apps?.length, 1)
    assert.equal(raw.widgets?.length, 1)
  })

  it('turns snapshot widgets into placeholder apps for first paint', () => {
    const app = snapshotWidgetPlaceholderApp({
      appId: 'a1',
      name: '记账',
      size: 'l',
      pageIndex: 1,
      icon: { kind: 'catalog', id: 'wallet' },
    })
    assert.equal(app.id, 'a1')
    assert.equal(app.name, '记账')
    assert.deepEqual(app.homeWidget, { entry: 'widget.html', size: 'l' })
    assert.deepEqual(app.files, {})
    assert.equal(app.icon?.id, 'wallet')
  })
})
