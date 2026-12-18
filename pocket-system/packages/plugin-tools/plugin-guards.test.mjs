import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { pluginCapabilityExceptions, pluginChannelPlugins, pluginGuardErrors } from './plugin-guards.mjs'

// Fixtures use neutral ids only. Each test gets its own temp tree.

function makeBase() {
  const base = mkdtempSync(join(tmpdir(), 'plugin-guards-'))
  return { base, open: join(base, 'open'), asm: join(base, 'asm') }
}

function writeFile(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

/**
 * @param {string} root
 * @param {string} id
 * @param {Record<string, unknown>} manifest
 * @param {Record<string, string>} [files]
 */
function writePlugin(root, id, manifest = {}, files = {}) {
  const dir = join(root, 'plugins', id)
  writeFile(join(dir, 'plugin.json'), JSON.stringify({ id, apiVersion: '1', distribution: 'open', provides: [], ...manifest }))
  for (const [rel, text] of Object.entries(files)) writeFile(join(dir, rel), text)
}

/** Open-only roots: no assembly, no external roots, no environment listing. */
function openOnly(open) {
  return { openRoot: open, assemblyRoot: null, env: {}, includeExternal: false }
}

test('guards from every plugin run and their errors are collected', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-alpha', { guards: ['guards/check.mjs'] }, {
    'guards/check.mjs': 'export function checks() { return ["guard-alpha failed the check"] }\n',
  })
  writePlugin(open, 'guard-beta', { guards: ['guards/check.mjs'] }, {
    'guards/check.mjs': 'export function checks() { return ["guard-beta failed", "second message"] }\n',
  })
  const errors = pluginGuardErrors(openOnly(open))
  assert.deepEqual([...errors].sort(), ['guard-alpha failed the check', 'guard-beta failed', 'second message'].sort())
})

test('plugins without guards add nothing', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-plain')
  assert.deepEqual(pluginGuardErrors(openOnly(open)), [])
  assert.deepEqual(pluginCapabilityExceptions(openOnly(open)).profiles, {})
  assert.deepEqual(pluginChannelPlugins({ id: 'profile-one' }, openOnly(open)), [])
})

test('commercial is null without an assembly root, and carries the catalog with one', () => {
  const probe = 'export function checks({ commercial }) { return [commercial ? "commercial=" + commercial.marker : "commercial=null"] }\n'

  const plain = makeBase()
  writePlugin(plain.open, 'guard-ctx', { guards: ['guards/ctx.mjs'] }, { 'guards/ctx.mjs': probe })
  assert.deepEqual(pluginGuardErrors(openOnly(plain.open)), ['commercial=null'])

  const withAssembly = makeBase()
  writePlugin(withAssembly.asm, 'guard-ctx', { guards: ['guards/ctx.mjs'] }, { 'guards/ctx.mjs': probe })
  writeFile(join(withAssembly.asm, 'catalog/commercial.json'), JSON.stringify({ marker: 'fixture' }))
  const roots = { openRoot: withAssembly.open, assemblyRoot: withAssembly.asm, env: {}, includeExternal: false }
  assert.deepEqual(pluginGuardErrors(roots), ['commercial=fixture'])
})

test('capability exceptions merge across guards in the expected-diff shape', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-cap-one', { guards: ['guards/cap.mjs'] }, {
    'guards/cap.mjs':
      'export function capabilityExceptions() { return { profiles: { "profile-one": { "cap.one": { legacy: "off", plugins: "on" } } } } }\n',
  })
  writePlugin(open, 'guard-cap-two', { guards: ['guards/cap.mjs'] }, {
    'guards/cap.mjs':
      'export function capabilityExceptions() { return { profiles: { "profile-two": { "cap.two": { legacy: "off", plugins: "on" } } } } }\n',
  })
  assert.deepEqual(pluginCapabilityExceptions(openOnly(open)), {
    capabilitiesNotInLegacyMatrix: [],
    additions: [],
    profiles: {
      'profile-one': { 'cap.one': { legacy: 'off', plugins: 'on' } },
      'profile-two': { 'cap.two': { legacy: 'off', plugins: 'on' } },
    },
  })
})

test('channel plugins come from the guard that names the profile, and nothing else', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-channel', { guards: ['guards/channel.mjs'] }, {
    'guards/channel.mjs':
      'export function channelPluginsFor(profile) { return profile.id === "profile-one" ? ["extra-plugin"] : [] }\n',
  })
  assert.deepEqual(pluginChannelPlugins({ id: 'profile-one' }, openOnly(open)), ['extra-plugin'])
  assert.deepEqual(pluginChannelPlugins({ id: 'profile-two' }, openOnly(open)), [])
})

test('a guard path that leaves the plugin directory is refused', () => {
  const { base, open } = makeBase()
  writeFile(join(base, 'outside.mjs'), 'export function checks() { return [] }\n')
  writePlugin(open, 'guard-escape', { guards: ['../../../outside.mjs'] })
  assert.throws(() => pluginGuardErrors(openOnly(open)), /must stay inside the plugin directory/)
})

test('a guard module that exports no hook is refused', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-empty', { guards: ['guards/empty.mjs'] }, { 'guards/empty.mjs': 'export const other = 1\n' })
  assert.throws(() => pluginGuardErrors(openOnly(open)), /exports none of checks, capabilityExceptions, channelPluginsFor/)
})

test('a checks hook that does not return strings is refused', () => {
  const { open } = makeBase()
  writePlugin(open, 'guard-bad', { guards: ['guards/bad.mjs'] }, {
    'guards/bad.mjs': 'export function checks() { return [1] }\n',
  })
  assert.throws(() => pluginGuardErrors(openOnly(open)), /guard checks must return an array of strings/)
})
