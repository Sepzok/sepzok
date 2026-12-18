import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  codeBodiesToFlushOntoDisk,
  mergeDiskAndLiveWorkingSet,
  mergeDirtyFileMap,
  resolveRunFiles,
  toolDirtyPatch,
  workspaceFileDiff,
} from './dirtyWorkspace.ts'

describe('toolDirtyPatch', () => {
  it('emits only the written path', () => {
    const files = {
      'index.html': '<p>keep</p>',
      'notes.js': 'const n = 1\n',
    }
    const patch = toolDirtyPatch(
      'write_file',
      JSON.stringify({ path: 'notes.js', content: 'const n = 1\n' }),
      files,
    )
    assert.deepEqual(patch.files, { 'notes.js': 'const n = 1\n' })
    assert.equal(patch.deletedPaths, undefined)
    assert.equal(patch.files && 'index.html' in patch.files, false)
  })

  it('emits delete as deletedPaths without other files', () => {
    const patch = toolDirtyPatch(
      'delete_file',
      JSON.stringify({ path: 'gone.js' }),
      { 'index.html': '<p>keep</p>' },
    )
    assert.deepEqual(patch.deletedPaths, ['gone.js'])
    assert.equal(patch.files, undefined)
  })

  it('omits files on error and on read_file', () => {
    const files = { 'index.html': '<p>keep</p>', 'a.js': 'x' }
    assert.deepEqual(
      toolDirtyPatch(
        'write_file',
        JSON.stringify({ path: 'a.js', content: 'x' }),
        files,
        true,
      ),
      {},
    )
    assert.deepEqual(
      toolDirtyPatch('read_file', JSON.stringify({ path: 'index.html' }), files),
      {},
    )
  })
})

describe('workspaceFileDiff', () => {
  it('emits only changed and deleted paths', () => {
    const before = {
      'index.html': '<p>keep</p>',
      'lib/kit.js': 'old',
      'gone.js': 'x',
    }
    const after = {
      'index.html': '<p>keep</p>',
      'lib/kit.js': 'new',
      'assets/icon.png': 'data:image/png;base64,xx',
    }
    assert.deepEqual(workspaceFileDiff(before, after), {
      files: {
        'lib/kit.js': 'new',
        'assets/icon.png': 'data:image/png;base64,xx',
      },
      deletedPaths: ['gone.js'],
    })
  })
})

describe('mergeDirtyFileMap / resolveRunFiles', () => {
  it('merges dirty writes and deletes without replacing the tree', () => {
    const current = { 'a.js': 'a', 'b.js': 'b' }
    const merged = mergeDirtyFileMap(current, {
      files: { 'a.js': 'A' },
      deletedPaths: ['b.js'],
    })
    assert.deepEqual(merged, { 'a.js': 'A' })
    assert.deepEqual(current, { 'a.js': 'a', 'b.js': 'b' })
  })

  it('keeps live files when the run result omits the tree, and uses resultFiles as authoritative when present', () => {
    const current = { 'a.js': 'a', 'b.js': 'b', 'deleted.css': 'old' }
    const live = { 'a.js': 'A', 'b.js': 'b', 'deleted.css': 'old' }
    assert.deepEqual(resolveRunFiles(current, live, {}), live)
    assert.deepEqual(resolveRunFiles(current, live, undefined), live)
    // Authoritative resultFiles must not resurrect files deleted during the run.
    assert.deepEqual(resolveRunFiles(current, live, { 'a.js': 'Z', 'b.js': 'b' }), {
      'a.js': 'Z',
      'b.js': 'b',
    })
  })

  it('native end treats disk as source of truth and does not let stale live overwrite edits or resurrect deletes', () => {
    const disk = {
      'index.html': '<style>:root{--accent:#e07a3c}</style><h1>你好</h1>',
      'main.js': 'console.log(1)',
    }
    const staleLive = {
      'index.html': '<link rel="stylesheet" href="./styles.css"><h1>你好</h1>',
      'styles.css': ':root{--accent:#0284c7}',
      'main.js': 'console.log(1)',
    }
    assert.deepEqual(mergeDiskAndLiveWorkingSet(disk, staleLive), disk)
    assert.equal('styles.css' in mergeDiskAndLiveWorkingSet(disk, staleLive), false)
    assert.deepEqual(mergeDiskAndLiveWorkingSet(disk, null), disk)
    assert.deepEqual(mergeDiskAndLiveWorkingSet({}, staleLive), staleLive)
  })

  it('native end keeps a written page when live is still the blank starter', () => {
    const disk = {
      'index.html': '<main id="app"><h1>记花销</h1><p id="total">合计</p></main>',
      'main.js': 'window.pocket = { expense: "v1" }',
    }
    const live = {
      'index.html':
        '<main id="app" data-pocket-empty-starter="1"><h1>未命名应用</h1><p>hint</p></main>',
      'main.js': "console.log('Sepzok app ready')",
    }
    const merged = mergeDiskAndLiveWorkingSet(disk, live)
    assert.match(merged['index.html'] || '', /记花销/)
    assert.match(merged['main.js'] || '', /expense/)
  })
})

describe('codeBodiesToFlushOntoDisk', () => {
  it('never overwrites or resurrects code files when disk already has code', () => {
    const disk = {
      'index.html': '<style>:root{--accent:#e07a3c}</style><h1>你好</h1>',
      'main.js': 'const v = 2',
      'plans/1.md': '# plan',
    }
    const staleLive = {
      'index.html': '<link rel="stylesheet" href="./styles.css"><h1>你好</h1>',
      'styles.css': ':root{--accent:#0284c7}',
      'main.js': 'const v = 1',
      'plans/2.md': '# edition 2',
    }
    assert.deepEqual(codeBodiesToFlushOntoDisk(disk, staleLive), {})
  })

  it('seeds non-plan code bodies only when disk has no code files yet', () => {
    const diskWithOnlyPlan = {
      'plans/1.md': '# plan',
    }
    const live = {
      'index.html': '<p>initial</p>',
      'main.js': 'const v = 1',
      'plans/1.md': '# plan',
    }
    assert.deepEqual(codeBodiesToFlushOntoDisk(diskWithOnlyPlan, live), {
      'index.html': '<p>initial</p>',
      'main.js': 'const v = 1',
    })
  })
})
