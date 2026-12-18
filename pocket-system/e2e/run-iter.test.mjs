import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { parseIterArgs, assertHasOnly, buildRunArgv } = require('./run-iter-lib.js')

describe('e2e:iter args', () => {
  it('rejects missing --only', () => {
    const parsed = parseIterArgs(['--locale', 'en'])
    assert.throws(() => assertHasOnly(parsed), /requires --only/)
    assert.throws(() => buildRunArgv(parsed), /requires --only/)
  })

  it('rejects empty --only', () => {
    const parsed = parseIterArgs(['--only', ''])
    assert.throws(() => buildRunArgv(parsed), /requires --only/)
  })

  it('defaults mode fast and locale zh-CN', () => {
    const argv = buildRunArgv(parseIterArgs(['--only', 'create-expense']))
    assert.deepEqual(argv, [
      '--mode',
      'fast',
      '--locale',
      'zh-CN',
      '--only',
      'create-expense',
    ])
  })

  it('passes through locale, mode, and multi-only', () => {
    const argv = buildRunArgv(
      parseIterArgs([
        '--only',
        'create-expense,home-inuse',
        '--locale',
        'en',
        '--mode',
        'fast',
      ]),
    )
    assert.deepEqual(argv, [
      '--mode',
      'fast',
      '--locale',
      'en',
      '--only',
      'create-expense,home-inuse',
    ])
  })

  it('records --preflight without forwarding it to run.mjs', () => {
    const parsed = parseIterArgs([
      '--preflight',
      '--only',
      'create-expense',
    ])
    assert.equal(parsed.preflight, true)
    const argv = buildRunArgv(parsed)
    assert.ok(!argv.includes('--preflight'))
    assert.deepEqual(argv, [
      '--mode',
      'fast',
      '--locale',
      'zh-CN',
      '--only',
      'create-expense',
    ])
  })
})
