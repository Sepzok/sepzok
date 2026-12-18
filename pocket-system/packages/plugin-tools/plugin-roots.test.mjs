import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  buildRootOptions,
  channelDirs,
  loadAllChannels,
  loadAllPlugins,
  loadChannelsByRoot,
  lockCarrierPaths,
  pluginDirs,
  pluginRoots,
} from './plugin-roots.mjs'

const MARKER = 'sepzok-plugins.json'

function writeJson(path, value) {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2))
}

function makePlugin(root, id) {
  writeJson(join(root, 'plugins', id, 'plugin.json'), {
    apiVersion: '1',
    id,
    provides: [],
  })
}

function makeChannel(root, id) {
  writeJson(join(root, 'channels', `${id}.json`), { id, plugins: [] })
}

/**
 * Fresh fixture: `<parent>/open` is the open repo (with package.json).
 * Each test gets its own parent so sibling discovery never leaks across tests.
 */
function makeFixture() {
  const parent = mkdtempSync(join(tmpdir(), 'plugin-roots-'))
  const open = join(parent, 'open')
  mkdirSync(open)
  writeFileSync(join(open, 'package.json'), '{"name":"open"}')
  return { parent, open }
}

test('only the open repo when no env and no siblings', () => {
  const { parent, open } = makeFixture()
  try {
    const rows = pluginRoots({ openRoot: open, assemblyRoot: null, env: {} })
    assert.deepEqual(rows, [{ path: open, role: 'open' }])
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('SEPZOK_PLUGIN_ROOTS lists an external root with marker', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'ext-from-env')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    const rows = pluginRoots({
      openRoot: open,
      assemblyRoot: null,
      env: { SEPZOK_PLUGIN_ROOTS: ext },
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[1].role, 'external')
    assert.equal(rows[1].via, 'env')
    assert.equal(rows[1].name, 'demo')
    assert.equal(rows[1].path, ext)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('SEPZOK_PLUGIN_ROOTS rejects a relative path', () => {
  const { parent, open } = makeFixture()
  try {
    assert.throws(
      () =>
        pluginRoots({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: 'relative/dir' },
        }),
      /absolute/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('SEPZOK_PLUGIN_ROOTS rejects a missing directory', () => {
  const { parent, open } = makeFixture()
  try {
    assert.throws(
      () =>
        pluginRoots({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: join(parent, 'does-not-exist') },
        }),
      /does not exist/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('SEPZOK_PLUGIN_ROOTS rejects a directory without the marker file', () => {
  const { parent, open } = makeFixture()
  try {
    const bare = join(parent, 'bare')
    mkdirSync(bare)
    assert.throws(
      () =>
        pluginRoots({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: bare },
        }),
      /sepzok-plugins\.json/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('marker file with apiVersion other than "1" is rejected', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'bad-version')
    writeJson(join(ext, MARKER), { apiVersion: '2', name: 'demo' })
    assert.throws(
      () =>
        pluginRoots({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: ext },
        }),
      /apiVersion must be "1"/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('sibling directory with marker is discovered without env', () => {
  const { parent, open } = makeFixture()
  try {
    const sibling = join(parent, 'sibling-ext')
    writeJson(join(sibling, MARKER), { apiVersion: '1', name: 'sib' })
    const plain = join(parent, 'plain-neighbor')
    mkdirSync(plain)
    const rows = pluginRoots({ openRoot: open, assemblyRoot: null, env: {} })
    const external = rows.filter((row) => row.role === 'external')
    assert.equal(external.length, 1)
    assert.equal(external[0].path, sibling)
    assert.equal(external[0].via, 'sibling')
    assert.ok(!rows.some((row) => row.path === plain))
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('loadAllPlugins merges plugins from two roots', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'ext-plugins')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    makePlugin(open, 'open-alpha')
    makePlugin(ext, 'ext-beta')
    const plugins = loadAllPlugins({
      openRoot: open,
      assemblyRoot: null,
      env: { SEPZOK_PLUGIN_ROOTS: ext },
    })
    assert.deepEqual([...plugins.keys()].sort(), ['ext-beta', 'open-alpha'])
    assert.equal(plugins.get('ext-beta').dir, join(ext, 'plugins', 'ext-beta'))
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('loadAllPlugins throws on the same id in two roots, naming both dirs', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'dup-plugins')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    makePlugin(open, 'same-id')
    makePlugin(ext, 'same-id')
    assert.throws(
      () =>
        loadAllPlugins({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: ext },
        }),
      (err) =>
        err instanceof Error &&
        err.message.includes(join(open, 'plugins', 'same-id')) &&
        err.message.includes(join(ext, 'plugins', 'same-id')),
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('loadChannelsByRoot and loadAllChannels read external channels', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'ext-channels')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    makeChannel(open, 'open-chan')
    makeChannel(ext, 'ext-chan')
    const input = {
      openRoot: open,
      assemblyRoot: null,
      env: { SEPZOK_PLUGIN_ROOTS: ext },
    }
    const grouped = loadChannelsByRoot(input)
    assert.equal(grouped.length, 2)
    assert.deepEqual(
      grouped.find((row) => row.role === 'external').channels.map((c) => c.id),
      ['ext-chan'],
    )
    assert.deepEqual(
      loadAllChannels(input).map((c) => c.id),
      ['ext-chan', 'open-chan'],
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('same channel id in two roots throws', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'dup-channels')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    makeChannel(open, 'shared')
    makeChannel(ext, 'shared')
    assert.throws(
      () =>
        loadAllChannels({
          openRoot: open,
          assemblyRoot: null,
          env: { SEPZOK_PLUGIN_ROOTS: ext },
        }),
      /channel shared is declared in two roots/,
    )
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('a symlink to the same plugin and channel files is not a second root', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'sepzok-plugins')
    mkdirSync(join(ext, 'plugins'), { recursive: true })
    mkdirSync(join(ext, 'channels'), { recursive: true })
    writeJson(join(ext, MARKER), { apiVersion: '1', tier: 'open', name: 'open-plugins' })
    makePlugin(ext, 'shared')
    makeChannel(ext, 'oss')
    symlinkSync(join(ext, 'plugins'), join(open, 'plugins'))
    symlinkSync(join(ext, 'channels'), join(open, 'channels'))
    const input = { openRoot: open, assemblyRoot: null, env: {} }
    const rows = pluginRoots(input)
    assert.deepEqual(
      rows.map((row) => row.role),
      ['open'],
    )
    assert.equal(loadAllPlugins(input).size, 1)
    assert.equal(loadAllChannels(input).length, 1)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('a channel file symlink to the same json is not a second root', () => {
  const { parent, open } = makeFixture()
  try {
    const assembly = join(parent, 'assembly')
    const ext = join(parent, 'regional-channel-fixture')
    mkdirSync(join(assembly, 'channels'), { recursive: true })
    writeJson(join(ext, MARKER), { apiVersion: '1', tier: 'commercial', name: 'channels-cn' })
    makeChannel(ext, 'android-cn')
    writeFileSync(join(ext, 'sepzok-plugin-lock.json'), '{}\n')
    symlinkSync(join(ext, 'channels', 'android-cn.json'), join(assembly, 'channels', 'android-cn.json'))
    const input = {
      openRoot: open,
      assemblyRoot: assembly,
      env: { SEPZOK_PLUGIN_ROOTS: ext },
    }
    const rows = pluginRoots(input)
    assert.deepEqual(
      rows.map((row) => row.role),
      ['open', 'assembly'],
    )
    assert.equal(loadAllChannels(input).length, 1)
    assert.deepEqual(lockCarrierPaths(rows).map((path) => realpathSync(path)), [
      realpathSync(open),
      realpathSync(assembly),
      realpathSync(ext),
    ])
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('pluginDirs and channelDirs list only existing directories', () => {
  const { parent, open } = makeFixture()
  try {
    const ext = join(parent, 'ext-dirs')
    writeJson(join(ext, MARKER), { apiVersion: '1', name: 'demo' })
    makePlugin(open, 'only-open')
    // ext has no plugins/ or channels/ directory on purpose.
    const input = {
      openRoot: open,
      assemblyRoot: null,
      env: { SEPZOK_PLUGIN_ROOTS: ext },
    }
    assert.deepEqual(pluginDirs(input), [join(open, 'plugins')])
    assert.deepEqual(channelDirs(input), [])
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})

test('explicit public scope ignores a commercial channel collision and keeps open extensions', () => {
  const { parent, open } = makeFixture()
  try {
    const commercial = join(parent, 'commercial')
    const extension = join(parent, 'extension')
    writeJson(join(commercial, MARKER), { apiVersion: '1', tier: 'commercial', name: 'paid' })
    writeJson(join(extension, MARKER), { apiVersion: '1', name: 'demo' })
    makeChannel(open, 'web-oss-x')
    makeChannel(commercial, 'web-oss-x')
    makeChannel(extension, 'web-extra')
    const input = {
      ...buildRootOptions(open, null),
      env: { SEPZOK_PLUGIN_ROOTS: [commercial, extension].join(',') },
    }
    assert.deepEqual(loadAllChannels(input).map(c => c.id).sort(), ['web-extra', 'web-oss-x'])
    assert.throws(() => loadAllChannels({ ...input, assemblyRoot: join(parent, 'assembly') }), /web-oss-x/)
  } finally {
    rmSync(parent, { recursive: true, force: true })
  }
})
