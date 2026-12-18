import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

const STUDIO_CORE_REGISTRARS = [
  'registerHarnessOfficialPlugin',
  'registerAgentCompanionPlugins',
  'registerAgentOfficialPlugin',
  'registerStudioHarnessPlugins',
  'registerStudioOfficialPlugin',
]

test('all non-player generated registrar bundles include studio core registrars', () => {
  const dir = join(root, 'src/lib/capability')
  const files = readdirSync(dir)
    .filter((name) => name.startsWith('registrars.bundle-') && name.endsWith('.generated.ts'))
    .filter((name) => !name.includes('-player-') && !name.includes('-kernel.'))
    .sort()
  assert.ok(files.length > 0, 'expected generated registrar bundles')
  for (const name of files) {
    const src = readFileSync(join(dir, name), 'utf8')
    for (const fn of STUDIO_CORE_REGISTRARS) {
      assert.equal(src.includes(fn), true, `${name} must include ${fn}`)
    }
  }
})

test('studio core channelRegistrar plugins gate on channelPluginBundled, not hostUnitBundled', () => {
  for (const rel of [
    'plugins/agent-companion/web/registerAgentCompanion.ts',
    'plugins/harness-official/web/registerHarnessOfficial.ts',
    'plugins/studio-agent/web/studioAgentImpl.ts',
    'plugins/studio-harness/web/studioHarnessImpl.ts',
  ]) {
    const src = readFileSync(join(root, rel), 'utf8')
    assert.equal(src.includes('hostUnitBundled('), false, `${rel} must not gate on hostUnitBundled`)
    assert.equal(src.includes('channelPluginBundled('), true, `${rel} must gate on channelPluginBundled`)
  }
})
