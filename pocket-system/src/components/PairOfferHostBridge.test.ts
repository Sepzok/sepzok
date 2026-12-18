import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const bridge = readFileSync(
  join(here, '../../plugins/node-nearby/web/components/PairOfferHostBridge.tsx'),
  'utf8',
)
const linked = [
  '../../plugins/node-linked/web/components/LinkedHomePanel.tsx',
  '../../plugins/node-linked/web/components/LinkedConnectSheet.tsx',
  '../../plugins/node-linked/web/components/useLinkedPeerAppOpen.ts',
  '../../plugins/node-linked/web/components/useLinkedPeerSpaceMenu.ts',
  '../../plugins/node-linked/web/components/useLinkedInfoChrome.ts',
  '../../plugins/node-linked/web/components/linkedHomePanelShared.ts',
]
  .map((rel) => readFileSync(join(here, rel), 'utf8'))
  .join('\n')
const host = readFileSync(join(here, '../app/HostSwipePage.tsx'), 'utf8')
const dshAdmin = readFileSync(
  join(here, '../../plugins/node-linked/web/dsh/DshLinkedAdminApp.tsx'),
  'utf8',
)
const dshRail = readFileSync(
  join(here, '../../plugins/node-linked/web/dsh/DshLinkedRailApp.tsx'),
  'utf8',
)
const androidReplica = readFileSync(
  join(
    here,
    '../../plugins/node-nearby/android/src/main/kotlin/app/sepzok/runtime/OpenAppReplicaHostUi.kt',
  ),
  'utf8',
)
const androidMain = readFileSync(
  join(
    here,
    '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
  ),
  'utf8',
)

describe('PairOfferHostBridge — scanned node confirm', () => {
  it('host chrome mounts PairOfferHostBridge beside MineClaimHostBridge', () => {
    assert.match(host, /PairOfferHostBridge/)
    assert.match(host, /HostedPairOfferHostBridge/)
    assert.match(host, /MineClaimHostBridge/)
    assert.match(dshAdmin, /<PairOfferHostBridge/)
    assert.match(dshAdmin, /<HostedPairOfferHostBridge/)
    assert.match(dshAdmin, /<MineClaimHostBridge/)
    // Rail + admin are separate iframes; bridges only on admin or two codes show.
    assert.doesNotMatch(dshRail, /import\s*\{[^}]*PairOfferHostBridge/)
    assert.doesNotMatch(dshRail, /import\s*\{[^}]*HostedPairOfferHostBridge/)
    assert.doesNotMatch(dshRail, /import\s*\{[^}]*MineClaimHostBridge/)
    assert.doesNotMatch(dshRail, /<PairOfferHostBridge/)
    assert.doesNotMatch(dshRail, /<HostedPairOfferHostBridge/)
    assert.doesNotMatch(dshRail, /<MineClaimHostBridge/)
  })

  it('bridge polls incomingOffers and exposes Allow / Reject', () => {
    assert.match(bridge, /incomingOffers/)
    assert.match(bridge, /acceptReplicaOffer/)
    assert.match(bridge, /rejectReplicaOffer/)
    assert.match(bridge, /library\.runStore\.allow/)
    assert.match(bridge, /library\.runStore\.reject/)
    assert.match(bridge, /data-testid="pair-offer-host-code"/)
  })

  it('LinkedHomePanel does not reject incoming when opening discover / connect', () => {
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
  })

  it('LinkedHomePanel no longer owns the incoming Allow modal', () => {
    assert.match(linked, /PairOfferHostBridge/)
    assert.doesNotMatch(linked, /acceptReplicaOffer/)
    assert.doesNotMatch(linked, /setIncoming\(/)
  })

  it('Android MainActivity does not double-prompt with native pair Alerts', () => {
    assert.match(androidReplica, /onIncomingOffer = null/)
    assert.match(androidReplica, /PairOfferHostBridge/)
    assert.doesNotMatch(
      androidReplica,
      /setTitle\("连接请求"\)[\s\S]{0,200}acceptPair/,
    )
    assert.doesNotMatch(
      androidMain,
      /setTitle\("连接请求"\)[\s\S]{0,200}acceptPair/,
    )
  })
})
