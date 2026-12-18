import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { MemoryVfs } from './memoryVfs.ts'
import {
  migrateAppsToTree,
  migrateExtrasToTree,
  migrateNotifyToTree,
  type AppsMigrateSource,
} from './migrate.ts'
import { DurableTree } from './tree.ts'
import { writeJsonAtomic } from './vfs.ts'

function sampleApp(id: string): PocketApp {
  return {
    id,
    name: `App ${id}`,
    description: '',
    files: { 'index.html': `<p>${id}</p>` },
    entry: 'index.html',
    messages: [
      { id: `m-${id}`, role: 'user', content: 'hi', createdAt: 1 },
    ],
    createdAt: 1,
    updatedAt: 2,
    role: 'app',
  }
}

function sourceFrom(
  apps: Map<string, PocketApp>,
  extras?: {
    storage?: Map<string, Record<string, string>>
    play?: Map<string, ArrayBuffer>
    throwOn?: string
  },
): AppsMigrateSource {
  return {
    async listAppIds() {
      return [...apps.keys()]
    },
    async getApp(id) {
      if (extras?.throwOn === id) throw new Error('interrupted')
      return apps.get(id)
    },
    async getAppStorageSnapshot(appId) {
      return extras?.storage?.get(appId) || {}
    },
    async getPlayPackage(appId) {
      return extras?.play?.get(appId)
    },
  }
}

describe('migrateAppsToTree', () => {
  it('stays on source when interrupted mid-copy', async () => {
    const apps = new Map([
      ['a', sampleApp('a')],
      ['b', sampleApp('b')],
      ['c', sampleApp('c')],
    ])
    const vfs = new MemoryVfs()
    const first = await migrateAppsToTree(
      vfs,
      sourceFrom(apps, { throwOn: 'b' }),
    )
    assert.equal(first.ok, false)
    const tree = new DurableTree(vfs)
    assert.equal((await tree.listAppIds()).length, 0)
    const retry = await migrateAppsToTree(vfs, sourceFrom(apps))
    assert.equal(retry.ok, true)
    const live = new DurableTree(vfs)
    assert.equal((await live.listAppIds()).length, 3)
  })

  it('does not mark ok when dest is empty and source is not', async () => {
    const vfs = new MemoryVfs()
    const state = await migrateAppsToTree(vfs, {
      async listAppIds() {
        return ['a', 'b', 'c']
      },
      async getApp() {
        return undefined
      },
      async getAppStorageSnapshot() {
        return {}
      },
      async getPlayPackage() {
        return undefined
      },
    })
    assert.equal(state.ok, false)
    const manifest = await new DurableTree(vfs).readManifest()
    assert.notEqual(manifest?.batches?.apps?.ok, true)
  })

  it('matches source after commit and survives source wipe', async () => {
    const apps = new Map([
      ['a', sampleApp('a')],
      ['b', sampleApp('b')],
    ])
    const storage = new Map([['a', { k: 'v' }]])
    const play = new Map([['a', new Uint8Array([1, 2, 3]).buffer]])
    const vfs = new MemoryVfs()
    const state = await migrateAppsToTree(
      vfs,
      sourceFrom(apps, { storage, play }),
    )
    assert.equal(state.ok, true)
    const tree = new DurableTree(vfs)
    const got = await tree.getApp('a')
    assert.equal(got?.files['index.html'], '<p>a</p>')
    assert.equal(got?.messages[0]?.content, 'hi')
    assert.deepEqual(await tree.getAppStorageSnapshot('a'), { k: 'v' })
    const packed = await tree.getPlayPackage('a')
    assert.ok(packed)
    assert.equal(new Uint8Array(packed)[0], 1)
    apps.clear()
    storage.clear()
    play.clear()
    assert.equal((await tree.listAppIds()).length, 2)
    assert.equal((await tree.getApp('b'))?.name, 'App b')
  })

  it('copies nested dirs even when readBytes returns empty bytes for them', async () => {
    class DirEmptyBytesVfs extends MemoryVfs {
      async readBytes(path: string) {
        const bytes = await super.readBytes(path)
        if (bytes) return bytes
        if (await this.exists(path)) return new Uint8Array(0)
        return null
      }
    }
    const apps = new Map([['a', sampleApp('a')]])
    const vfs = new DirEmptyBytesVfs()
    const state = await migrateAppsToTree(vfs, sourceFrom(apps))
    assert.equal(state.ok, true)
    const got = await new DurableTree(vfs).getApp('a')
    assert.equal(got?.files['index.html'], '<p>a</p>')
  })

  it('does not wipe live apps when only some index rows lack meta', async () => {
    const vfs = new MemoryVfs()
    const keep = sampleApp('keep')
    const tree = new DurableTree(vfs)
    await tree.putApp(keep)
    await tree.markBatch('apps', {
      ok: true,
      sourceCount: 2,
      destCount: 2,
      at: 1,
    })
    await vfs.mkdir('apps/ghost')
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        {
          id: 'keep',
          name: keep.name,
          updatedAt: keep.updatedAt,
          createdAt: keep.createdAt,
          role: 'app',
        },
        {
          id: 'ghost',
          name: 'Ghost',
          updatedAt: 2,
          createdAt: 1,
          role: 'app',
        },
      ],
    })
    const state = await migrateAppsToTree(
      vfs,
      sourceFrom(new Map([['idb-only', sampleApp('idb-only')]])),
    )
    assert.equal(state.ok, true)
    const live = new DurableTree(vfs)
    assert.equal((await live.getApp('keep'))?.files['index.html'], '<p>keep</p>')
    assert.equal(await live.getApp('idb-only'), undefined)
  })

  it('remigrates when the index is present but app meta is missing', async () => {
    const apps = new Map([['a', sampleApp('a')]])
    const vfs = new MemoryVfs()
    const ghost = new DurableTree(vfs)
    await ghost.markBatch('apps', {
      ok: true,
      sourceCount: 1,
      destCount: 1,
      at: 1,
    })
    await vfs.mkdir('apps')
    await vfs.mkdir('apps/a')
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        {
          id: 'a',
          name: 'App a',
          updatedAt: 2,
          createdAt: 1,
          role: 'app',
        },
      ],
    })
    const state = await migrateAppsToTree(vfs, sourceFrom(apps))
    assert.equal(state.ok, true)
    const got = await new DurableTree(vfs).getApp('a')
    assert.equal(got?.files['index.html'], '<p>a</p>')
  })

  it('remigrates when manifest is ok but the tree is empty and source still has apps', async () => {
    const apps = new Map([['a', sampleApp('a')]])
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.markBatch('apps', {
      ok: true,
      sourceCount: 0,
      destCount: 0,
      at: 1,
    })
    const state = await migrateAppsToTree(vfs, sourceFrom(apps))
    assert.equal(state.ok, true)
    assert.equal((await new DurableTree(vfs).getApp('a'))?.name, 'App a')
  })

  it('does not reopen file bodies to confirm a finished migrate', async () => {
    const apps = new Map([['a', sampleApp('a')]])
    const vfs = new MemoryVfs()
    const first = await migrateAppsToTree(vfs, sourceFrom(apps))
    assert.equal(first.ok, true)
    const readPaths: string[] = []
    const orig = vfs.readBytes.bind(vfs)
    vfs.readBytes = async (path) => {
      readPaths.push(path)
      return orig(path)
    }
    const again = await migrateAppsToTree(vfs, sourceFrom(new Map()))
    assert.equal(again.ok, true)
    assert.equal(
      readPaths.some((path) => path.includes('/files/')),
      false,
    )
  })
})

describe('migrateExtrasToTree', () => {
  it('remigrates extras when dest is empty but source is not', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.markBatch('extras', {
      ok: true,
      sourceCount: 1,
      destCount: 1,
      at: 1,
    })
    const state = await migrateExtrasToTree(vfs, {
      scenes: [
        {
          id: 'sc1',
          name: 'Scene',
          description: '',
          sceneKey: 'scene-1',
          depends: [],
          slots: [],
          wires: [],
          updatedAt: 2,
          createdAt: 1,
        },
      ],
      skins: [],
      sessions: [],
      rules: [],
      grants: [],
      library: {},
    })
    assert.equal(state.ok, true)
    assert.equal((await new DurableTree(vfs).listScenes())[0]?.id, 'sc1')
  })

  it('keeps llm trace sidecars across extras snapshot restore', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.writeExtrasSnapshot({
      scenes: [],
      skins: [],
      sessions: [],
      rules: [],
      grants: [],
      library: {},
      llmTraces: [
        {
          sessionId: 'sess-keep',
          text: '{"type":"meta","sessionId":"sess-keep","detailLevel":"events","updatedAt":3,"nextSeq":0}\n',
          updatedAt: 3,
        },
      ],
    })
    const live = new DurableTree(vfs)
    assert.match((await live.getLlmTrace('sess-keep')) || '', /sess-keep/)
    assert.equal((await live.listLlmTraces()).length, 1)
  })

  it('clears extras ok before an in-place remigrate so a crash can retry', async () => {
    class BoomVfs extends MemoryVfs {
      async writeBytes(path: string, bytes: Uint8Array) {
        if (path.includes('scenes/')) throw new Error('boom')
        return super.writeBytes(path, bytes)
      }
    }
    const vfs = new BoomVfs()
    const tree = new DurableTree(vfs)
    await tree.markBatch('extras', {
      ok: true,
      sourceCount: 1,
      destCount: 1,
      at: 1,
    })
    const state = await migrateExtrasToTree(vfs, {
      scenes: [
        {
          id: 'sc1',
          name: 'Scene',
          description: '',
          depends: [],
          slots: [],
          wires: [],
          updatedAt: 2,
          createdAt: 1,
        },
      ],
      skins: [],
      sessions: [],
      rules: [],
      grants: [],
      library: {},
    })
    assert.equal(state.ok, false)
    const manifest = await new DurableTree(vfs).readManifest()
    assert.notEqual(manifest?.batches?.extras?.ok, true)
  })
})

describe('migrateNotifyToTree', () => {
  it('copies reminders and alerts', async () => {
    const vfs = new MemoryVfs()
    const state = await migrateNotifyToTree(vfs, {
      reminders: [
        {
          id: 'r1',
          appId: 'a',
          fireAt: 10,
          title: 't',
          body: 'b',
          tag: 'tag',
          vibrate: false,
          createdAt: 1,
        },
      ],
      alerts: [
        {
          id: 'al1',
          appId: 'a',
          fireAt: 20,
          title: 'a',
          body: 'b',
          tag: 'tag',
          vibrate: false,
          sound: true,
          createdAt: 1,
        },
      ],
    })
    assert.equal(state.ok, true)
    const tree = new DurableTree(vfs)
    assert.equal((await tree.listReminders())[0]?.id, 'r1')
    assert.equal((await tree.listAlerts())[0]?.id, 'al1')
  })
})
