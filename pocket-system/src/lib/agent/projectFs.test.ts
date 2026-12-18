import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  createMemoryProjectBackend,
  normalizeProjectRel,
  projectList,
  projectRead,
  projectRunCommand,
  projectWrite,
  ProjectFsError,
  setProjectFsBackend,
} from './projectFs.ts'

describe('projectFs', () => {
  afterEach(() => {
    setProjectFsBackend(null)
  })

  it('rejects absolute and parent paths', () => {
    assert.throws(() => normalizeProjectRel('/etc/passwd'), ProjectFsError)
    assert.throws(() => normalizeProjectRel('../secret'), ProjectFsError)
    assert.equal(normalizeProjectRel('src/a.ts'), 'src/a.ts')
  })

  it('memory backend read write list and echo command', async () => {
    const backend = createMemoryProjectBackend({ 'readme.md': 'hi' })
    setProjectFsBackend(backend, 'mem')
    assert.deepEqual(await projectList('.'), ['readme.md'])
    await projectWrite('src/a.ts', 'export {}')
    assert.equal(await projectRead('src/a.ts'), 'export {}')
    const run = await projectRunCommand('echo ok')
    assert.equal(run.exitCode, 0)
    assert.match(run.stdout, /ok/)
  })
})
