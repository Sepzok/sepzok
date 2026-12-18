import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../../..')
const src = readFileSync(join(repoRoot, 'plugins/node-mine/web/components/MineObjectsPanel.tsx'), 'utf8')
const settingsSrc = readFileSync(join(repoRoot, 'src/views/SettingsView.tsx'), 'utf8')
const mineAdmin = readFileSync(join(repoRoot, 'plugins/node-mine/web/dsh/DshMineAdminApp.tsx'), 'utf8')

describe('MineObjectsPanel', () => {
  it('web admin only: create/disable + pair QR; not in phone settings', () => {
    assert.match(src, /mine-objects-panel/)
    assert.match(src, /createMineObject/)
    assert.match(src, /disableMineObject/)
    assert.match(src, /buildMineObjectPairText/)
    assert.match(src, /mine-objects-pair-qr/)
    assert.match(src, /joinQr\.ts/)
    assert.doesNotMatch(src, /transferBridge/)
    assert.match(src, /getCloudSessionToken/)
    assert.doesNotMatch(src, /proposeMineJoinFromPairText|mine-devices-paste/)
    assert.match(mineAdmin, /MineObjectsPanel/)
    assert.doesNotMatch(settingsSrc, /MineObjectsPanel/)
  })
})
