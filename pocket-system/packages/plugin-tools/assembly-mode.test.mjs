import assert from 'node:assert/strict'
import test from 'node:test'
import {
  OPEN_ONLY_SKIP_REASON,
  assemblyRootFromEnv,
  itAssembledFrom,
} from './assembly-mode.mjs'

test('commercial cases skip only when SEPZOK_ASSEMBLY_ROOT is unset', () => {
  const prev = process.env.SEPZOK_ASSEMBLY_ROOT
  try {
    delete process.env.SEPZOK_ASSEMBLY_ROOT
    assert.equal(assemblyRootFromEnv(), null)
    assert.equal(OPEN_ONLY_SKIP_REASON, 'open-only mode: no assembly root')
    const calls = []
    const fake = (name, options, fn) => {
      calls.push([name, options, typeof fn])
    }
    const skipped = itAssembledFrom(fake)
    const fn = () => {}
    skipped('commercial case', fn)
    assert.deepEqual(calls, [
      ['commercial case', { skip: 'open-only mode: no assembly root' }, 'function'],
    ])
    process.env.SEPZOK_ASSEMBLY_ROOT = '   '
    assert.equal(assemblyRootFromEnv(), null)
    process.env.SEPZOK_ASSEMBLY_ROOT = '/assembly'
    assert.equal(assemblyRootFromEnv(), '/assembly')
    assert.equal(itAssembledFrom(fake), fake)
  } finally {
    if (prev == null) delete process.env.SEPZOK_ASSEMBLY_ROOT
    else process.env.SEPZOK_ASSEMBLY_ROOT = prev
  }
})
