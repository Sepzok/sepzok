import assert from 'node:assert/strict'
import { createEmptyAppAtRoot } from '../../../scripts/lib/sepzok-data-app-create.mjs'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import { isEmptyStarterApp } from '../studio/emptyStarter.ts'
import { createEmptyAppOnDisk, parseCreateAppCliArgs } from './createAppOnDisk.ts'
import { buildEmptyApp } from './emptyApp.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { nodeDirVfs } from '../../../scripts/lib/node-dir-vfs.mjs'
import { DurableTree } from './tree.ts'
import { readText, writeJsonAtomic, writeText } from './vfs.ts'

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true })
  }
})

function tmp() {
  const dir = mkdtempSync(join(tmpdir(), 'pocket-create-app-'))
  dirs.push(dir)
  return dir
}

describe('parseCreateAppCliArgs', () => {
  it('requires --name', () => {
    const parsed = parseCreateAppCliArgs([])
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.match(parsed.error, /--name/)
  })

  it('accepts --name and --name=', () => {
    assert.deepEqual(parseCreateAppCliArgs(['--name', '番茄钟']), {
      ok: true,
      name: '番茄钟',
    })
    assert.deepEqual(parseCreateAppCliArgs(['--name=Timer']), {
      ok: true,
      name: 'Timer',
    })
  })

  it('rejects --id', () => {
    const parsed = parseCreateAppCliArgs(['--name', '甲', '--id', 'forged'])
    assert.equal(parsed.ok, false)
    if (!parsed.ok) assert.match(parsed.error, /--id/)
  })

  it('rejects empty and oversized names', () => {
    const empty = parseCreateAppCliArgs(['--name', '  '])
    assert.equal(empty.ok, false)
    const long = parseCreateAppCliArgs(['--name', 'x'.repeat(65)])
    assert.equal(long.ok, false)
  })
})

describe('createEmptyAppOnDisk', () => {
  it('registers via putApp so listApps and getApp see the starter', async () => {
    const vfs = new MemoryVfs()
    const created = await createEmptyAppOnDisk(vfs, { name: '番茄钟' })
    const tree = new DurableTree(vfs)
    const listed = await tree.listApps()
    assert.equal(listed.length, 1)
    assert.equal(listed[0]?.id, created.id)
    assert.equal(listed[0]?.name, '番茄钟')
    const opened = await tree.getApp(created.id)
    assert.ok(opened)
    assert.equal(created.filesRel, `apps/${created.id}/files`)
    assert.ok(opened.files['index.html']?.includes('data-pocket-empty-starter'))
    assert.equal(isEmptyStarterApp(opened.files), true)
    const index = JSON.parse(
      new TextDecoder().decode((await vfs.readBytes('index.json'))!),
    ) as {
      apps: { id: string }[]
    }
    assert.equal(index.apps[0]?.id, created.id)
    assert.ok(await vfs.exists(`apps/${created.id}/meta.json`))
    const meta = JSON.parse(
      new TextDecoder().decode(
        (await vfs.readBytes(`apps/${created.id}/meta.json`))!,
      ),
    ) as { packageKey?: string; packageVersion?: string }
    assert.equal(meta.packageKey, `sepzok.user.${created.id}`)
    assert.equal(meta.packageVersion, '1.0.0')
    assert.equal(opened.packageKey, `sepzok.user.${created.id}`)
  })

  it('gives two names two ids', async () => {
    const vfs = new MemoryVfs()
    const zh = await createEmptyAppOnDisk(vfs, { name: '番茄钟' })
    const en = await createEmptyAppOnDisk(vfs, { name: 'Timer' })
    assert.notEqual(zh.id, en.id)
    const tree = new DurableTree(vfs)
    const ids = new Set((await tree.listApps()).map((a) => a.id))
    assert.deepEqual(ids, new Set([zh.id, en.id]))
  })

  it('rejects an empty name and writes nothing', async () => {
    const vfs = new MemoryVfs()
    await assert.rejects(() => createEmptyAppOnDisk(vfs, { name: '   ' }), /名称不能为空/)
    const tree = new DurableTree(vfs)
    assert.deepEqual(await tree.listAppIds(), [])
    assert.equal(await vfs.exists('index.json'), false)
  })

  it('does not list a mkdir-only folder', async () => {
    const vfs = new MemoryVfs()
    await vfs.mkdir('apps/forged/files')
    await writeText(vfs, 'apps/forged/files/index.html', '<p>nope</p>')
    const tree = new DurableTree(vfs)
    assert.deepEqual(await tree.listAppIds(), [])
    assert.equal(await tree.getApp('forged'), undefined)
  })

  it('reloads index so a later putApp does not drop a CLI create', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp(
      buildEmptyApp({ name: '先有', hint: 'h', id: 'keep-me', now: 1 }),
    )
    const created = await createEmptyAppOnDisk(vfs, { name: '后建' })
    await tree.putApp(
      buildEmptyApp({ name: '再写', hint: 'h', id: 'also', now: 3 }),
    )
    const ids = new Set((await tree.listApps()).map((a) => a.id))
    assert.ok(ids.has('keep-me'))
    assert.ok(ids.has(created.id))
    assert.ok(ids.has('also'))
  })

  it('keeps createEmptyApp as an empty starter', () => {
    const app = createEmptyApp('测试应用')
    assert.equal(isEmptyStarterApp(app.files), true)
  })

  it('reads a standalone mjs create as a DurableTree app', async () => {
    const root = tmp()
    const created = createEmptyAppAtRoot(root, { name: '番茄钟' })
    const opened = await new DurableTree(nodeDirVfs(root)).getApp(created.id)
    assert.equal(opened?.name, '番茄钟')
    assert.equal(isEmptyStarterApp(opened!.files), true)
    assert.equal(opened?.packageKey, `sepzok.user.${created.id}`)
  })

  it('writes a disk tree DurableTree can reopen', async () => {
    const root = tmp()
    const created = await createEmptyAppOnDisk(nodeDirVfs(root), { name: '磁盘' })
    assert.ok(existsSync(join(root, created.filesRel, 'index.html')))
    const reopened = new DurableTree(nodeDirVfs(root))
    const opened = await reopened.getApp(created.id)
    assert.equal(opened?.name, '磁盘')
    assert.equal(isEmptyStarterApp(opened!.files), true)
    assert.match(
      readFileSync(join(root, 'index.json'), 'utf8'),
      new RegExp(created.id),
    )
  })

  it('does not let a stale empty starter putApp replace a real disk app', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const created = await createEmptyAppOnDisk(vfs, { name: '弹跳印章' })
    const cached = await tree.getApp(created.id)
    assert.equal(isEmptyStarterApp(cached?.files), true)
    const realHtml = '<html><body><canvas id="stage"></canvas></body></html>'
    await writeText(vfs, `apps/${created.id}/files/index.html`, realHtml)
    await writeText(vfs, `apps/${created.id}/files/main.js`, '/* game */')
    const opened = await tree.getApp(created.id)
    assert.equal(opened?.files['main.js'], '/* game */')
    assert.equal(isEmptyStarterApp(opened?.files), false)
    assert.ok(opened)
    await tree.putApp({
      ...opened,
      name: '弹跳印章',
    })
    const after = await tree.getApp(created.id)
    assert.equal(after?.files?.['index.html'], realHtml)
    assert.equal(after?.files['main.js'], '/* game */')
    assert.equal(isEmptyStarterApp(after?.files), false)
  })

  it('puts disk apps back when index.json only kept the latest save', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const first = await createEmptyAppOnDisk(vfs, { name: '一格待办板' })
    const second = await createEmptyAppOnDisk(vfs, { name: '文档待办速记板' })
    await writeText(
      vfs,
      `apps/${first.id}/meta.json`,
      JSON.stringify({
        id: first.id,
        name: '一格待办板',
        description: '',
        entry: 'index.html',
        createdAt: 1,
        updatedAt: 2,
        role: 'app',
        quickActions: [{ id: 'add-todo', label: '加一条待办' }],
      }),
    )
    await vfs.mkdir(`apps/${first.id}::preview`)
    await vfs.mkdir('apps/forged/files')
    await writeText(vfs, 'apps/forged/files/index.html', '<p>nope</p>')
    await writeJsonAtomic(vfs, 'index.json', {
      apps: [
        {
          id: second.id,
          name: '文档待办速记板',
          updatedAt: 3,
          createdAt: 3,
          role: 'app',
        },
      ],
    })
    const listed = await tree.listApps()
    const ids = new Set(listed.map((row) => row.id))
    assert.equal(ids.has(first.id), true)
    assert.equal(ids.has(second.id), true)
    assert.equal(ids.has('forged'), false)
    assert.equal(
      listed.some((row) => row.id.includes('::')),
      false,
    )
    const callee = listed.find((row) => row.id === first.id)
    assert.equal(callee?.quickActions?.[0]?.id, 'add-todo')
    const persisted = JSON.parse(
      new TextDecoder().decode((await vfs.readBytes('index.json'))!),
    ) as { apps: Array<{ id: string }> }
    assert.equal(
      persisted.apps.some((row) => row.id === first.id),
      true,
    )
  })

  it('listApps and getApp pick up quickActions written after the cache filled', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const callee = await createEmptyAppOnDisk(vfs, { name: '语音速记清单' })
    const cached = await tree.getApp(callee.id)
    assert.equal(cached?.quickActions, undefined)
    const raw = await readText(vfs, `apps/${callee.id}/meta.json`)
    assert.ok(raw)
    const meta = JSON.parse(raw) as { quickActions?: Array<{ id: string; label: string }> }
    meta.quickActions = [{ id: 'add-item', label: '加一条' }]
    await writeText(vfs, `apps/${callee.id}/meta.json`, JSON.stringify(meta))
    const listed = await tree.listApps()
    assert.equal(
      listed.find((row) => row.id === callee.id)?.quickActions?.[0]?.id,
      'add-item',
    )
    const opened = await tree.getApp(callee.id)
    assert.equal(opened?.quickActions?.[0]?.id, 'add-item')
  })
})
