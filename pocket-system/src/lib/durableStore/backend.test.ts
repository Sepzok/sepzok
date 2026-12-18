import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { HttpVfs } from './httpVfs.ts'
import { nodeDirVfs } from '../../../scripts/lib/node-dir-vfs.mjs'
import { chooseDurableBackend, shouldMigrateFromIdb } from './backend.ts'
import {
  ensureDurableRuntime,
  installDurableTestVfs,
  pickDurableVfs,
  resetDurableRuntime,
} from './runtime.ts'

const dirs: string[] = []

afterEach(() => {
  installDurableTestVfs(null)
  resetDurableRuntime()
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

describe('durable backend choice', () => {
  it('never selects opfs or idb for a browser without local data', () => {
    assert.equal(
      chooseDurableBackend({ hasNative: false, hasLocalData: false }),
      'memory',
    )
    assert.equal(shouldMigrateFromIdb('memory'), false)
    assert.equal(shouldMigrateFromIdb('http'), false)
    assert.equal(shouldMigrateFromIdb('native'), true)
  })

  it('web with a local data service uses http disk, not opfs', () => {
    assert.equal(
      chooseDurableBackend({ hasNative: false, hasLocalData: true }),
      'http',
    )
  })

  it('prefers native then local disk service', () => {
    assert.equal(
      chooseDurableBackend({ hasNative: true, hasLocalData: true }),
      'native',
    )
    assert.equal(
      chooseDurableBackend({ hasNative: false, hasLocalData: true }),
      'http',
    )
  })

  it('runtime picker never wires OpfsVfs', () => {
    const src = readFileSync(new URL('./runtime.ts', import.meta.url), 'utf8')
    assert.equal(src.includes('OpfsVfs'), false)
    assert.equal(src.includes('opfsVfs'), false)
  })

  it('pickDurableVfs without a plugin stays on memory', async () => {
    const picked = await pickDurableVfs()
    assert.equal(picked.backend, 'memory')
    assert.ok(picked.vfs instanceof MemoryVfs)
  })

  it('pickDurableVfs uses http when the local data service answers', async () => {
    const orig = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('/__sepzok_data/ok')) {
        return {
          ok: true,
          json: async () => ({ ok: true }),
        } as Response
      }
      throw new Error(`unexpected fetch ${url}`)
    }) as typeof fetch
    try {
      const picked = await pickDurableVfs()
      assert.equal(picked.backend, 'http')
      assert.ok(picked.vfs instanceof HttpVfs)
    } finally {
      globalThis.fetch = orig
    }
  })

  it('memory boot is empty and does not need IDB', async () => {
    const rt = await ensureDurableRuntime()
    assert.equal(rt.kind, 'tree')
    assert.equal(rt.appsReady, true)
    assert.deepEqual(await rt.tree?.listAppIds(), [])
  })
})

describe('desktop disk tree', () => {
  it('putApp writes files to disk for two app ids', async () => {
    const root = mkdtempSync(join(tmpdir(), 'pocket-tree-'))
    dirs.push(root)
    const vfs = nodeDirVfs(root)
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'note-1',
      name: '笔记',
      description: '',
      files: { 'index.html': '<p>a</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
    })
    await tree.putApp({
      id: 'game-2',
      name: '小游戏',
      description: '',
      files: { 'index.html': '<p>b</p>', 'main.js': '1' },
      entry: 'index.html',
      messages: [],
      createdAt: 2,
      updatedAt: 2,
      role: 'app',
    })
    assert.equal(
      readFileSync(join(root, 'apps/note-1/files/index.html'), 'utf8'),
      '<p>a</p>',
    )
    assert.equal(
      readFileSync(join(root, 'apps/game-2/files/main.js'), 'utf8'),
      '1',
    )
    writeFileSync(join(root, 'apps/note-1/files/index.html'), '<p>edited</p>')
    const reopened = new DurableTree(vfs)
    const opened = await reopened.getApp('note-1')
    assert.equal(opened?.files['index.html'], '<p>edited</p>')
  })
})
