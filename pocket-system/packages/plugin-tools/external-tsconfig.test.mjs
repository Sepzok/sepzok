import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { externalTsconfigDocument, writeExternalTsconfig, EXTERNAL_TSCONFIG } from './external-tsconfig.mjs'

function makeOpen(parent) {
  const open = join(parent, 'open')
  mkdirSync(open, { recursive: true })
  writeFileSync(join(open, 'package.json'), '{"name":"open"}')
  writeFileSync(join(open, 'tsconfig.app.json'), '{"compilerOptions":{},"include":["src"]}')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  return open
}

test('without external roots the include is src and this checkout plugins only', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-tsc-'))
  try {
    const open = makeOpen(parent)
    const doc = externalTsconfigDocument(open, { assemblyRoot: null, env: {} })
    assert.deepEqual(doc, { extends: './tsconfig.app.json', include: ['src', 'plugins/*/web/**/*.ts'], exclude: [] })
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('external roots add their plugin web globs and the file is written beside tsconfig.app.json', () => {
  const parent = mkdtempSync(join(tmpdir(), 'ext-tsc-'))
  const extParent = mkdtempSync(join(tmpdir(), 'ext-tsc-root-'))
  try {
    const open = makeOpen(parent)
    const ext = join(extParent, 'ext')
    mkdirSync(join(ext, 'plugins'), { recursive: true })
    writeFileSync(join(ext, 'sepzok-plugins.json'), '{"apiVersion":"1","name":"ext"}')
    const doc = externalTsconfigDocument(open, { assemblyRoot: null, env: { SEPZOK_PLUGIN_ROOTS: ext } })
    assert.deepEqual(doc.include, ['src', 'plugins/*/web/**/*.ts', `${ext}/plugins/*/web/**/*.ts`])
    assert.deepEqual(doc.exclude, [`${ext}/plugins/*/**/*.test.ts`, `${ext}/plugins/*/test/**`])
    const path = writeExternalTsconfig(open, { assemblyRoot: null, env: { SEPZOK_PLUGIN_ROOTS: ext } })
    assert.equal(path, join(open, EXTERNAL_TSCONFIG))
    assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), doc)
  } finally {
    rmSync(parent, { recursive: true, force: true })
    rmSync(extParent, { recursive: true, force: true })
  }
})
