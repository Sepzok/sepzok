import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))

describe('help-docs settings contributions', () => {
  it('declares help-feedback hub row and host overlay in the host unit', () => {
    const unit = readFileSync(
      join(here, '../web/host-units/help-docs.ts'),
      'utf8',
    )
    assert.match(unit, /point: 'settings\.hubRow'/)
    assert.match(unit, /hub: 'help-feedback'/)
    assert.match(unit, /point: 'host\.overlay'/)
    assert.match(unit, /registerHelpDocsOpenApi/)
  })

  it('exports isHelpDocsPluginActive from the kernel query path', () => {
    const query = readFileSync(
      join(here, '../../../src/lib/help/query.ts'),
      'utf8',
    )
    assert.match(query, /export \{ isHelpDocsPluginActive \} from '\.\/active\.ts'/)
    const active = readFileSync(join(here, '../../../src/lib/help/active.ts'), 'utf8')
    assert.match(active, /export function isHelpDocsPluginActive\(\)[^{]+\{\s*return isHostSpaceActive\('help\.docs'\)/)
  })
})