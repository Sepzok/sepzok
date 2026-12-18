import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

const panelParts = [
  '../web/components/LinkedHomePanel.tsx',
  '../web/components/LinkedConnectSheet.tsx',
  '../web/components/useLinkedPeerAppOpen.ts',
  '../web/components/useLinkedPeerSpaceMenu.ts',
  '../web/components/useLinkedInfoChrome.ts',
  '../web/components/linkedHomePanelShared.ts',
]
function readPanelBundle(): string {
  return panelParts
    .map((rel) => readFileSync(join(here, rel), 'utf8'))
    .join('\n')
}

// Panel bundle: entry + extracted modules — one source of truth for the contract.
const linked = readPanelBundle()

describe('linked home chrome', () => {
  it('uses the focused address to find the paired device when no label was supplied', () => {
    assert.match(linked, /useLinkedInfoChrome\(\{[^}]*focusPeerOrigin,[^}]*focusPeerLabel,/)
    assert.match(linked, /const focusOrigin = normalizePeerOrigin\(focusPeerOrigin\)/)
    assert.match(linked, /normalizePeerOrigin\(p\.origin\) === focusOrigin/)
    assert.match(linked, /focusPeerLabel\.trim\(\)\s*\|\|\s*focusPeer\?\.shortCode/)
  })

  it('peels folders from the host back path and reports the peer menu layout', () => {
    assert.match(linked, /__sepzokHomeBack/)
    assert.doesNotMatch(linked, /e\.key\s*!==\s*'Escape'|e\.key\s*===\s*'Escape'/)
    assert.doesNotMatch(linked, /addEventListener\('keydown'/)
    assert.match(linked, /homeFolderDepth/)
    assert.match(linked, /history\.back\(\)/)
    assert.match(linked, /popstate/)
    assert.match(linked, /onPeerMenuLayout/)
  })
})
