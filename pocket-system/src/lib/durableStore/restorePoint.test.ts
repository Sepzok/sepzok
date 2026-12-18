import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { readJson, writeJsonAtomic, writeText } from './vfs.ts'

describe('durable restore-point sidecar', () => {
  it('keeps the previous version off list rows', async () => {
    const tree = new DurableTree(new MemoryVfs())
    await tree.putApp({
      id: 'app-1',
      name: '记账',
      description: '',
      files: { 'index.html': 'v2' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      restorePoint: {
        createdAt: 50,
        entry: 'index.html',
        files: { 'index.html': 'v1' },
        appStorage: { note: 'old' },
      },
    })
    const listed = (await tree.listApps())[0]
    assert.equal(listed?.restorePoint, undefined)
    assert.equal(listed?.restorePointAt, undefined)
    assert.deepEqual(listed?.files, {})
    const meta = await readJson<Record<string, unknown>>(
      tree.vfs,
      'apps/app-1/meta.json',
    )
    assert.equal(meta?.restorePoint, undefined)
    assert.equal(meta?.restorePointAt, 50)
    const opened = await tree.getApp('app-1')
    assert.equal(opened?.restorePoint, undefined)
    assert.equal(opened?.files['index.html'], 'v2')
    const got = await tree.getApp('app-1', { restorePoint: true })
    assert.equal(got?.restorePoint?.files['index.html'], 'v1')
    await tree.putApp({ ...opened, name: '新名' })
    const afterSave = await tree.getApp('app-1', { restorePoint: true })
    assert.equal(afterSave?.name, '新名')
    assert.equal(afterSave?.restorePoint?.files['index.html'], 'v1')
  })

  it('moves a legacy meta restore point into the sidecar', async () => {
    const vfs = new MemoryVfs()
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        {
          id: 'app-1',
          name: '记账',
          updatedAt: 2,
          createdAt: 1,
          role: 'app',
        },
      ],
    })
    await writeJsonAtomic(vfs, 'apps/app-1/meta.json', {
      id: 'app-1',
      name: '记账',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      restorePoint: {
        createdAt: 50,
        entry: 'index.html',
        files: { 'index.html': 'v1' },
        appStorage: { note: 'old' },
      },
    })
    await writeText(vfs, 'apps/app-1/files/index.html', 'v2')
    const tree = new DurableTree(vfs)
    const listed = (await tree.listApps())[0]
    assert.equal(listed?.restorePoint, undefined)
    assert.equal(listed?.restorePointAt, undefined)
    assert.deepEqual(listed?.files, {})
    const metaBefore = await readJson<Record<string, unknown>>(
      vfs,
      'apps/app-1/meta.json',
    )
    assert.ok(metaBefore?.restorePoint)
    assert.equal(
      await readJson(vfs, 'apps/app-1/restore-point.json'),
      null,
    )
    const opened = await tree.getApp('app-1')
    assert.equal(opened?.restorePoint, undefined)
    assert.ok(
      (await readJson<Record<string, unknown>>(vfs, 'apps/app-1/meta.json'))
        ?.restorePoint,
    )
    const got = await tree.getApp('app-1', { restorePoint: true })
    assert.equal(got?.restorePoint?.files['index.html'], 'v1')
    assert.equal(got?.files['index.html'], 'v2')
    const meta = await readJson<Record<string, unknown>>(vfs, 'apps/app-1/meta.json')
    assert.equal(meta?.restorePoint, undefined)
    const sidecar = await readJson<{ files?: Record<string, string> }>(
      vfs,
      'apps/app-1/restore-point.json',
    )
    assert.equal(sidecar?.files?.['index.html'], 'v1')
  })

  it('peels a legacy point without reading file bodies', async () => {
    const vfs = new MemoryVfs()
    const readPaths: string[] = []
    const orig = vfs.readBytes.bind(vfs)
    vfs.readBytes = async (path) => {
      readPaths.push(path)
      return orig(path)
    }
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        { id: 'app-1', name: '记账', updatedAt: 2, createdAt: 1, role: 'app' },
      ],
    })
    await writeJsonAtomic(vfs, 'apps/app-1/meta.json', {
      id: 'app-1',
      name: '记账',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      restorePoint: {
        createdAt: 50,
        entry: 'index.html',
        files: { 'index.html': 'v1' },
        appStorage: { note: 'old' },
      },
    })
    await writeText(vfs, 'apps/app-1/files/index.html', 'huge-body')
    const tree = new DurableTree(vfs)
    const { peeled } = await tree.peelLegacyRestorePoints({ batch: 8 })
    assert.equal(peeled, 1)
    assert.equal(
      readPaths.some((path) => path.includes('/files/')),
      false,
    )
    const sidecar = await readJson<{ files?: Record<string, string> }>(
      vfs,
      'apps/app-1/restore-point.json',
    )
    assert.equal(sidecar?.files?.['index.html'], 'v1')
    const meta = await readJson<Record<string, unknown>>(
      vfs,
      'apps/app-1/meta.json',
    )
    assert.equal(meta?.restorePoint, undefined)
    assert.equal(meta?.restorePointAt, 50)
  })

  it('lists meta without reading file bodies', async () => {
    const vfs = new MemoryVfs()
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        { id: 'app-1', name: '记账', updatedAt: 2, createdAt: 1, role: 'app' },
      ],
    })
    await writeJsonAtomic(vfs, 'apps/app-1/meta.json', {
      id: 'app-1',
      name: '记账',
      description: '说明',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      restorePointAt: 50,
    })
    await writeText(vfs, 'apps/app-1/files/index.html', 'huge-body')
    const tree = new DurableTree(vfs)
    const listed = (await tree.listApps())[0]
    assert.equal(listed?.name, '记账')
    assert.equal(listed?.restorePointAt, undefined)
    assert.deepEqual(listed?.files, {})
    assert.equal(listed?.messages?.length, 0)
    const got = await tree.getApp('app-1')
    assert.equal(got?.files['index.html'], 'huge-body')
    assert.equal(got?.restorePoint, undefined)
  })

  it('does not wipe file bodies when a catalog row is written back', async () => {
    const tree = new DurableTree(new MemoryVfs())
    await tree.putApp({
      id: 'app-1',
      name: '记账',
      description: '',
      files: { 'index.html': 'live' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
    })
    const listed = (await tree.listApps())[0]
    assert.deepEqual(listed?.files, {})
    await tree.putApp({ ...listed!, name: '新名' })
    const got = await tree.getApp('app-1')
    assert.equal(got?.name, '新名')
    assert.equal(got?.files['index.html'], 'live')
    assert.equal(got?.messages[0]?.content, 'hi')
  })

  it('replaces storage in one write', async () => {
    const tree = new DurableTree(new MemoryVfs())
    await tree.applyAppStorageMutation('app-1', {
      method: 'setItem',
      key: 'keep',
      value: '1',
    })
    await tree.applyAppStorageMutation('app-1', {
      method: 'setItem',
      key: 'gone',
      value: 'x',
    })
    await tree.replaceAppStorage('app-1', { keep: '1', added: '2' })
    assert.deepEqual(await tree.getAppStorageSnapshot('app-1'), {
      keep: '1',
      added: '2',
    })
  })
})
