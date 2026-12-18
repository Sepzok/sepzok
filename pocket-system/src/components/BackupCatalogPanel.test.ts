import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, 'BackupCatalogPanel.tsx'), 'utf8')

describe('BackupCatalogPanel', () => {
  it('toggles catalog items without a native select', () => {
    assert.match(src, /SettingsToggleRow/)
    assert.match(src, /settings.localData.catalog/)
    assert.doesNotMatch(src, /<select/)
  })
})
