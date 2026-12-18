import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import {
  bridgeRoleErrors,
  collectBridgeRoles,
  EXTRA_BRIDGE_FILE,
  externalBridgeRoleTables,
  renderBridgeRolesTs,
  writeExternalBridgeRoles,
} from './bridge-roles.mjs'

function writePlugin(dir, id, extra = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'plugin.json'),
    JSON.stringify({ apiVersion: '1', id, distribution: 'open', provides: [], ...extra }),
  )
}

function writeChannel(dir, name, row) {
  mkdirSync(join(dir, 'channels'), { recursive: true })
  writeFileSync(join(dir, 'channels', `${name}.json`), JSON.stringify(row))
}

/**
 * Open tree: alpha carries a bridge role and sits in one open channel.
 * It lives in its own temp parent so sibling discovery sees nothing but this tree.
 */
function makeOpen() {
  const base = mkdtempSync(join(tmpdir(), 'ext-bridge-base-'))
  const open = join(base, 'open')
  mkdirSync(open)
  writeFileSync(join(open, 'package.json'), '{"name":"open"}')
  writePlugin(join(open, 'plugins/alpha'), 'alpha', { bridgeRole: 'alpha-bridge' })
  writeChannel(open, 'open-one', { id: 'open-one', distribution: 'open', plugins: ['alpha'] })
  return open
}

/** External root, in its own temp directory so it is never a sibling of the open tree. */
function makeExternal(channels, plugins = {}) {
  const ext = mkdtempSync(join(tmpdir(), 'ext-bridge-root-'))
  writeFileSync(join(ext, 'sepzok-plugins.json'), '{"apiVersion":"1"}')
  for (const [id, extra] of Object.entries(plugins)) writePlugin(join(ext, 'plugins', id), id, extra)
  for (const [name, row] of Object.entries(channels)) writeChannel(ext, name, row)
  return ext
}

function withExternalRoots(paths, fn) {
  const prev = process.env.SEPZOK_PLUGIN_ROOTS
  process.env.SEPZOK_PLUGIN_ROOTS = paths.join(',')
  try {
    return fn()
  } finally {
    if (prev === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = prev
  }
}

test('external channels leave the committed bridge role table unchanged', () => {
  const open = makeOpen()
  const ext = makeExternal({ 'ext-one': { id: 'ext-one', distribution: 'open', plugins: ['alpha'] } })
  const missing = null
  try {
    const before = renderBridgeRolesTs(collectBridgeRoles({ openRoot: open, assemblyRoot: missing }))
    withExternalRoots([ext], () => {
      const after = renderBridgeRolesTs(collectBridgeRoles({ openRoot: open, assemblyRoot: missing }))
      assert.equal(after, before)
      assert.doesNotMatch(after, /ext-one/)
      const tables = externalBridgeRoleTables({ openRoot: open, assemblyRoot: missing })
      assert.equal(tables.length, 1)
      assert.equal(tables[0].root, ext)
      assert.deepEqual(tables[0].roles['alpha-bridge'].channels, ['ext-one'])
      assert.equal(tables[0].roles['alpha-bridge'].pluginId, 'alpha')
      assert.equal(writeExternalBridgeRoles(open, missing), 1)
      const file = readFileSync(join(ext, EXTRA_BRIDGE_FILE), 'utf8')
      assert.match(file, /"alpha-bridge"/)
      assert.match(file, /"ext-one"/)
      assert.match(file, /export const EXTRA_BRIDGE_ROLES = /)
    })
  } finally {
    rmSync(dirname(open), { recursive: true, force: true })
    rmSync(ext, { recursive: true, force: true })
  }
})

test('an external plugin that declares a bridge role fails the bridge check', () => {
  const open = makeOpen()
  const ext = makeExternal(
    { 'ext-one': { id: 'ext-one', distribution: 'open', plugins: ['ext-role'] } },
    { 'ext-role': { bridgeRole: 'ext-bridge' } },
  )
  const missing = null
  try {
    withExternalRoots([ext], () => {
      const errors = bridgeRoleErrors(open, missing)
      assert.ok(
        errors.some((error) =>
          error === 'ext-role declares bridgeRole outside the open and assembly trees; bridge roles belong to the host contract',
        ),
        errors.join('\n'),
      )
    })
  } finally {
    rmSync(dirname(open), { recursive: true, force: true })
    rmSync(ext, { recursive: true, force: true })
  }
})

test('a drifted or missing external extra file is reported', () => {
  const open = makeOpen()
  const ext = makeExternal({ 'ext-one': { id: 'ext-one', distribution: 'open', plugins: ['alpha'] } })
  const missing = null
  try {
    withExternalRoots([ext], () => {
      const extraErrors = (list) => list.filter((error) => error.includes(EXTRA_BRIDGE_FILE))
      assert.equal(extraErrors(bridgeRoleErrors(open, missing)).length, 1)
      writeExternalBridgeRoles(open, missing)
      assert.deepEqual(extraErrors(bridgeRoleErrors(open, missing)), [])
      const path = join(ext, EXTRA_BRIDGE_FILE)
      writeFileSync(path, readFileSync(path, 'utf8') + '// edited\n')
      const drifted = extraErrors(bridgeRoleErrors(open, missing))
      assert.equal(drifted.length, 1)
      assert.match(drifted[0], /drifted or missing; run node packages\/plugin-tools\/write-generated\.mjs/)
      rmSync(path)
      assert.equal(existsSync(path), false)
      assert.match(extraErrors(bridgeRoleErrors(open, missing))[0], /drifted or missing/)
    })
  } finally {
    rmSync(dirname(open), { recursive: true, force: true })
    rmSync(ext, { recursive: true, force: true })
  }
})

test('without an external root the bridge role check reports nothing new', () => {
  const open = makeOpen()
  const missing = null
  try {
    assert.deepEqual(externalBridgeRoleTables({ openRoot: open, assemblyRoot: missing }), [])
    assert.equal(writeExternalBridgeRoles(open, missing), 0)
    assert.equal(
      bridgeRoleErrors(open, missing).some((error) => error.includes(EXTRA_BRIDGE_FILE)),
      false,
    )
  } finally {
    rmSync(dirname(open), { recursive: true, force: true })
  }
})

test('an external channel that installs only external plugins gets an empty table', () => {
  const open = makeOpen()
  const ext = makeExternal(
    { 'ext-only': { id: 'ext-only', distribution: 'open', plugins: ['ext-plain'] } },
    { 'ext-plain': {} },
  )
  const missing = null
  try {
    withExternalRoots([ext], () => {
      assert.equal(writeExternalBridgeRoles(open, missing), 1)
      const file = readFileSync(join(ext, EXTRA_BRIDGE_FILE), 'utf8')
      assert.match(file, /export const EXTRA_BRIDGE_ROLES = \{\}/)
      assert.deepEqual(bridgeRoleErrors(open, missing).filter((error) => error.includes(EXTRA_BRIDGE_FILE)), [])
    })
  } finally {
    rmSync(dirname(open), { recursive: true, force: true })
    rmSync(ext, { recursive: true, force: true })
  }
})
