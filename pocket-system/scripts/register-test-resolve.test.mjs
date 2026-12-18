import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cachedTranspiler } from './lib/test-tsx-cache.mjs'

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'sepzok-resolve-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('TSX reuse requires the same file, source, compiler version and transform', (t) => {
  const dir = fixture(t)
  let calls = 0
  const compile = (file, source) => {
    calls++
    if (source === 'invalid') throw new Error('bad source')
    return file + source
  }
  const first = cachedTranspiler(dir, '1', compile)
  assert.equal(first('a', 'one'), 'aone')
  const second = cachedTranspiler(dir, '1', compile)
  assert.equal(second('a', 'one'), 'aone')
  assert.equal(calls, 1)
  assert.equal(second('b', 'one'), 'bone')
  assert.equal(second('a', 'two'), 'atwo')
  assert.throws(() => second('a', 'invalid'), /bad source/)
  assert.equal(cachedTranspiler(dir, '2', compile)('a', 'two'), 'atwo')
  assert.equal(calls, 5)
  assert.equal(cachedTranspiler(dir, '2', () => 'changed')('a', 'two'), 'changed')
})

test('both loaders resolve TS, TSX, raw text and missing imports without assembly', (t) => {
  const dir = fixture(t)
  const entry = join(dir, 'entry.mjs')
  writeFileSync(join(dir, 'value.ts'), 'export const value: number = 7')
  writeFileSync(join(dir, 'text.txt'), 'hello')
  writeFileSync(join(dir, 'empty.css'), 'body {}')
  writeFileSync(entry, `
    import assert from 'node:assert/strict'
    import { value } from './value'
    import { value as alias } from './value.js'
    import text from './text.txt?raw'
    import './empty.css'
    import { view } from './view'
    assert.equal(value, 7)
    assert.equal(alias, value)
    assert.equal(text, 'hello')
    await assert.rejects(import('./missing'), { code: 'ERR_MODULE_NOT_FOUND' })
    console.log(view)
  `)
  const env = { ...process.env, NODE_COMPILE_CACHE: join(dir, 'cache') }
  delete env.SEPZOK_ASSEMBLY_ROOT
  delete env.SEPZOK_HOST_INDEX
  function run(loader, value) {
    writeFileSync(join(dir, 'view.tsx'), `export const view: string = '${value}'`)
    const result = execFileSync(process.execPath, [
      '--import', new URL(loader, import.meta.url).href, '--experimental-strip-types', entry,
    ], { env, encoding: 'utf8' })
    assert.equal(result.trim(), value)
  }
  run('./register-ts-resolve.mjs', 'old')
  run('./register-test-resolve.mjs', 'first')
  run('./register-test-resolve.mjs', 'other')
})

test('plugin writers run alone and a failed group never hides the other results', async () => {
  const { runPluginTests } = await import('./run-plugin-tests.mjs')
  const writers = ['packages/plugin-tools/new.test.mjs', 'packages/plugin-tools/external-plugin-web.test.mjs']
  const readers = ['packages/plugin-api/src/index.test.ts', 'plugins/**/*.test.ts']
  for (const statuses of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const groups = []
    const status = runPluginTests([writers[0], ...readers, writers[1]], (_, args) => {
      const start = args.indexOf('--test') + 1
      groups.push(args.slice(start))
      return { status: statuses[groups.length - 1] }
    })
    assert.equal(status, Math.max(...statuses))
    assert.equal(groups.length, 2)
    assert.match(groups[0][0], /^--test-concurrency=[1-4]$/)
    assert.deepEqual(groups[0].slice(1), readers)
    assert.deepEqual(groups[1], ['--test-concurrency=1', ...writers])
  }
})

test('plugin test processes see separate temporary roots and clean them up', (t) => {
  const dir = fixture(t)
  const files = ['one', 'two'].map((name) => {
    const file = join(dir, name + '.test.mjs')
    writeFileSync(file, `
      import { writeFileSync } from 'node:fs'
      import { tmpdir } from 'node:os'
      writeFileSync(import.meta.filename + '.out', tmpdir())
    `)
    return file
  })
  const env = { ...process.env }
  delete env.NODE_TEST_CONTEXT
  execFileSync(process.execPath, ['scripts/run-plugin-tests.mjs', ...files], { env })
  const roots = files.map((file) => readFileSync(file + '.out', 'utf8'))
  assert.notEqual(roots[0], roots[1])
  for (const root of roots) assert.equal(existsSync(root), false)
})
