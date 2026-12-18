import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { externalImportErrors } from './guards/external-imports.mjs'

function put(root, rel, text) {
  const path = join(root, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

function fixture(fn) {
  const base = mkdtempSync(join(tmpdir(), 'ext-imports-'))
  try {
    const open = join(base, 'open')
    const ext = join(base, 'ext')
    const asm = join(base, 'asm')
    mkdirSync(join(open, 'plugins'), { recursive: true })
    mkdirSync(join(asm, 'plugins'), { recursive: true })
    mkdirSync(ext, { recursive: true })
    writeFileSync(join(ext, 'sepzok-plugins.json'), '{"apiVersion":"1"}')
    return fn({ base, open, ext, asm })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}

function errorsFor(f, { withAssembly = false } = {}) {
  return externalImportErrors({
    openRoot: f.open,
    assemblyRoot: withAssembly ? f.asm : null,
    env: { SEPZOK_PLUGIN_ROOTS: f.ext },
  })
}

test('relative import that leaves the plugin directory is reported with file and line', () => {
  fixture((f) => {
    put(f.ext, 'plugins/bad/plugin.json', '{}')
    put(f.ext, 'plugins/bad/web/index.ts', "// header\nimport { x } from '../../../../secret/x.ts'\nexport { x }\n")
    const errors = errorsFor(f)
    assert.equal(errors.length, 1)
    assert.match(
      errors[0],
      /^bad imports \.\.\/\.\.\/\.\.\/\.\.\/secret\/x\.ts outside its directory \(plugins\/bad\/web\/index\.ts:2\); external plugin code reaches the host through sepzok-plugin-api$/,
    )
  })
})

test('dynamic import and export-from that climb out are reported', () => {
  fixture((f) => {
    put(f.ext, 'plugins/bad/plugin.json', '{}')
    put(f.ext, 'plugins/bad/test/a.test.ts', "export { y } from '../../../host/y'\nconst m = await import('../../../host/z.ts')\n")
    const errors = errorsFor(f)
    assert.equal(errors.length, 2)
    assert.match(errors[0], /plugins\/bad\/test\/a\.test\.ts:1\)/)
    assert.match(errors[1], /plugins\/bad\/test\/a\.test\.ts:2\)/)
  })
})

test('inside-directory relative imports, bare specifiers, and commented-out escapes are not reported', () => {
  fixture((f) => {
    put(f.ext, 'plugins/good/plugin.json', '{}')
    put(f.ext, 'plugins/good/web/index.ts', [
      "import { lib } from './lib/x.ts'",
      "import { helper } from '../test/helper.ts'",
      "import { definePlugin } from 'sepzok-plugin-api'",
      "import assert from 'node:assert/strict'",
      "import React from 'react'",
      "/* import z from '../../../../escape' */",
      "// import w from '../../../../escape2'",
      "export const v = lib + helper",
      '',
    ].join('\n'))
    assert.deepEqual(errorsFor(f), [])
  })
})

test('open-root and assembly-root plugins are not checked', () => {
  fixture((f) => {
    put(f.open, 'plugins/open-one/web/index.ts', "import x from '../../../../outside.ts'\nexport default x\n")
    put(f.asm, 'plugins/asm-one/web/index.ts', "import x from '../../../../outside.ts'\nexport default x\n")
    assert.deepEqual(errorsFor(f, { withAssembly: true }), [])
  })
})
