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

describe('linked home panel contract', () => {
  it('peer apps use the same icon cell and pager as the local launcher', () => {
    assert.match(linked, /import \{ AppsIconCell \}/)
    assert.match(linked, /LibraryAppsScreenPager/)
    assert.match(linked, /linked-home-grid/)
    assert.match(linked, /mine-peer-apps/)
    assert.match(linked, /mineNodeOrigin/)
    assert.match(linked, /linked-home-empty-hint/)
    assert.doesNotMatch(linked, /dragAxis/)
    assert.match(linked, /DEFAULT_APP_PLACEHOLDER_ICON/)
    assert.match(linked, /glass/)
    assert.match(linked, /APP_SCREEN_ICON_SIZE/)
    assert.match(linked, /linked-home-sheet/)
    assert.match(linked, /onInfoChrome/)
    assert.match(linked, /setReplicaPeerAffinity|markFrequent/)
    assert.match(linked, /forgetReplicaPeer|forgetDevice/)
    assert.match(linked, /acquirePeerLinkPolling/)
    assert.doesNotMatch(linked, /setInterval/)
    assert.match(linked, /defaultRemoteUseOpenMode/)
    assert.doesNotMatch(linked, /linked-home-status/)
    assert.doesNotMatch(linked, /linked-home-toolbar/)
    assert.doesNotMatch(linked, /linked-home-band-title/)
    assert.doesNotMatch(linked, /autoRefresh/)
    assert.match(linked, /onPageMeta/)
    assert.match(linked, /pickAutoLinkedPeer/)
    assert.match(linked, /engageBoundPeer|connectReplicaPeer/)
    assert.match(linked, /justPaired|engageBoundPeer\(justPaired\)/)
    assert.match(linked, /noteNeedSameNetwork/)
    assert.match(linked, /linked-share-need-entry/)
    assert.match(linked, /!chromeOnly/)
    assert.match(
      linked,
      /normalizePeerOrigin\(shareLanNeedPeer\.origin\) === pinnedOrigin/,
    )
    assert.match(linked, /linked-home-empty-state/)
    assert.match(linked, /userInitiated:\s*true/)
    assert.doesNotMatch(linked, /shareLanAutoPromptedRef/)
    assert.match(linked, /afterUiPaint/)
    assert.match(linked, /linked-home-open-progress/)
    assert.match(linked, /chrome\.home\.openPeerPulling/)
    assert.match(linked, /openBusyRef\.current/)
    assert.doesNotMatch(linked, /linked-open-tier-own/)
    assert.doesNotMatch(linked, /linked-open-tier-peer/)
    assert.match(linked, /cachePeerAppFromPackJson|listScopeCache/)
    assert.match(linked, /promoteScopeCacheToLocal|promoteToLocal/)
  })

  it('opens edit when a linked merge diverges', () => {
    assert.match(linked, /outcome === 'diverge'/)
    assert.match(linked, /onEditApp/)
    assert.match(linked, /openPeerDiverge/)
  })

  it('does not paint a share ring on peer icons', () => {
    assert.doesNotMatch(linked, /shareTone/)
  })

  it('does not reject incoming pair offers while discover or connect is opening', () => {
    assert.match(linked, /Do not reject incoming pair offers/)
    assert.match(linked, /Keep incoming offers/)
    assert.doesNotMatch(
      linked,
      /consumeLinkedDiscoverSelfRequest[\s\S]{0,400}rejectReplicaOffer/,
    )
    assert.doesNotMatch(
      linked,
      /consumeLinkedConnectOtherRequest[\s\S]{0,400}rejectReplicaOffer/,
    )
    assert.match(linked, /PairOfferHostBridge/)
    assert.doesNotMatch(linked, /acceptReplicaOffer/)
    assert.doesNotMatch(linked, /setIncoming\(/)
  })

  it('mine space-menu home enters seats and opens a leaf via space-open', () => {
    assert.match(linked, /enterSessionViewsMobileContext\('nav'\)/)
    assert.match(linked, /fetchPeerSpaceOpen/)
    assert.match(linked, /setPeerSpaceSurface/)
    assert.match(linked, /requestOpenSurfaceSeat/)
    assert.match(linked, /resolvePeerHostLeaf/)
    assert.match(linked, /clearPeerSpaceSurface/)
    assert.match(linked, /leaveSessionViewsMobileContext/)
    assert.match(linked, /opened\.kind === 'webpage' \? opened\.url : ''/)
    assert.doesNotMatch(linked, /peerMenuOpenHint/)
    assert.match(linked, /publishSvChatScopeForPeerLeaf/)
    assert.match(linked, /NODE_WORKSPACE_SLOT/)
    assert.match(
      linked,
      /NODE_WORKSPACE_SLOT[\s\S]{0,280}clearPeerSpaceSurface\(\)[\s\S]{0,120}requestOpenConversationSeat\(\)/,
    )
    assert.doesNotMatch(linked, /requestOpenConversationSeat[\s\S]{0,80}openCreateChats/)
  })
})
