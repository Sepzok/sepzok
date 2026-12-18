import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadChannelDocument } from './android-channel-sync.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

function markerRepo(parent, name, channels) {
  const dir = join(parent, name)
  mkdirSync(join(dir, 'channels'), { recursive: true })
  writeFileSync(join(dir, 'sepzok-plugins.json'), JSON.stringify({ apiVersion: '1', tier: 'open', name }))
  for (const channel of channels) {
    writeFileSync(join(dir, 'channels', `${channel.id}.json`), JSON.stringify(channel))
  }
  return dir
}

test('external channel files are visible, and a longer id is a different channel', () => {
  const saved = process.env.SEPZOK_PLUGIN_ROOTS
  const base = mkdtempSync(join(tmpdir(), 'channel-sync-'))
  const repo = markerRepo(base, 'repo', [
    { id: 'bench-sync-fixture', region: 'oss', marker: 'exact' },
    { id: 'bench-sync-fixture-extra', region: 'oss', marker: 'extra' },
  ])
  process.env.SEPZOK_PLUGIN_ROOTS = repo
  try {
    const exact = loadChannelDocument(root, 'bench-sync-fixture', null)
    assert.equal(exact.id, 'bench-sync-fixture')
    assert.equal(exact.marker, 'exact')
    const extra = loadChannelDocument(root, 'bench-sync-fixture-extra', null)
    assert.equal(extra.marker, 'extra')
    const oss = loadChannelDocument(root, 'android-oss-sideload', null)
    assert.equal(oss.id, 'android-oss-sideload')
    assert.equal(oss.cloudProvider, 'none')
  } finally {
    if (saved === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = saved
    rmSync(base, { recursive: true, force: true })
  }
})

test('the same channel id in two different files fails', () => {
  const saved = process.env.SEPZOK_PLUGIN_ROOTS
  const base = mkdtempSync(join(tmpdir(), 'channel-sync-dup-'))
  const left = markerRepo(base, 'left', [{ id: 'bench-sync-dup', region: 'oss' }])
  const right = markerRepo(base, 'right', [{ id: 'bench-sync-dup', region: 'cn' }])
  process.env.SEPZOK_PLUGIN_ROOTS = `${left},${right}`
  try {
    assert.throws(() => loadChannelDocument(root, 'bench-sync-dup', null), /declared 2 times/)
  } finally {
    if (saved === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = saved
    rmSync(base, { recursive: true, force: true })
  }
})
