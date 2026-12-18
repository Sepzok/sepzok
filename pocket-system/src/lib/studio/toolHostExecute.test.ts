import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { FIXTURE_A } from './workspaceCrossing.fixtures.ts'
import { workspaceIndex } from './workspaceCrossing.ts'
import {
  installStudioToolHost,
  isStudioToolHostBoot,
  runToolHostExecute,
  STUDIO_TOOL_HOST_QUERY,
} from './toolHostExecute.ts'

afterEach(() => {
  ;(globalThis as { location?: unknown }).location = { hostname: 'localhost', search: '' }
})

describe('toolHostExecute', () => {
  it('detects leftover ToolHost query but does not boot a second isolate', async () => {
    ;(globalThis as { location: { search: string } }).location = {
      search: `?${STUDIO_TOOL_HOST_QUERY}=1`,
    }
    assert.equal(isStudioToolHostBoot(), true)
    await assert.rejects(() => installStudioToolHost(), /isolate is removed/)
    const main = readFileSync(new URL('../../main.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(main, /toolHostExecute/)
    assert.doesNotMatch(main, /installStudioToolHost/)
  })

  it('rejects a full files map', async () => {
    await assert.rejects(
      () =>
        runToolHostExecute({
          name: 'list_platform_examples',
          arguments: '{}',
          files: { 'index.html': '<p>nope</p>' },
        }),
      /不得传入 files 全文/,
    )
  })

  it('runs TypeScript executeTool for catalog-read with an index only', async () => {
    const result = await runToolHostExecute({
      name: 'list_platform_examples',
      arguments: '{}',
      fileIndex: workspaceIndex({ 'index.html': '<!doctype html><title>t</title>' }).files,
      readFile: () => null,
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    assert.equal(result.isError, false)
    assert.doesNotMatch(result.content, /未知工具/)
    assert.match(result.content, /remind-schedule|平台能力代码参考/)
    assert.equal('files' in result, false)
    assert.deepEqual(result.dirtyPaths, [])
  })

  it('forwards createIdeaHint into executeTool and rejects confirm_layout', async () => {
    const index = workspaceIndex({ 'index.html': '<!doctype html><title>t</title>' }).files
    const denied = await runToolHostExecute({
      name: 'confirm_layout',
      arguments: '{}',
      fileIndex: index,
      readFile: () => null,
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    assert.equal(denied.isError, true)
    assert.match(denied.content, /未知工具/)
    const persist = await runToolHostExecute({
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents: 'localStorage.setItem("k", "1")\n',
      }),
      fileIndex: index,
      readFile: () => null,
      meta: {
        name: 't',
        description: '',
        entry: 'index.html',
        createIdeaHint: { categoryId: 'finance', prefHints: '轻松一点' },
      },
    })
    assert.equal(persist.isError, false, persist.content)
    assert.ok(persist.dirtyPaths.includes('main.js'))
    const src = await import('node:fs').then((fs) =>
      fs.readFileSync(new URL('./toolHostExecute.ts', import.meta.url), 'utf8'),
    )
    assert.match(src, /createIdeaHint: parseCreateIdeaHint/)
    assert.match(src, /invokeActionKeys/)
    assert.match(src, /allowVoxel: typeof row.allowVoxel === 'boolean'/)
    assert.match(src, /excludeGoals/)
    assert.match(src, /historyNotes/)
    assert.doesNotMatch(src, /files: \{ \.\.\.workspace\.files/)
    assert.doesNotMatch(src, /confirm_layout/)
  })

  it('does not treat interact_preview as an unknown tool', async () => {
    const result = await runToolHostExecute({
      name: 'interact_preview',
      arguments: JSON.stringify({ action: 'snapshot' }),
      fileIndex: workspaceIndex({ 'index.html': '<!doctype html><title>t</title>' }).files,
      readFile: () => '<!doctype html><title>t</title>',
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    assert.doesNotMatch(result.content, /未知工具/)
    assert.doesNotMatch(result.content, /预览页还不能完成这个操作/)
    assert.match(
      readFileSync(new URL('./toolHostExecute.ts', import.meta.url), 'utf8'),
      /images\.length \? \{ images \}/,
    )
  })

  it('write_file dirty patch does not echo fixture bodies', async () => {
    const result = await runToolHostExecute({
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'pages/extra.html',
        content: '<p>new</p>',
      }),
      fileIndex: workspaceIndex(FIXTURE_A).files,
      readFile: (path) => FIXTURE_A[path as keyof typeof FIXTURE_A] ?? null,
      meta: { name: 't', description: '', entry: 'index.html' },
    })
    const encoded = JSON.stringify(result)
    assert.ok(!encoded.includes(FIXTURE_A['index.html']))
    assert.ok(!encoded.includes(FIXTURE_A['assets/photo.bin']))
    assert.ok(result.dirtyPaths.includes('pages/extra.html'))
    assert.equal('files' in result, false)
  })
})
