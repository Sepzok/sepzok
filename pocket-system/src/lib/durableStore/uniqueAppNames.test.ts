import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { getApp, listApps, putApp, resetRestorePointPeelForTests } from '../db.ts'
import { writeJsonAtomic } from './vfs.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from './runtime.ts'
import { createEmptyAppOnDisk } from './createAppOnDisk.ts'
import { restoreApps, archiveApps } from '../libraryOrg.ts'

function app(id: string, name: string, extra: Partial<PocketApp> = {}): PocketApp {
  return {
    id,
    name,
    description: '',
    files: { 'index.html': `<p>${id}</p>` },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    ...extra,
  }
}

async function names(): Promise<Record<string, string>> {
  return Object.fromEntries((await listApps()).map((a) => [a.id, a.name]))
}

describe('app names are unique at the store', () => {
  beforeEach(async () => {
    await bootMemoryTreeForTests()
  })
  afterEach(() => {
    resetRestorePointPeelForTests()
    installDurableTestVfs(null)
    resetDurableRuntime()
  })

  it('numbers a second app with the same name and returns the stored name', async () => {
    const first = await putApp(app('a1', '记账'))
    const second = await putApp(app('a2', '记账'))
    assert.equal(first.name, '记账')
    assert.equal(second.name, '记账 2')
    assert.deepEqual(await names(), { a1: '记账', a2: '记账 2' })
  })

  it('writing an app back does not renumber it', async () => {
    await putApp(app('a1', '记账'))
    await putApp(app('a2', '记账'))
    const stored = (await getApp('a2'))!
    await putApp({ ...stored, updatedAt: 9 })
    assert.equal((await getApp('a2'))?.name, '记账 2')
    // The caller's stale in-memory name resolves to the same number.
    await putApp(app('a2', '记账'))
    assert.equal((await getApp('a2'))?.name, '记账 2')
  })

  it('a rename onto a taken name is numbered', async () => {
    await putApp(app('a1', '记账'))
    await putApp(app('a2', '日记'))
    const stored = await putApp({ ...(await getApp('a2'))!, name: '记账' })
    assert.equal(stored.name, '记账 2')
  })

  it('concurrent creates of one name each get a different name', async () => {
    const out = await Promise.all(
      ['a1', 'a2', 'a3', 'a4'].map((id) => putApp(app(id, '记账'))),
    )
    assert.deepEqual(
      out.map((a) => a.name).sort(),
      ['记账', '记账 2', '记账 3', '记账 4'],
    )
    assert.equal(new Set(Object.values(await names())).size, 4)
  })

  it('archived apps do not hold a name; restoring onto a taken name is numbered', async () => {
    await putApp(app('a1', '记账'))
    await archiveApps(['a1'])
    await putApp(app('a2', '记账'))
    assert.equal((await getApp('a2'))?.name, '记账')
    await restoreApps(['a1'])
    assert.equal((await getApp('a1'))?.name, '记账 2')
    assert.equal((await getApp('a2'))?.name, '记账')
  })

  it('official trial rows, the home app and hidden create discussions are exempt', async () => {
    await putApp(app('a1', '记账'))
    await putApp(app('trial__ledger', '记账'))
    await putApp(app('h1', '记账', { role: 'home' }))
    await putApp(app('p1', '记账', { createPending: true }))
    assert.deepEqual(await names(), {
      a1: '记账',
      trial__ledger: '记账',
      h1: '记账',
      p1: '记账',
    })
    // Committing the discussion takes a number like any new app.
    const { createPending: _p, ...committed } = (await getApp('p1'))!
    const stored = await putApp(committed)
    assert.equal(stored.name, '记账 2')
  })

  it('CLI create resolves the name before building the starter page', async () => {
    const tree = await bootMemoryTreeForTests()
    await putApp(app('a1', '记账'))
    const made = await createEmptyAppOnDisk(tree.vfs, { name: '记账' })
    assert.equal(made.name, '记账 2')
    assert.match((await getApp(made.id))!.files['index.html']!, /<title>记账 2<\/title>/)
  })
})

describe('legacy duplicates', () => {
  beforeEach(async () => {
    await bootMemoryTreeForTests()
  })
  afterEach(() => {
    resetRestorePointPeelForTests()
    installDurableTestVfs(null)
    resetDurableRuntime()
  })

  it('upgrade step numbers older duplicates and keeps the oldest name', async () => {
    const tree = await bootMemoryTreeForTests()
    for (const [id, createdAt] of [['old', 1], ['mid', 2], ['new', 3]] as const) {
      const { files: _f, messages: _m, ...meta } = app(id, '记账', { createdAt })
      await writeJsonAtomic(tree.vfs, `apps/${id}/meta.json`, meta)
    }
    const { HOST_DATA_UPGRADE_STEPS } = await import('../hostDataUpgrades/index.ts')
    const step = HOST_DATA_UPGRADE_STEPS.find((s) => s.id === 'unique-app-names')!
    const result = await step.up()
    assert.equal(result.dirty, true)
    assert.deepEqual(await names(), { old: '记账', mid: '记账 2', new: '记账 3' })
    assert.equal((await step.up()).dirty, false)
  })
})
