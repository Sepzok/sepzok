import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { hostUnitIndex } from './catalog.mjs'
import { selectUnits } from './host-bundle-index.mjs'

// Fixture helpers. Every call passes `env: {}` so a developer's SEPZOK_PLUGIN_ROOTS never leaks in.
function write(path, text) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}

function manifest(dir, id, extra = {}) {
  write(join(dir, 'plugin.json'), `${JSON.stringify({ id, apiVersion: '1', provides: [], distribution: 'open', ...extra }, null, 2)}\n`)
}

/** Open root with plugins a and b, one kernel unit k1, and an order pin. */
function makeOpenRoot() {
  const dir = mkdtempSync(join(tmpdir(), 'host-unit-open-'))
  manifest(join(dir, 'plugins/a'), 'a')
  write(join(dir, 'plugins/a/web/host-units/u-a.ts'), 'export {}\n')
  write(join(dir, 'plugins/a/web/host-units/u-z.ts'), 'export {}\n')
  manifest(join(dir, 'plugins/b'), 'b')
  write(join(dir, 'plugins/b/web/host-units/u-b.ts'), 'export {}\n')
  write(join(dir, 'src/lib/capability/kernel-host-units/k1.ts'), 'export {}\n')
  write(join(dir, 'src/lib/capability/hostPlugins.order.json'), '["u-b"]\n')
  return dir
}

function withRoot(fn) {
  const dir = makeOpenRoot()
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('the same unit file in the kernel and a plugin directory throws with both paths', () => {
  withRoot((openRoot) => {
    const kernelFile = join(openRoot, 'src/lib/capability/kernel-host-units/u-a.ts')
    write(kernelFile, 'export {}\n')
    let message = ''
    try {
      hostUnitIndex({ openRoot, assemblyRoot: null, env: {} })
    } catch (err) {
      message = String(err.message)
    }
    assert.match(message, /host unit u-a is declared in two places/)
    assert.ok(message.includes(kernelFile), message)
    assert.ok(message.includes(join(openRoot, 'plugins/a/web/host-units/u-a.ts')), message)
  })
})

test('the same unit file in two plugin directories throws with both paths', () => {
  withRoot((openRoot) => {
    const copy = join(openRoot, 'plugins/b/web/host-units/u-a.ts')
    write(copy, 'export {}\n')
    let message = ''
    try {
      hostUnitIndex({ openRoot, assemblyRoot: null, env: {} })
    } catch (err) {
      message = String(err.message)
    }
    assert.match(message, /host unit u-a is declared in two places/)
    assert.ok(message.includes(join(openRoot, 'plugins/a/web/host-units/u-a.ts')), message)
    assert.ok(message.includes(copy), message)
  })
})

test('enablesHostUnits must be an array of strings', () => {
  withRoot((openRoot) => {
    manifest(join(openRoot, 'plugins/c'), 'c', { enablesHostUnits: 'u-a' })
    assert.throws(
      () => hostUnitIndex({ openRoot, assemblyRoot: null, env: {} }),
      /c enablesHostUnits must be an array of unit ids/,
    )
  })
})

test('enablesHostUnits naming a unit with no file throws', () => {
  withRoot((openRoot) => {
    manifest(join(openRoot, 'plugins/c'), 'c', { enablesHostUnits: ['no-such-unit'] })
    assert.throws(
      () => hostUnitIndex({ openRoot, assemblyRoot: null, env: {} }),
      /c enablesHostUnits names no-such-unit, which has no host unit file/,
    )
  })
})

test('enablesHostUnits naming a kernel unit throws', () => {
  withRoot((openRoot) => {
    manifest(join(openRoot, 'plugins/c'), 'c', { enablesHostUnits: ['k1'] })
    assert.throws(
      () => hostUnitIndex({ openRoot, assemblyRoot: null, env: {} }),
      /c enablesHostUnits names kernel unit k1/,
    )
  })
})

test('enablesHostUnits adds a second owner from another plugin directory, sorted', () => {
  withRoot((openRoot) => {
    // u-a lives in plugin a's directory; plugin b enables it without owning the file.
    manifest(join(openRoot, 'plugins/b'), 'b', { enablesHostUnits: ['u-a'] })
    const index = hostUnitIndex({ openRoot, assemblyRoot: null, env: {} })
    assert.deepEqual(index.owners['u-a'], ['a', 'b'])
    assert.deepEqual(index.owners['u-b'], ['b'])
  })
})

test('unlisted units follow the order pin, then sort by owner plugin and unit id', () => {
  withRoot((openRoot) => {
    const index = hostUnitIndex({ openRoot, assemblyRoot: null, env: {} })
    // byId holds every wired unit; the order pin lists only u-b.
    const byId = new Map(['u-a', 'u-z', 'u-b', 'k1'].map((id) => [id, { id }]))
    const first = selectUnits(['u-b'], null, byId, index).units.map((unit) => unit.id)
    const second = selectUnits(['u-b'], null, byId, index).units.map((unit) => unit.id)
    // Listed first. Then kernel (no owner, sorts as ''), then plugin a's units by id.
    assert.deepEqual(first, ['u-b', 'k1', 'u-a', 'u-z'])
    assert.deepEqual(second, first)
  })
})

test('a unit in an external root is owned by that external plugin', () => {
  withRoot((openRoot) => {
    const ext = mkdtempSync(join(tmpdir(), 'host-unit-ext-'))
    try {
      write(join(ext, 'sepzok-plugins.json'), '{"apiVersion":"1","name":"ext"}\n')
      manifest(join(ext, 'plugins/ext-p'), 'ext-p')
      write(join(ext, 'plugins/ext-p/web/host-units/u-ext.ts'), 'export {}\n')
      const index = hostUnitIndex({ openRoot, assemblyRoot: null, env: { SEPZOK_PLUGIN_ROOTS: ext } })
      assert.deepEqual(index.owners['u-ext'], ['ext-p'])
    } finally {
      rmSync(ext, { recursive: true, force: true })
    }
  })
})
