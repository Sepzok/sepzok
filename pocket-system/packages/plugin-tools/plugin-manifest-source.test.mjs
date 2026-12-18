import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import * as catalog from './catalog.mjs'
import { allPlugins, capabilityPluginMap, isExclusivePlatformSplit } from './catalog.mjs'
import { PLUGIN_ROOTS_ENV } from './plugin-roots.mjs'

function writeJson(path, value) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2))
}

function withEnv(name, value, fn) {
  const prev = process.env[name]
  if (value == null) delete process.env[name]
  else process.env[name] = value
  try {
    return fn()
  } finally {
    if (prev === undefined) delete process.env[name]
    else process.env[name] = prev
  }
}

function fixture(base, id, provides) {
  const root = join(base, id)
  writeJson(join(root, 'sepzok-plugins.json'), { apiVersion: '1', name: id })
  writeJson(join(root, 'plugins', id, 'plugin.json'), { apiVersion: '1', id, distribution: 'open', provides })
  return root
}

test('the plugin table and capability table are gone from the catalog', () => {
  assert.equal('PLUGINS' in catalog, false)
  assert.equal('CAPABILITY_PLUGIN' in catalog, false)
  assert.equal(typeof allPlugins, 'function')
})

test('allPlugins reads disk manifests, sorted by id, with api.json attached', () => {
  const plugins = allPlugins()
  const ids = plugins.map((row) => row.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => a.localeCompare(b)))
  const shell = plugins.find((row) => row.id === 'shell-version')
  assert.ok(shell, 'shell-version is on disk')
  const apiPath = join(shell.dir, 'api.json')
  assert.deepEqual(shell.api, JSON.parse(readFileSync(apiPath, 'utf8')))
  for (const row of plugins) {
    assert.equal('api' in row, existsSync(join(row.dir, 'api.json')), row.id)
  }
})

test('capabilityPluginMap is the provides of each disk manifest', () => {
  const map = capabilityPluginMap()
  /** @type {Map<string, { id: string, plugin: any }[]>} */
  const grouped = new Map()
  for (const plugin of allPlugins()) {
    for (const cap of plugin.provides || []) {
      const list = grouped.get(cap) || []
      list.push({ id: plugin.id, plugin })
      grouped.set(cap, list)
    }
  }
  let singletons = 0
  for (const [cap, rows] of grouped) {
    if (rows.length === 1) {
      assert.equal(map[cap], rows[0].id, cap)
      singletons += 1
    } else {
      assert.ok(isExclusivePlatformSplit(rows.map((row) => row.plugin)), cap)
      assert.equal(map[cap], undefined, cap)
    }
  }
  assert.equal(Object.keys(map).length, singletons)
})

test('the same capability in two external roots throws, naming both plugins', () => {
  const base = mkdtempSync(join(tmpdir(), 'plugin-cap-dup-'))
  const open = join(base, 'open')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  const first = fixture(join(base, 'roots-a'), 'plugin-a', ['shared.cap'])
  const second = fixture(join(base, 'roots-b'), 'plugin-b', ['shared.cap'])
  try {
    withEnv(PLUGIN_ROOTS_ENV, `${first},${second}`, () => {
      assert.throws(
        () => capabilityPluginMap({ openRoot: open, assemblyRoot: null }),
        (err) => /shared\.cap/.test(err.message) && /plugin-a/.test(err.message) && /plugin-b/.test(err.message),
      )
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('an exclusive platform split is omitted from the single-provider map', () => {
  const base = mkdtempSync(join(tmpdir(), 'plugin-cap-split-'))
  const open = join(base, 'open')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  function writeRoot(name, id, platform, conflicts) {
    const root = join(base, name)
    writeJson(join(root, 'sepzok-plugins.json'), { apiVersion: '1', name: id, tier: 'commercial' })
    writeJson(join(root, 'plugins', id, 'plugin.json'), {
      apiVersion: '1',
      id,
      distribution: 'commercial',
      provides: ['shared.store'],
      servesPlatform: platform,
      conflicts,
    })
    return root
  }
  const apple = writeRoot('roots-apple', 'store-apple', 'ios', ['store-play'])
  const play = writeRoot('roots-play', 'store-play', 'android', ['store-apple'])
  try {
    withEnv(PLUGIN_ROOTS_ENV, `${apple},${play}`, () => {
      const input = { openRoot: open, assemblyRoot: null }
      const map = capabilityPluginMap(input)
      assert.equal(map['shared.store'], undefined)
      assert.equal(catalog.pluginForCapability('shared.store', 'ios', input), 'store-apple')
      assert.equal(catalog.pluginForCapability('shared.store', 'android', input), 'store-play')
      assert.equal(catalog.pluginForCapability('shared.store', 'web', input), null)
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('an external root adds its capabilities to the derived map', () => {
  const base = mkdtempSync(join(tmpdir(), 'plugin-cap-ext-'))
  const open = join(base, 'open')
  mkdirSync(join(open, 'plugins'), { recursive: true })
  const ext = fixture(join(base, 'roots-c'), 'plugin-c', ['external.only'])
  try {
    withEnv(PLUGIN_ROOTS_ENV, ext, () => {
      const map = capabilityPluginMap({ openRoot: open, assemblyRoot: null })
      assert.deepEqual(map, { 'external.only': 'plugin-c' })
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('committed generated files cover only open-repo plugins that a channel installs', () => {
  const rows = catalog.committedOpenPlugins()
  const ids = new Set(rows.map((row) => row.id))
  assert.equal(ids.has('example-ping'), false, 'a scaffold example that no channel installs')
  assert.equal(ids.has('device-bridge'), true)
  for (const row of rows) assert.equal(row.distribution, 'open', row.id)
})

test('an external plugin never enters the committed open plugin set', () => {
  const base = mkdtempSync(join(tmpdir(), 'plugin-committed-'))
  try {
    const root = fixture(base, 'zz-external-only', ['zz.external.only'])
    writeJson(join(root, 'channels', 'zz-channel.json'), {
      id: 'zz-channel',
      platform: 'web',
      region: 'oss-x',
      tier: 'oss',
      channel: 'sideload',
      distribution: 'open',
      plugins: ['zz-external-only'],
    })
    withEnv(PLUGIN_ROOTS_ENV, root, () => {
      const ids = new Set(catalog.committedOpenPlugins().map((row) => row.id))
      assert.equal(ids.has('zz-external-only'), false)
    })
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
