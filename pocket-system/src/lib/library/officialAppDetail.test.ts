import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('official app detail', () => {
  it('opens catalog detail from the official row and can reset one trial', () => {
    const panel = readFileSync(
      join(here, '../../components/OfficialAppsPanel.tsx'),
      'utf8',
    )
    const detail = readFileSync(
      join(here, '../../components/OfficialAppDetail.tsx'),
      'utf8',
    )
    const confirm = readFileSync(
      join(here, '../../components/TrialConfirmHost.tsx'),
      'utf8',
    )
    assert.match(panel, /store-row-main/)
    assert.match(panel, /onOpenDetail\?\./)
    assert.match(panel, /resetTrialToCodeVersion/)
    assert.match(panel, /requestTrialResetOneConfirm/)
    assert.match(panel, /OfficialAppDetail/)
    assert.match(detail, /library\.trial\.resetOne/)
    assert.match(detail, /hasTrial && onReset/)
    assert.match(confirm, /requestTrialResetOneConfirm/)
    assert.match(confirm, /library\.trial\.resetOneTitle/)
    assert.doesNotMatch(detail, /window\.alert/)
  })
})
