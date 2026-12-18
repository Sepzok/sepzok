import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { externalBundleOnlyWrites } from './host-bundle-index.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('onlyChannelId does not treat a longer channel id as the same bundle', { timeout: 120000 }, () => {
  const saved = process.env.SEPZOK_PLUGIN_ROOTS
  const base = mkdtempSync(join(tmpdir(), 'bundle-exact-'))
  const decoy = join(base, 'decoy')
  mkdirSync(join(decoy, 'channels'), { recursive: true })
  writeFileSync(join(decoy, 'sepzok-plugins.json'), JSON.stringify({ apiVersion: '1', tier: 'open', name: 'decoy' }))
  writeFileSync(join(decoy, 'channels', 'bench-custom-extra.json'), JSON.stringify({
    id: 'bench-custom-extra',
    platform: 'android',
    region: 'oss',
    distribution: 'open',
    plugins: ['missing-plugin-id'],
  }))
  process.env.SEPZOK_PLUGIN_ROOTS = decoy
  try {
    const writes = externalBundleOnlyWrites(root, null, 'bench-custom')
    assert.equal(writes.some((row) => String(row.path).includes('bench-custom-extra')), false)
    assert.equal(existsSync(join(decoy, 'generated')), false)
  } finally {
    if (saved === undefined) delete process.env.SEPZOK_PLUGIN_ROOTS
    else process.env.SEPZOK_PLUGIN_ROOTS = saved
    rmSync(base, { recursive: true, force: true })
  }
})
