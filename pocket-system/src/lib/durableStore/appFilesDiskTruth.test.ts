import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DurableTree } from './tree.ts'
import { MemoryVfs } from './memoryVfs.ts'
import { readText, writeText } from './vfs.ts'

describe('app file bodies: disk truth', () => {
  it('getApp returns disk files even when the cache held stale bodies', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'piano-1',
      name: '钢琴',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      files: {
        'index.html': '<html></html>',
        'main.js': 'v1',
      },
      messages: [],
    })
    await writeText(vfs, 'apps/piano-1/files/main.js', 'v1-external')
    await writeText(vfs, 'apps/piano-1/files/drum-kit.js', 'export const kit = 1')
    const got = await tree.getApp('piano-1')
    assert.equal(got?.files['main.js'], 'v1-external')
    assert.equal(got?.files['drum-kit.js'], 'export const kit = 1')
  })

  it('touchAppOpen does not rewrite files or chat', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'piano-2',
      name: '钢琴',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      files: { 'index.html': '<p>a</p>', 'main.js': 'v1' },
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'hello',
          createdAt: 1,
        },
      ],
    })
    await writeText(vfs, 'apps/piano-2/files/main.js', 'disk-edit')
    await writeText(vfs, 'apps/piano-2/files/drum-kit.js', 'kit')
    await tree.touchAppOpen('piano-2', 99)
    assert.equal(await readText(vfs, 'apps/piano-2/files/main.js'), 'disk-edit')
    assert.equal(await readText(vfs, 'apps/piano-2/files/drum-kit.js'), 'kit')
    const chat = await readText(vfs, 'apps/piano-2/chat.jsonl')
    assert.match(chat || '', /hello/)
    const got = await tree.getApp('piano-2')
    assert.equal(got?.lastOpenedAt, 99)
    assert.equal(got?.openCount, 1)
    assert.equal(got?.updatedAt, 1)
    assert.equal(got?.files['main.js'], 'disk-edit')
    assert.equal(got?.files['drum-kit.js'], 'kit')
  })

  it('putApp full replace deletes disk keys absent from incoming', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    await tree.putApp({
      id: 'piano-3',
      name: '钢琴',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      files: {
        'index.html': '<html></html>',
        'main.js': 'v1',
        'gone.js': 'x',
      },
      messages: [],
    })
    await tree.putApp({
      id: 'piano-3',
      name: '钢琴',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      files: {
        'index.html': '<html></html>',
        'main.js': 'v2',
      },
      messages: [],
    })
    assert.equal(await readText(vfs, 'apps/piano-3/files/main.js'), 'v2')
    assert.equal(await readText(vfs, 'apps/piano-3/files/gone.js'), null)
  })

  it('putApp with usable createPlan stamps plans/1.md so a code-only replace cannot drop it', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const createPlan = {
      goal: '',
      items: [
        { id: 'i1', label: '加一笔', status: 'todo' as const },
        { id: 'i2', label: '看合计', status: 'todo' as const },
      ],
      revision: 1,
      updatedAt: 10,
      name: '记花销',
      edition: 1,
    }
    await tree.putApp({
      id: 'expense-1',
      name: '记花销',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app',
      createPlan,
      files: {
        'index.html': '<html></html>',
        'plans/1.md': '- [ ] 加一笔\n- [ ] 看合计\n',
      },
      messages: [],
    })
    await tree.putApp({
      id: 'expense-1',
      name: '记花销',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 2,
      role: 'app',
      createPlan,
      files: {
        'index.html': '<html id=amount></html>',
        'main.js': '1',
      },
      messages: [],
    })
    const task = await readText(vfs, 'apps/expense-1/files/plans/1.md')
    assert.match(task || '', /加一笔/)
    assert.match(task || '', /看合计/)
    assert.equal(await readText(vfs, 'apps/expense-1/files/main.js'), '1')
  })

  it('overlapping putApp keeps app files a plan-only write would otherwise delete', async () => {
    const vfs = new MemoryVfs()
    const tree = new DurableTree(vfs)
    const id = 'expense-race'
    const origList = vfs.list.bind(vfs)
    let active = 0
    let maxActive = 0
    vfs.list = async (dir: string) => {
      if (dir.endsWith('/files') || dir.endsWith('files')) {
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 20))
        active -= 1
      }
      return origList(dir)
    }
    const base = {
      id,
      name: '记花销',
      description: '',
      entry: 'index.html',
      createdAt: 1,
      updatedAt: 1,
      role: 'app' as const,
      messages: [],
    }
    await Promise.all([
      tree.putApp({
        ...base,
        updatedAt: 2,
        files: {
          'index.html': '<h1>记花销</h1><p id="sum"></p>',
          'styles.css': 'body{}',
          'main.js': 'pocket.expense.v1',
        },
      }),
      tree.putApp({
        ...base,
        updatedAt: 3,
        files: {
          'plans/1.md': '- [ ] 加一笔\n- [ ] 看合计\n',
          'plan.md': '# 记花销\n',
        },
      }),
    ])
    assert.equal(maxActive, 1)
    const got = await tree.getApp(id)
    assert.equal(got?.files['index.html'], '<h1>记花销</h1><p id="sum"></p>')
    assert.equal(got?.files['main.js'], 'pocket.expense.v1')
    assert.equal(got?.files['styles.css'], 'body{}')
  })
})
