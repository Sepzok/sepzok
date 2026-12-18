import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('library app detail actions', () => {
  it('puts Edit beside Open for active apps and strips hero update rows', () => {
    const src = readFileSync(
      join(here, '../../components/LibraryAppDetail.tsx'),
      'utf8',
    )
    assert.match(src, /onEdit\?:/)
    assert.match(src, /!archived && onEdit/)
    assert.match(src, /chrome\.apps\.edit/)
    assert.match(src, /omitHeroOfficialUpdates/)
    assert.match(src, /!archived && onEdit/)
    assert.match(src, /onRestorePrevious/)
    assert.match(src, /shouldOfferRestoreLookup/)
  })

  it('distinguishes ordinary idle apps from missing permissions or features', () => {
    const src = readFileSync(
      join(here, '../../components/LibraryAppCapabilityPanel.tsx'),
      'utf8',
    )
    assert.match(src, /summary\.blocking\?\.kind === 'runtime_inactive' \? null : summary\.blocking/)
    assert.match(src, /'missing_grant'[\s\S]*library\.detail\.capabilities\.grant/)
    assert.match(src, /'missing_host_plugin'[\s\S]*library\.detail\.capabilities\.unavailable/)
    assert.doesNotMatch(src, /reason: summary\.blocking\.kind/)
  })

  it('looks up the previous version only after the menu click', () => {
    const src = readFileSync(join(here, '../../views/LibraryView.tsx'), 'utf8')
    assert.match(src, /beginRestorePrevious/)
    assert.match(src, /lookupRestorePreviousApp/)
    assert.match(src, /library\.official\.toast\.noPrevious/)
    assert.doesNotMatch(src, /canRestoreApp\(/)
  })
})
