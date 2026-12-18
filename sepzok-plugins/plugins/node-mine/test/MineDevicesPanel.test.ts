import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { readInUseHomeViewSource } from '../../../src/views/home/readInUseHomeViewSource.mjs'
import { registerPluginMessages } from '../../../src/lib/i18n/pluginCatalog.ts'
import { messages } from '../web/i18n/index.ts'

registerPluginMessages(messages)

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '../../..')
const src = readFileSync(join(here, '../web/components/MineDevicesPanel.tsx'), 'utf8')
const settingsSrc = readFileSync(join(repoRoot, 'src/views/SettingsView.tsx'), 'utf8')
const readLinked = (file: string) =>
  readFileSync(join(repoRoot, 'plugins/node-linked/web/components', file), 'utf8')
const linkedPanel = readLinked('LinkedHomePanel.tsx')
const connectSheet = readLinked('LinkedConnectSheet.tsx')
const linked = [
  linkedPanel,
  connectSheet,
  readLinked('useLinkedPeerAppOpen.ts'),
  readLinked('useLinkedPeerSpaceMenu.ts'),
  readLinked('useLinkedInfoChrome.ts'),
  readLinked('linkedHomePanelShared.ts'),
].join('\n')
const linkedBridge = readFileSync(join(repoRoot, 'src/lib/linkedBridge.ts'), 'utf8')
const officialScan = readFileSync(
  join(repoRoot, 'plugins/node-hosted/web/components/OfficialNodesScanSection.tsx'),
  'utf8',
)
const discover = readFileSync(
  join(repoRoot, 'plugins/node-linked/web/components/LinkedDiscoverSelfSheet.tsx'),
  'utf8',
)
const claimBridge = readFileSync(
  join(repoRoot, 'plugins/node-mine/web/components/MineClaimHostBridge.tsx'),
  'utf8',
)
const claimModal = readFileSync(
  join(repoRoot, 'plugins/node-mine/web/components/MineClaimConsentModal.tsx'),
  'utf8',
)
const infoBar = readFileSync(join(repoRoot, 'src/components/HostHomeInfoBar.tsx'), 'utf8')
const inUse = readInUseHomeViewSource()
const menu = readFileSync(
  join(repoRoot, 'plugins/node-base/web/components/HomeDeviceMenu.tsx'),
  'utf8',
)
const intent = readFileSync(
  join(repoRoot, 'plugins/node-linked/web/home/linkedConnectIntent.ts'),
  'utf8',
)
const discoverIntent = readFileSync(
  join(repoRoot, 'plugins/node-linked/web/home/linkedDiscoverSelfIntent.ts'),
  'utf8',
)
const startClaim = readFileSync(
  join(repoRoot, 'plugins/node-mine/web/mineDevices/startMineClaim.ts'),
  'utf8',
)

describe('MineDevicesPanel', () => {
  it('lists names; settings is manage-only — no QR/paste join chrome', () => {
    assert.match(src, /DeviceRosterRow/)
    assert.match(src, /mine-devices-panel/)
    assert.match(src, /mine-devices-name/)
    assert.match(src, /listMineCircleDevices/)
    assert.match(src, /cancelMineJoin/)
    assert.match(src, /setMinePeerOrigin/)
    assert.doesNotMatch(src, /mine-devices-open-linked/)
    assert.doesNotMatch(src, /requestLinkedConnectOther/)
    assert.doesNotMatch(src, /joinMode/)
    assert.doesNotMatch(src, /mine-devices-pair-qr/)
    assert.doesNotMatch(src, /mine-devices-paste-input/)
    assert.doesNotMatch(src, /proposeMineJoinFromPairText/)
    assert.doesNotMatch(src, /buildLocalMineDevicePairText/)
    assert.doesNotMatch(src, /encodeJoinQrSvg/)
    assert.doesNotMatch(src, /joinMineDevice/)
    assert.doesNotMatch(src, /MineJoinConfirmModal/)
    assert.doesNotMatch(src, /mine-join-continue-/)
    assert.doesNotMatch(src, /CLOUD_SERVICE|cloud-cap|本机 \/ 桌面/)
    assert.match(settingsSrc, /device-connections/)
    assert.doesNotMatch(settingsSrc, /MineDevicesPanel/)
    assert.doesNotMatch(settingsSrc, /joinMode=\"none\"/)
    assert.doesNotMatch(src, /shareCompute|shareSensors|shareSession/)
  })
})

describe('LinkedHomePanel mine join', () => {
  it('mark-mine or just-paired opens confirm; pairing alone does not claim', () => {
    assert.match(linked, /MineJoinConfirmModal/)
    assert.match(linked, /startMineClaimRequest/)
    assert.match(linked, /mine-mark-mine-/)
    assert.match(linked, /settings\.mineDevices\.markMine/)
    assert.match(linked, /linked-home-peer-join-mine/)
    assert.match(linked, /settings\.mineDevices\.mineSection/)
    assert.match(linked, /settings\.mineDevices\.otherSection/)
    assert.doesNotMatch(linked, /joinMineDevice/)
    assert.doesNotMatch(linked, /confirmMineJoin/)
    const head = linked.match(
      /className="linked-home-peer-head"[\s\S]*?data-testid="linked-peer-trust"/,
    )?.[0]
    assert.ok(head)
    assert.match(head, /linked-home-peer-join-mine/)
    assert.match(head, /mine-mark-mine-/)
    assert.match(head, /peer\.paired && !mine/)
    const trust = linked.match(
      /data-testid="linked-peer-trust"[\s\S]*?linked-peer-forget-/,
    )?.[0]
    assert.ok(trust)
    assert.doesNotMatch(trust, /markMine|mine-mark-mine/)
    const justPaired = linked.match(
      /const justPaired = consumeJustPaired\(\)[\s\S]*?setMineJoinTarget\([\s\S]*?\}\)/,
    )?.[0]
    assert.ok(justPaired)
    assert.match(justPaired, /setMineJoinTarget/)
    assert.doesNotMatch(justPaired, /joinMineDevice|confirmMineJoin|startMineClaim/)
    const zhSettings = [
      'src/lib/i18n/locales/zh-CN/settings.ts',
      'plugins/node-linked/web/i18n/zh-CN.ts',
    ]
      .map((rel) => readFileSync(join(repoRoot, rel), 'utf8'))
      .join('\n')
    const enSettings = [
      'src/lib/i18n/locales/en/settings.ts',
      'plugins/node-linked/web/i18n/en.ts',
    ]
      .map((rel) => readFileSync(join(repoRoot, rel), 'utf8'))
      .join('\n')
    assert.match(zhSettings, /'settings\.mineDevices\.markMine': '加入我的设备'/)
    assert.match(enSettings, /'settings\.mineDevices\.markMine': 'Add to my devices'/)
    assert.match(zhSettings, /'settings\.mineDevices\.mineBadge': '我的设备'/)
    assert.match(enSettings, /'settings\.mineDevices\.mineBadge': 'My devices'/)
    assert.doesNotMatch(
      zhSettings,
      /'settings\.mineDevices\.markMine': '这是我的'/,
    )
  })
})

describe('discover self sheet has QR and copy', () => {
  it('QR + copy without transport toggles; connect sheet uses dual CTAs', () => {
    assert.match(discover, /linked-discover-self-sheet/)
    assert.match(discover, /linked-discover-self-qr/)
    assert.match(discover, /linked-discover-self-id/)
    assert.match(discover, /linked-discover-self-copy/)
    assert.match(discover, /linked-discover-self-close/)
    assert.match(discover, /linked-discover-self-open-hint/)
    assert.match(discover, /linked-home-sheet-panel--discover/)
    assert.match(discover, /linked-home-sheet-body/)
    assert.match(discover, /linked-discover-self-scroll/)
    assert.match(discover, /linked-home-sheet-scroll/)
    assert.match(discover, /linked-home-sheet-block--qr/)
    assert.match(discover, /shortCode/)
    assert.doesNotMatch(discover, /linked-discover-self-pair-string/)
    assert.doesNotMatch(discover, /linked-discover-self-hint/)
    assert.doesNotMatch(discover, /DiscoverTransportSwitch/)
    assert.doesNotMatch(discover, /SettingsToggleRow/)
    assert.doesNotMatch(discover, /exposeMe/)
    assert.match(linked, /linked-device-sheet-close/)
    assert.match(linked, /linked-home-sheet-panel--connect/)
    assert.match(linked, /linked-home-sheet-body/)
    assert.match(linked, /linked-connect-sheet-scroll/)
    assert.match(linked, /linked-home-sheet-scroll/)
    assert.match(linked, /linked-home-sheet-group/)
    assert.match(linked, /OfficialNodesScanSection/)
    assert.match(linked, /linked-connect-pair-actions/)
    assert.match(linked, /linked-connect-scan/)
    assert.match(linked, /linked-connect-show-code/)
    assert.match(linked, /linked-connect-open-hint/)
    assert.match(linked, /connectScanOther/)
    assert.match(linked, /connectShowMyCode/)
    assert.match(linked, /connectNearbyEmpty/)
    assert.match(linked, /showScanCard=\{false\}/)
    assert.doesNotMatch(linked, /DiscoverTransportSwitch/)
    assert.match(officialScan, /showScanCard/)
    assert.match(officialScan, /linked-connect-scan/)
    assert.match(officialScan, /linked-official-nodes/)
    assert.match(officialScan, /ownerBind === true/)
    assert.doesNotMatch(officialScan, /isOfficialHostedPeerOrigin/)
    const chromeZh = readFileSync(join(repoRoot, 'plugins/node-hosted/web/i18n/zh-CN.ts'), 'utf8')
    const chromeEn = readFileSync(join(repoRoot, 'plugins/node-hosted/web/i18n/en.ts'), 'utf8')
    assert.match(chromeZh, /officialNodesTitle': '常开设备'/)
    assert.match(chromeEn, /officialNodesTitle': 'Always-on devices'/)
    assert.doesNotMatch(chromeZh, /官方节点/)
    assert.doesNotMatch(chromeEn, /Official node/)
    const connectSheetJsx = connectSheet.match(/data-testid="linked-device-sheet"[\s\S]*/)?.[0]
    assert.ok(connectSheetJsx)
    assert.match(
      connectSheetJsx,
      /linked-connect-sheet-scroll[\s\S]*?linked-connect-pair-actions[\s\S]*?linked-home-sheet-group[\s\S]*?<OfficialNodesScanSection/,
    )
    assert.doesNotMatch(
      connectSheetJsx,
      /<OfficialNodesScanSection[\s\S]*?linked-connect-sheet-scroll/,
    )
    assert.match(connectSheetJsx, /BleDiscoverIcon|WifiDiscoverIcon/)
    assert.match(linked, /ensureDiscoverBleTransport/)
    assert.match(linked, /isLinkedDiscoverSessionActive/)
    assert.match(linked, /openSessionDiscoverChannels/)
    assert.match(linked, /lanOnlyDiscoverChannels/)
    assert.match(linked, /setReplicaExposed\(true\)/)
    assert.match(linked, /setReplicaExposed\(false\)/)
    assert.match(linked, /discoverSessionGenRef/)
    assert.match(linked, /stillThisSession/)
    assert.doesNotMatch(
      linked,
      /status\?\.bleAvailable === false[\s\S]*?lan_multicast/,
    )
    assert.match(linked, /openHostAppSettings/)
    const sheetCss = readFileSync(join(repoRoot, 'src/styles/in-use-home.css'), 'utf8')
    assert.match(sheetCss, /\.linked-home-sheet-scroll\.is-overflowing/)
    assert.match(sheetCss, /mask-image/)
    assert.match(sheetCss, /\.linked-home-sheet-pair-actions/)
    assert.match(sheetCss, /\.linked-home-sheet-pair-btn/)
    assert.doesNotMatch(
      sheetCss,
      /\.linked-home-sheet-block--qr\s*\{[^}]*flex:\s*1/s,
    )
    assert.match(linked, /hostScanQr/)
    assert.match(linked, /resolveHostScanAction/)
    assert.match(linked, /mineDevice/)
    assert.match(linked, /connectScannedPeer/)
    assert.doesNotMatch(linked, /noteReplicaPeer/)
    assert.match(linked, /scanNeedOrigin/)
    assert.match(
      linked,
      /const onConnectScan = useCallback\(async \(\) => \{[\s\S]*?connectScannedPeer[\s\S]*?pairRequested/,
    )
    assert.match(
      linked,
      /const onConnectScan = useCallback\(async \(\) => \{[\s\S]*?scanAbortRef/,
    )
    assert.match(discover, /buildLocalMineDevicePairText/)
    assert.match(discover, /encodeJoinQrSvg/)
    assert.match(discover, /joinQr\.ts/)
    assert.doesNotMatch(discover, /transferBridge/)
    assert.match(linked, /LinkedDiscoverSelfSheet/)
    assert.match(linked, /consumeLinkedDiscoverSelfRequest/)
    assert.match(linked, /shortCode=\{/)
    assert.match(linked, /sheetOccluded/)
    const mount = linkedPanel.match(/<LinkedConnectSheet\b[\s\S]*?\/>/)?.[0]
    assert.ok(mount)
    for (const prop of ['sheetHost', 'mineNode', 'sheetOpen', 'sheetOccluded']) {
      assert.ok(mount.includes(prop + '={' + prop + '}'), prop)
    }
    assert.match(
      connectSheet,
      /if \(!sheetHost \|\| mineNode \|\| !sheetOpen \|\| sheetOccluded\) return null/,
    )
    assert.match(
      linked,
      /sheetHost && discoverSelfOpen && !mineNode && !sheetOccluded/,
    )
    assert.match(linkedBridge, /sheetHost\?:/)
    assert.match(inUse, /sheetHost/)
    assert.doesNotMatch(src, /mine-devices-pair-qr/)
  })
})

describe('linked sheet chrome under modal', () => {
  it('sheet panel rounds all corners; no inset floating card padding', () => {
    const css = readFileSync(
      join(repoRoot, 'src/styles/in-use-home.css'),
      'utf8',
    )
    // 16px corners come from --radius-sheet. A top-only radius would leave a floating card.
    assert.match(
      css,
      /\.linked-home-sheet-panel\s*\{[^}]*border-radius:\s*var\(--radius-sheet\)\s*;/s,
    )
    assert.doesNotMatch(
      css,
      /\.linked-home-sheet-panel\s*\{[^}]*border-radius:\s*16px/s,
    )
    assert.doesNotMatch(
      css,
      /\.linked-home-sheet-panel\s*\{[^}]*border-radius:\s*16px\s+16px\s+0\s+0/s,
    )
    assert.match(css, /\.linked-home-sheet-backdrop[\s\S]*?var\(--color-scrim/)
    assert.doesNotMatch(
      css,
      /\.linked-home-sheet\s*\{[^}]*padding:\s*0 10px 12px/,
    )
  })
})

describe('mine claim consent gate', () => {
  it('host bridge shows safety copy; start path does not enter mine alone', () => {
    assert.match(claimBridge, /MineClaimConsentModal/)
    assert.match(claimBridge, /confirmMineJoin/)
    assert.match(claimBridge, /joinMineDevice/)
    assert.match(claimBridge, /acceptMineClaim/)
    assert.match(claimModal, /mine-claim-consent-modal/)
    assert.match(claimModal, /mine-claim-consent-warn/)
    assert.match(claimModal, /chrome\.home\.mineClaimIncomingWarn/)
    assert.match(startClaim, /proposeMineJoin/)
    assert.match(startClaim, /requestMineClaim/)
    assert.doesNotMatch(startClaim, /confirmMineJoin|joinMineDevice/)
  })
})

describe('bottom device menu + read-only tip', () => {
  it('menu has discover/connect/manage-remove; tip has no expose/connect actions', () => {
    assert.match(menu, /home-device-menu/)
    assert.match(menu, /home-device-menu-group/)
    assert.match(menu, /row\.kind === 'local' \|\| row\.kind === 'mine'/)
    assert.match(menu, /labelKey: 'chrome\.home\.deviceKindMine'/)
    assert.match(menu, /labelKey: 'chrome\.home\.deviceKindOther'/)
    assert.doesNotMatch(menu, /deviceKindLocal/)
    assert.doesNotMatch(menu, /kind: 'local'/)
    assert.match(menu, /home-device-menu-scroll/)
    assert.match(menu, /home-device-discover-self/)
    assert.match(menu, /home-device-connect-other/)
    assert.match(menu, /home-device-manage/)
    assert.match(menu, /home-device-remove-/)
    assert.match(menu, /onRemove/)
    assert.match(menu, /chrome\.home\.deviceManage/)
    assert.match(menu, /chrome\.home\.removeDevice/)
    assert.match(menu, /requestLinkedDiscoverSelf/)
    assert.match(menu, /requestLinkedConnectOther/)
    assert.match(inUse, /publishHomeDeviceDock/)
    assert.match(inUse, /selectHomeDevice/)
    assert.match(inUse, /removeHomeDevice/)
    assert.doesNotMatch(inUse, /deviceMenu=\{/)
    const chrome = readFileSync(join(repoRoot, 'src/components/HomePagerChrome.tsx'), 'utf8')
    assert.doesNotMatch(chrome, /deviceMenu/)
    assert.doesNotMatch(chrome, /home-scope-mine/)
    assert.doesNotMatch(chrome, /home-scope-linked/)
    assert.match(infoBar, /linked-current-device/)
    assert.match(infoBar, /host-home-info-linked-main--static/)
    assert.doesNotMatch(infoBar, /home-info-discover-mode/)
    assert.doesNotMatch(infoBar, /discoverModeI18nKey/)
    assert.doesNotMatch(infoBar, /linkedChrome\.discoverMode/)
    assert.doesNotMatch(discover, /linked-discover-self-mode/)
    assert.doesNotMatch(discover, /DiscoverTransportSwitch/)
    assert.doesNotMatch(linked, /DiscoverTransportSwitch/)
    assert.match(linked, /setReplicaDiscoverChannels/)
    assert.doesNotMatch(inUse, /sheetHostChrome/)
    assert.doesNotMatch(infoBar, /linked-expose-toggle/)
    assert.doesNotMatch(infoBar, /onOpenDiscoverSelf/)
    assert.doesNotMatch(infoBar, /onConnectOther/)
    assert.doesNotMatch(linked, /linked-home-empty-actions/)
    assert.match(linked, /linked-home-empty-hint/)
    assert.doesNotMatch(linked, /linked-open-tier-own/)
    assert.doesNotMatch(linked, /linked-open-tier-peer/)
    assert.match(discoverIntent, /requestLinkedDiscoverSelf/)
    assert.match(intent, /requestLinkedConnectOther/)
    assert.doesNotMatch(discoverIntent, /saveHomeScope\('linked'\)/)
    assert.doesNotMatch(intent, /saveHomeScope\('linked'\)/)
    assert.match(inUse, /home-linked-sheet-host/)
    assert.match(inUse, /sheetHost/)
    assert.match(inUse, /dismissTopOverlay/)
    assert.doesNotMatch(discover, /pushOverlayBack/)
    assert.match(linked, /pushOverlayBack/)
    assert.match(linked, /linked-home-sheet/)
    assert.match(linked, /useLayoutEffect/)
    assert.match(linked, /!sheetHost \|\| mineNode/)
    assert.match(linked, /ensureReplicaStarted/)
    assert.match(linked, /HostToast/)
    assert.match(linked, /reportError/)
  })
})

describe('linked vertical device pages', () => {
  it('home mounts snap pages with horizontal-only icon drag', () => {
    assert.match(inUse, /linked-home-nodes/)
    assert.doesNotMatch(inUse, /linked-home-node-wheel/)
    assert.doesNotMatch(inUse, /HomeNodeWheel/)
    assert.doesNotMatch(inUse, /mine-home-node-wheel/)
    assert.match(inUse, /in-use-home--linked-nodes/)
    assert.match(inUse, /chromeOnly=\{hasLinkedNodes\}/)
    assert.match(inUse, /mineNodeOrigin=\{origin\}/)
    assert.match(inUse, /bindHomeNodeSnapScroller/)
    assert.doesNotMatch(inUse, /dragAxis/)
    assert.doesNotMatch(inUse, /behavior:\s*['"]smooth['"]/)
    assert.match(linked, /chromeOnly/)
    assert.match(inUse, /sheetHost/)
    assert.match(intent, /requestLinkedConnectOther/)
    assert.match(intent, /consumeLinkedConnectOtherRequest/)
  })

  it('mine swipe pages subscribe to circle writes (not only pane mount)', () => {
    assert.match(inUse, /subscribeMineDevices/)
    assert.match(
      inUse,
      /selectHomeDevice[\s\S]*?listMineHomePeerDevices\(\)[\s\S]*?setMinePeers/,
    )
    const css = readFileSync(
      join(repoRoot, 'src/styles/in-use-home.css'),
      'utf8',
    )
    assert.doesNotMatch(css, /\.home-node-wheel\s*\{/)
    assert.match(css, /\.mine-home-nodes\s*\{/)
  })
})

describe('mine join default name', () => {
  it('confirm modal and claim bridge strip technical ids', () => {
    const modal = readFileSync(
      join(repoRoot, 'plugins/node-nearby/web/components/MineJoinConfirmModal.tsx'),
      'utf8',
    )
    const claim = readFileSync(
      join(repoRoot, 'plugins/node-mine/web/components/MineClaimHostBridge.tsx'),
      'utf8',
    )
    const bridge = readFileSync(
      join(repoRoot, 'plugins/node-nearby/web/nativeBridge.ts'),
      'utf8',
    )
    assert.match(modal, /pickFriendlyDeviceName/)
    assert.match(modal, /skipShortCode:\s*true/)
    assert.match(claim, /pickFriendlyDeviceName/)
    assert.match(bridge, /Never fall back to origin URL/)
    assert.doesNotMatch(
      bridge,
      /fromDisplayName:\s*String\(row\.from_display_name[\s\S]{0,80}\|\|\s*fromOrigin/,
    )
  })
})

describe('host scan mine device', () => {
  it('home scan routes mineDevice to claim request, not one-shot join', () => {
    const host = readFileSync(join(repoRoot, 'src/app/HostSwipePage.tsx'), 'utf8')
    assert.match(host, /mineDevice/)
    assert.match(host, /MineJoinConfirmModal/)
    assert.match(host, /startMineClaimRequest/)
    assert.match(host, /MineClaimHostBridge/)
    assert.match(host, /PairOfferHostBridge/)
    assert.match(host, /HostedPairOfferHostBridge/)
    assert.doesNotMatch(host, /joinMineDevice/)
  })
})

describe('device management chrome', () => {
  const readSrc = (rel: string) => readFileSync(join(repoRoot, rel), 'utf8')
  const confirm = readSrc('src/components/DeviceRemoveConfirm.tsx')
  const toggle = readSrc('src/components/SettingsToggleRow.tsx')
  const css = readSrc('src/styles/in-use-home.css')

  it('every remove / forget path goes through the shared confirm', () => {
    assert.match(confirm, /danger/)
    assert.match(confirm, /device-remove-confirm-ok/)
    for (const [name, text] of [
      ['menu', menu],
      ['settings', src],
      ['official nodes', officialScan],
      ['connect sheet', linked],
    ] as const) {
      assert.match(text, /DeviceRemoveConfirm/, `${name} must confirm`)
    }
    // Direct, unconfirmed removal calls must not return.
    assert.doesNotMatch(menu, /onClick=\{[^}]*onRemove\(row\)/)
    assert.doesNotMatch(
      officialScan,
      /onClick=\{\(\) => \{\s*removeMineDevice/,
    )
    assert.doesNotMatch(
      linked,
      /title=\{t\('library\.runStore\.forgetDevice'\)\}\s*onClick=\{\(\) => \{\s*try/,
    )
  })

  it('menu shows status, current mark, and a distinct primary connect action', () => {
    assert.match(menu, /home-device-row-status/)
    assert.match(menu, /home-device-menu-row-check/)
    assert.match(menu, /home-device-menu-action--primary/)
    assert.match(menu, /home-device-menu-action-pair/)
    assert.match(menu, /renameMineDevice/)
    assert.match(css, /\.home-device-menu-action--primary\s*\{/)
    assert.match(css, /\.home-device-menu-action-pair\s*>\s*\.home-device-menu-action\s*\{[^}]*flex:\s*1 1 0/s)
  })

  it('connect sheet: both entries have icons; trust block sits behind one fixed toggle', () => {
    assert.match(linked, /QrCodeIcon/)
    assert.match(linked, /linked-home-sheet-pair-btn--primary/)
    assert.match(linked, /linked-peer-details-/)
    assert.match(linked, /peer\.paired && expanded/)
    const toggleBtns = linked.match(/linked-home-peer-details-toggle/g) ?? []
    assert.equal(toggleBtns.length, 1)
    assert.match(css, /\.linked-home-peer-details-toggle\s*\{[^}]*min-height:\s*52px/s)
  })

  it('settings panel uses the switch row, not bare checkboxes', () => {
    assert.match(src, /SettingsToggleRow/)
    assert.doesNotMatch(src, /type="checkbox"/)
    assert.match(toggle, /data-testid=\{testId\}/)
    assert.match(src, /DeviceRenameModal/)
  })
})

describe('MineDevicesPanel share group is contribution-driven', () => {
  it('has no hard-coded share literals; toggles come from mesh.direction contributions', () => {
    assert.doesNotMatch(src, /allowCompute/)
    assert.doesNotMatch(src, /allowSensors/)
    assert.doesNotMatch(src, /allowSession/)
    assert.doesNotMatch(src, /mine-host-share-compute/)
    assert.match(src, /listMeshShareToggles/)
    assert.match(src, /subscribeHostPlugins/)
    assert.match(src, /collectHostRuntimeInput/)
    assert.match(src, /settings\.mineDevices\.shareTitle/)
    assert.match(src, /saveMineHostSharePrefs\(\{ \[toggle\.pref\]: next \}\)/)
  })
})

it('MineDevicesPanel subscribes to the device store and reports removal failures', () => {
  assert.match(src, /return subscribeMineDevices\(refresh\)/)
  assert.doesNotMatch(src, /replica stopped/)
  assert.match(src, /onError\?\.\(recordAndSoftMessage\(err/)
})
