import { channelCheckout, prepareOpenAndroid } from './lib/test-channel-checkout.mjs'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadChannels, loadPlugins, validateChannel, validatePlugin } from './contract.mjs'
import { PLUGIN_ROOTS_ENV, loadAllPlugins } from './plugin-roots.mjs'
import { generateExternalRoot, scaffoldExternalPlugin, scaffoldPlugin } from './new.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../..')
const NEW = join(repoRoot, 'packages/plugin-tools/new.mjs')
const ROOTS = join(repoRoot, 'packages/plugin-tools/roots.mjs')
const CHECK = join(repoRoot, 'packages/plugin-tools/check.mjs')
const ID = 'new-test-ext'

function tmp(prefix) {
  return mkdtempSync(join(tmpdir(), prefix))
}

function envWith(roots, { keepAssembly = false } = {}) {
  const env = { ...process.env }
  if (!keepAssembly) delete env.SEPZOK_ASSEMBLY_ROOT
  if (roots === undefined) delete env[PLUGIN_ROOTS_ENV]
  else env[PLUGIN_ROOTS_ENV] = roots
  return env
}

function run(file, args, env) {
  return spawnSync(process.execPath, [file, ...args], { env, encoding: 'utf8', cwd: repoRoot, timeout: 600000 })
}

function gitStatus() {
  return execFileSync('git', ['status', '--porcelain'], { cwd: repoRoot, encoding: 'utf8' })
}

test('--out scaffolds marker, plugin files and a sample channel', () => {
  const before = gitStatus()
  const base = tmp('new-out-')
  const out = join(base, 'ext')
  try {
    const r = run(NEW, [ID, 'capability', '--out', out], envWith(undefined))
    assert.equal(r.status, 0, r.stderr)
    const marker = JSON.parse(readFileSync(join(out, 'sepzok-plugins.json'), 'utf8'))
    assert.equal(marker.apiVersion, '1')
    assert.equal(marker.tier, 'open')
    assert.equal(existsSync(join(out, 'plugins', ID, 'plugin.json')), true)
    assert.equal(existsSync(join(out, 'plugins', ID, 'web/index.ts')), true)
    assert.equal(existsSync(join(out, 'channels', `${ID}-sample.json`)), true)
    const channel = loadChannels(join(out, 'channels')).find((c) => c.id === `${ID}-sample`)
    assert.deepEqual(channel.plugins, [ID])
    assert.match(r.stdout, /plugin:roots/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
  assert.equal(gitStatus(), before)
})

test('existing marker and existing channels are kept as they are', () => {
  const base = tmp('new-keep-')
  const out = join(base, 'ext')
  mkdirSync(join(out, 'channels'), { recursive: true })
  const marker = JSON.stringify({ apiVersion: '1', name: 'keep' })
  writeFileSync(join(out, 'sepzok-plugins.json'), marker)
  writeFileSync(join(out, 'channels', 'mine.json'), '{"id":"mine","plugins":[]}')
  try {
    scaffoldExternalPlugin(out, ID, 'data')
    assert.equal(readFileSync(join(out, 'sepzok-plugins.json'), 'utf8'), marker)
    assert.equal(existsSync(join(out, 'channels', `${ID}-sample.json`)), false)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('the scaffolded root passes the plugin and channel contract', () => {
  const base = tmp('new-contract-')
  const out = join(base, 'ext')
  try {
    scaffoldExternalPlugin(out, ID, 'capability')
    const plugins = loadPlugins(join(out, 'plugins'))
    const all = new Map([...loadAllPlugins({ openRoot: repoRoot, assemblyRoot: null, env: {} })])
    all.set(ID, plugins.get(ID))
    assert.deepEqual(validatePlugin(plugins.get(ID), all), [])
    const channel = loadChannels(join(out, 'channels'))[0]
    assert.deepEqual(validateChannel(channel, all), [])
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('plugin:roots lists the external root and its plugin', () => {
  const base = tmp('new-roots-')
  const out = join(base, 'ext')
  try {
    scaffoldExternalPlugin(out, ID, 'capability')
    const r = run(ROOTS, [], envWith(out))
    assert.equal(r.status, 0, r.stderr)
    assert.match(r.stdout, /外部根/)
    assert.match(r.stdout, new RegExp(out.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.match(r.stdout, new RegExp(`插件：.*${ID}`))
    assert.match(r.stdout, new RegExp(`渠道：.*${ID}-sample`))
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('check.mjs passes on the external root with and without an assembly root', () => {
  const base = tmp('new-check-')
  const out = join(base, 'ext')
  try {
    scaffoldExternalPlugin(out, ID, 'capability')
    const checkout = channelCheckout(base, repoRoot)
    const openCheck = join(checkout, 'packages/plugin-tools/check.mjs')
    prepareOpenAndroid(checkout, envWith(undefined))
    const before = run(openCheck, [], envWith(out))
    assert.notEqual(before.status, 0)
    assert.match(before.stderr + before.stdout, /missing hostPlugins\.bundle-.*write-generated/)
    const generated = run(join(checkout, 'packages/plugin-tools/write-generated.mjs'), [], envWith(out))
    assert.equal(generated.status, 0, generated.stderr || generated.stdout)
    const without = run(openCheck, [], envWith(out))
    assert.equal(without.status, 0, without.stderr || without.stdout)
    assert.match(without.stdout, /plugin contract ok/)
    const assembly = process.env.SEPZOK_ASSEMBLY_ROOT
    if (assembly && existsSync(assembly)) {
      // External bundles contain imports relative to the host that generated them.
      generateExternalRoot(out)
      const withAssembly = run(CHECK, [], envWith(out, { keepAssembly: true }))
      assert.equal(withAssembly.status, 0, withAssembly.stderr || withAssembly.stdout)
      assert.match(withAssembly.stdout, /plugin contract ok/)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('duplicate plugin id is rejected and writes nothing', () => {
  const base = tmp('new-dup-')
  const out = join(base, 'ext')
  try {
    scaffoldExternalPlugin(out, ID, 'capability')
    const other = join(base, 'other')
    const previous = process.env[PLUGIN_ROOTS_ENV]
    process.env[PLUGIN_ROOTS_ENV] = out
    try {
      assert.throws(() => scaffoldExternalPlugin(other, ID, 'capability'), /already declared/)
    } finally {
      if (previous === undefined) delete process.env[PLUGIN_ROOTS_ENV]
      else process.env[PLUGIN_ROOTS_ENV] = previous
    }
    assert.equal(existsSync(other), false)
    const r = run(NEW, [ID, 'capability', '--out', other], envWith(out))
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, /already declared/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('relative --out is rejected', () => {
  const r = run(NEW, [ID, 'capability', '--out', 'relative/dir'], envWith(undefined))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /absolute path/)
})

test('without --out the scaffold still targets the open tree only', () => {
  const r = run(NEW, [], envWith(undefined))
  assert.notEqual(r.status, 0)
  assert.match(r.stderr, /usage: node packages\/plugin-tools\/new\.mjs/)
})

test('--out templates import the host through sepzok-plugin-api only', () => {
  const base = tmp('new-api-')
  const out = join(base, 'ext')
  try {
    const r = run(NEW, [ID, 'capability', '--out', out], envWith(undefined))
    assert.equal(r.status, 0, r.stderr)
    for (const file of [`plugins/${ID}/web/index.ts`, `plugins/${ID}/test/plugin.test.ts`]) {
      const text = readFileSync(join(out, file), 'utf8')
      assert.match(text, /from 'sepzok-plugin-api'/)
      assert.doesNotMatch(text, /packages\/plugin-api/)
    }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('in-tree templates keep the relative host path', () => {
  const base = tmp('new-inline-')
  try {
    const dir = scaffoldPlugin(base, ID, 'capability')
    const text = readFileSync(join(dir, 'web/index.ts'), 'utf8')
    assert.match(text, /from '\.\.\/\.\.\/\.\.\/packages\/plugin-api\/src\/index\.ts'/)
    assert.doesNotMatch(text, /sepzok-plugin-api/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
