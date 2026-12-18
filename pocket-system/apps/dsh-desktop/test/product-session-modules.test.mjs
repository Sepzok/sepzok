import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  dedupeModuleDirsById,
  discoverSiblingModuleDirs,
  resolveProductSessionModules,
} from '../scripts/resolve-product-session-modules.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = path.resolve(root, '../..')
const siblingsRoot = path.resolve(repoRoot, '..')

test('dedupeModuleDirsById keeps first dir per module id, skips later duplicate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-mod-dedupe-'))
  try {
    const first = path.join(tmp, 'first-clone')
    const second = path.join(tmp, 'second-clone')
    fs.mkdirSync(first, { recursive: true })
    fs.mkdirSync(second, { recursive: true })
    const manifest = { id: 'dup_test_mod', title: 'Dup', depends: ['base'] }
    fs.writeFileSync(path.join(first, 'module.json'), JSON.stringify(manifest))
    fs.writeFileSync(path.join(second, 'module.json'), JSON.stringify(manifest))
    const skips = []
    const out = dedupeModuleDirsById([first, second], {
      onSkip(id, kept, skipped) {
        skips.push({ id, kept, skipped })
      },
    })
    assert.deepEqual(out, [path.resolve(first)])
    assert.equal(skips.length, 1)
    assert.equal(skips[0].id, 'dup_test_mod')
    assert.equal(skips[0].kept, path.resolve(first))
    assert.equal(skips[0].skipped, path.resolve(second))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('discoverSiblingModuleDirs finds dirs with root module.json only', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-mod-discover-'))
  try {
    fs.mkdirSync(path.join(tmp, 'with-mod'))
    fs.writeFileSync(
      path.join(tmp, 'with-mod', 'module.json'),
      JSON.stringify({ id: 'tmp_mod', title: 't', depends: ['base'] }),
    )
    fs.mkdirSync(path.join(tmp, 'cordis-only'))
    fs.writeFileSync(path.join(tmp, 'cordis-only', 'package.json'), '{}')
    fs.mkdirSync(path.join(tmp, '.hidden'))
    fs.writeFileSync(
      path.join(tmp, '.hidden', 'module.json'),
      JSON.stringify({ id: 'hidden', title: 'h', depends: ['base'] }),
    )
    const found = discoverSiblingModuleDirs(tmp)
    assert.deepEqual(
      found.map((p) => path.basename(p)),
      ['with-mod'],
    )
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('resolve includes sepzok and every sibling module.json on this machine', () => {
  const mods = resolveProductSessionModules({ envModules: '' })
  const sepzok = path.join(root, 'modules', 'sepzok')
  assert.ok(mods.includes(path.resolve(sepzok)), 'sepzok in-tree')

  const expectedSiblings = ['dsh-joint-products', 'dsh-flowdoc']
  for (const name of expectedSiblings) {
    const dir = path.join(siblingsRoot, name)
    if (!fs.existsSync(path.join(dir, 'module.json'))) {
      assert.fail(`本机应有产品模块仓 ${dir}`)
    }
    assert.ok(
      mods.includes(path.resolve(dir)),
      `${name} must be auto-discovered into MODULES`,
    )
  }

  // Mechanism: any sibling with module.json is in the set (no hand allowlist).
  for (const dir of discoverSiblingModuleDirs(siblingsRoot)) {
    assert.ok(mods.includes(dir), `discovered ${dir} missing from resolve`)
  }
})

test('start scripts only use resolver (no ad-hoc sibling path append)', () => {
  const startData = fs.readFileSync(
    path.join(root, 'scripts', 'start-session-data.mjs'),
    'utf8',
  )
  const start = fs.readFileSync(path.join(root, 'scripts', 'start.mjs'), 'utf8')
  assert.match(startData, /productSessionModulesCsv/)
  assert.match(start, /productSessionModulesCsv/)
  assert.doesNotMatch(startData, /path\.resolve\(repoRoot,\s*'\.\.\/dsh-flowdoc'\)/)
  assert.doesNotMatch(start, /path\.resolve\(repoRoot,\s*'\.\.\/dsh-joint-products'\)/)
})
