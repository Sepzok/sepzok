import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const HOST_UNIT = readFileSync(
  new URL('../web/host-units/storage-manager.ts', import.meta.url),
  'utf8',
)

test('storage-manager declares settings.nav for storage under data-privacy', () => {
  assert.match(HOST_UNIT, /point:\s*'settings\.nav'/)
  assert.match(HOST_UNIT, /id:\s*'storage'/)
  assert.match(HOST_UNIT, /pluginId:\s*'storage-manager'/)
  assert.match(HOST_UNIT, /parent:\s*'data-privacy'/)
  assert.match(HOST_UNIT, /targetPage:\s*'storage'/)
  assert.match(HOST_UNIT, /titleKey:\s*'settings\.nav\.storage'/)
  assert.match(HOST_UNIT, /previewKey:\s*'settings\.nav\.storage\.preview'/)
})

test('storage-manager declares settings.page for storage', () => {
  assert.match(HOST_UNIT, /point:\s*'settings\.page'/)
  assert.match(HOST_UNIT, /id:\s*'settings-page:storage'/)
  assert.match(HOST_UNIT, /pageId:\s*'storage'/)
  assert.match(HOST_UNIT, /render:\s*renderStorageSettingsBody/)
})