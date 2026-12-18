import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  createMemoryProjectBackend,
  setProjectFsBackend,
} from '../../projectFs.ts'
import { createWorkspace } from '../../tools/workspace.ts'
import {
  execProjectAwareGrepFile,
  execProjectAwareWriteFile,
} from './projectTools.ts'

afterEach(() => {
  setProjectFsBackend(null)
})

describe('projectTools', () => {
  it('grep searches project files, not empty light-app map', async () => {
    setProjectFsBackend(
      createMemoryProjectBackend({
        'src/a.ts': 'hello project root\n',
        'readme.md': 'other\n',
      }),
      'demo',
    )
    const workspace = createWorkspace(
      {},
      {
        name: 'demo',
        description: '',
        entry: 'index.html',
        studioMode: 'app',
      },
      { projectRootLabel: 'demo' },
    )
    const result = await execProjectAwareGrepFile(workspace, {
      id: '1',
      name: 'grep_file',
      arguments: JSON.stringify({ pattern: 'project root' }),
    })
    assert.ok(result)
    assert.equal(result.isError, undefined)
    assert.match(result.content, /src\/a\.ts:1:hello project root/)
  })

  it('refuses light-app files when project label set without backend', async () => {
    setProjectFsBackend(null)
    const workspace = createWorkspace(
      { 'index.html': '<p>light</p>' },
      {
        name: 'orphan',
        description: '',
        entry: 'index.html',
        studioMode: 'app',
      },
      { projectRootLabel: 'orphan' },
    )
    const result = await execProjectAwareWriteFile(workspace, {
      id: '2',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'x.ts', contents: 'nope' }),
    })
    assert.ok(result)
    assert.equal(result.isError, true)
    assert.match(result.content, /不能改轻应用正文|还没有选择项目文件夹/)
    assert.equal(workspace.files['x.ts'], undefined)
    assert.equal(workspace.files['index.html'], '<p>light</p>')
  })
})
