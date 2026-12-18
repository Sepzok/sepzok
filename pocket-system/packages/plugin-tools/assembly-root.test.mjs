import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'

function withEnv(value, fn) {
  const prev = process.env.SEPZOK_ASSEMBLY_ROOT
  if (value == null) delete process.env.SEPZOK_ASSEMBLY_ROOT
  else process.env.SEPZOK_ASSEMBLY_ROOT = value
  try {
    return fn()
  } finally {
    if (prev === undefined) delete process.env.SEPZOK_ASSEMBLY_ROOT
    else process.env.SEPZOK_ASSEMBLY_ROOT = prev
  }
}

test('SEPZOK_ASSEMBLY_ROOT is the only assembly root', () => {
  const parent = mkdtempSync(join(tmpdir(), 'assembly-root-'))
  const open = join(parent, 'open-tree')
  const sibling = join(parent, 'neighbor')
  const marked = join(parent, 'marked')
  mkdirSync(open)
  mkdirSync(join(sibling, 'apple'), { recursive: true })
  writeFileSync(join(sibling, 'apple', 'ROOT'), '')
  mkdirSync(join(marked, 'apple'), { recursive: true })
  writeFileSync(join(marked, 'apple', 'ROOT'), '')
  try {
    withEnv(null, () => {
      assert.equal(resolveAssemblyRoot(open), null)
    })
    withEnv(join(parent, 'missing'), () => {
      assert.throws(() => resolveAssemblyRoot(open), /does not exist/)
    })
    withEnv(open, () => {
      assert.throws(() => resolveAssemblyRoot(open), /apple\/ROOT/)
    })
    withEnv(marked, () => {
      assert.equal(resolveAssemblyRoot(open), marked)
    })
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('commercial catalog loads without a plugins array; plugins come from plugins/', () => {
  const parent = mkdtempSync(join(tmpdir(), 'assembly-catalog-'))
  const asm = join(parent, 'asm')
  const bad = join(parent, 'bad')
  for (const root of [asm, bad]) {
    mkdirSync(join(root, 'apple'), { recursive: true })
    mkdirSync(join(root, 'catalog'), { recursive: true })
    writeFileSync(join(root, 'apple', 'ROOT'), '')
  }
  writeFileSync(join(asm, 'catalog', 'commercial.json'), JSON.stringify({ capabilityPlugin: {} }))
  writeFileSync(join(bad, 'catalog', 'commercial.json'), JSON.stringify([1]))
  try {
    const doc = loadCommercialCatalog(asm)
    assert.deepEqual(doc, { capabilityPlugin: {} })
    assert.throws(() => loadCommercialCatalog(bad), /must be a JSON object/)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})
