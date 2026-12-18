import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const HOST_UNIT = readFileSync(
  new URL('../web/host-units/points-quota.ts', import.meta.url),
  'utf8',
)
const NAV = readFileSync(
  new URL('../web/pointsManageNavContribution.ts', import.meta.url),
  'utf8',
)

test('points-quota wires settings.nav for points-manage on root', () => {
  assert.match(HOST_UNIT, /pointsManageRootNavContribution\('points-quota'\)/)
  assert.match(HOST_UNIT, /contributions:\s*settingsContributions/)
  assert.match(NAV, /point:\s*'settings\.nav'/)
  assert.match(NAV, /id:\s*'points-manage'/)
  assert.match(NAV, /parent:\s*'root'/)
  assert.match(NAV, /targetPage:\s*'points-manage'/)
  assert.match(NAV, /capabilityOn\('points\.quota'\)/)
})

test('points-quota declares settings.page for points-manage', () => {
  assert.match(HOST_UNIT, /point:\s*'settings\.page'/)
  assert.match(HOST_UNIT, /pageId:\s*'points-manage'/)
  assert.match(HOST_UNIT, /render:\s*renderPointsManageSettingsBody/)
})