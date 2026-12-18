import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  getApp,
  hydrateListedApp,
  listApps,
  putApp,
  resetRestorePointPeelForTests,
} from '../db.ts'
import {
  bootMemoryTreeForTests,
  installDurableTestVfs,
  resetDurableRuntime,
} from './runtime.ts'

afterEach(() => {
  resetRestorePointPeelForTests()
  installDurableTestVfs(null)
  resetDurableRuntime()
})

describe('listApps catalog', () => {
  it('omits file bodies and restore fields; getApp loads them on demand', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'app-1',
      name: '记账',
      description: '',
      files: { 'index.html': 'v2' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      restorePoint: {
        createdAt: 50,
        entry: 'index.html',
        files: { 'index.html': 'v1' },
        appStorage: {},
      },
    })
    const listed = (await listApps())[0]
    assert.equal(listed?.name, '记账')
    assert.deepEqual(listed?.files, {})
    assert.deepEqual(listed?.messages, [])
    assert.equal(listed?.conversation?.preview, 'hi')
    assert.equal(listed?.restorePoint, undefined)
    assert.equal(listed?.restorePointAt, undefined)
    const opened = await getApp('app-1')
    assert.equal(opened?.files['index.html'], 'v2')
    assert.equal(opened?.restorePoint, undefined)
    const withPoint = await getApp('app-1', { restorePoint: true })
    assert.equal(withPoint?.restorePoint?.files['index.html'], 'v1')
    await putApp({ ...opened!, name: '新名' })
    const afterSave = await getApp('app-1', { restorePoint: true })
    assert.equal(afterSave?.name, '新名')
    assert.equal(afterSave?.restorePoint?.files['index.html'], 'v1')
    const listedAgain = (await listApps())[0]
    await putApp({ ...listedAgain!, name: '目录写回' })
    const hydrated = await hydrateListedApp(listedAgain!)
    assert.equal(hydrated?.name, '目录写回')
    assert.equal(hydrated?.files['index.html'], 'v2')
  })

  it('strips createPlan from catalog rows but write-back keeps the usable plan', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'plan-app',
      name: '记花销',
      description: '',
      files: { 'index.html': '<p>ok</p>' },
      entry: 'index.html',
      messages: [{ id: 'm1', role: 'user', content: 'hi', createdAt: 1 }],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      createPlan: {
        goal: '',
        name: '记花销',
        items: [
          { id: 'a', label: '记下金额', status: 'todo' },
          { id: 'b', label: '看本月合计', status: 'todo' },
        ],
        revision: 1,
        updatedAt: 2,
      },
    })
    const listed = (await listApps())[0]
    assert.equal(listed?.createPlan, undefined)
    await putApp({ ...listed!, name: '记花销改' })
    const opened = await getApp('plan-app')
    assert.equal(opened?.name, '记花销改')
    assert.equal(opened?.createPlan?.items?.[0]?.label, '记下金额')
  })

  it('lists many apps via batch listAppMetas without dropping rows', async () => {
    await bootMemoryTreeForTests()
    for (let i = 0; i < 40; i += 1) {
      await putApp({
        id: `bulk-${i}`,
        name: `应用${i}`,
        description: '',
        files: { 'index.html': '<p>x</p>' },
        entry: 'index.html',
        messages: [],
        createdAt: i,
        updatedAt: i,
        role: 'app',
        conversation: { preview: `预览${i}`, at: i },
      })
    }
    const listed = await listApps()
    assert.equal(listed.length, 40)
    assert.ok(listed.every((row) => row.files && Object.keys(row.files).length === 0))
    assert.ok(listed.some((row) => row.conversation?.preview === '预览0'))
  })

  it('lists 100 apps within memory-vfs scale budget and keeps rows slim', async () => {
    await bootMemoryTreeForTests()
    const n = 100
    for (let i = 0; i < n; i += 1) {
      await putApp({
        id: `scale-${i}`,
        name: `规模应用${i}`,
        description: 'x'.repeat(200),
        files: { 'index.html': '<p>body</p>', 'app.js': '/* fat */'.repeat(40) },
        entry: 'index.html',
        messages: [],
        createdAt: i,
        updatedAt: i,
        role: 'app',
        createPlan: {
          goal: '规模测试',
          items: [{ id: 'a', label: '做成可玩的第一版', status: 'todo' }],
          revision: 1,
          updatedAt: i,
        },
        conversation: { preview: `预览${i}`, at: i },
      })
    }
    const t0 = performance.now()
    const listed = await listApps()
    const ms = performance.now() - t0
    assert.equal(listed.length, n)
    assert.ok(ms < 400, `listApps ${Math.round(ms)}ms exceeds 400ms memory budget`)
    assert.ok(listed.every((row) => Object.keys(row.files || {}).length === 0))
    assert.ok(listed.every((row) => row.createPlan == null))
  })

  it('catalog write-back keeps quickActions that a list stub omitted', async () => {
    await bootMemoryTreeForTests()
    await putApp({
      id: 'cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
      name: '语音速记清单',
      description: '',
      files: { 'index.html': '<p>ok</p>' },
      entry: 'index.html',
      messages: [],
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      quickActions: [{ id: 'add-item', label: '加一条' }],
    })
    const listed = (await listApps())[0]
    assert.equal(listed?.quickActions?.[0]?.id, 'add-item')
    const stub = { ...listed! }
    delete stub.quickActions
    await putApp({ ...stub, lastOpenedAt: 9 })
    const opened = await getApp('cee9df54-7c94-4540-a7ca-6142f6b0dc9a')
    assert.equal(opened?.quickActions?.[0]?.id, 'add-item')
    assert.equal(opened?.files['index.html'], '<p>ok</p>')
  })
})
