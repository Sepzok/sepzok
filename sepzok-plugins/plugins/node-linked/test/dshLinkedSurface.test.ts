import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '../../..')

describe('DSH linked / cloud admin surfaces', () => {
  it('mine admin mounts objects + devices(no paste) + hub guide, not OnlineConnectionPage', () => {
    const mineAdmin = readFileSync(
      join(root, 'plugins/node-mine/web/dsh/DshMineAdminApp.tsx'),
      'utf8',
    )
    const guide = readFileSync(join(root, 'src/dsh/DshCloudGuideApp.tsx'), 'utf8')
    assert.match(mineAdmin, /MineObjectsPanel/)
    assert.match(mineAdmin, /dsh-mine-admin-objects/)
    assert.match(mineAdmin, /MineDevicesPanel/)
    const panel = readFileSync(
      join(root, 'plugins/node-mine/web/components/MineDevicesPanel.tsx'),
      'utf8',
    )
    assert.doesNotMatch(mineAdmin, /joinMode/)
    assert.doesNotMatch(panel, /requestLinkedConnectOther|openLinkedConnect/)
    assert.match(mineAdmin, /DshCloudGuideApp/)
    assert.match(mineAdmin, /dshCloudGuide\.css/)
    assert.match(mineAdmin, /dsh-mine-admin-devices/)
    assert.match(mineAdmin, /dsh-mine-admin-hub/)
    assert.doesNotMatch(mineAdmin, /OnlineConnectionPage/)
    assert.doesNotMatch(guide, /MineDevicesPanel/)
    assert.doesNotMatch(guide, /MineObjectsPanel/)
    assert.match(guide, /cloudGuidePrompt/)
    assert.match(guide, /dsh-cloud-guide-root/)
    assert.match(guide, /dsh-cloud-local-retired/)
    assert.match(guide, /LocalMineRetired|dsh\.cloudGuide\.local\.retired/)
    assert.doesNotMatch(guide, /startMineLocalHost/)
    assert.doesNotMatch(guide, /stopMineLocalHost/)
    assert.doesNotMatch(guide, /dsh-cloud-local-toggle/)
    assert.match(guide, /dsh-cloud-prompt-toggle/)
    assert.doesNotMatch(guide, /sepzok-mine/)
    assert.doesNotMatch(guide, /connectUrl[\s\S]{0,180}target="_blank"/)
  })

  it('does not ship a browser mineLocalHost client for Vite mine start', () => {
    assert.equal(existsSync(join(root, 'src/dsh/mineLocalHost.ts')), false)
    const guide = readFileSync(join(root, 'src/dsh/DshCloudGuideApp.tsx'), 'utf8')
    assert.doesNotMatch(guide, /mineLocalHost/)
    assert.doesNotMatch(guide, /\/__sepzok_dsh\/mine\//)
  })

  it('linked admin mounts LinkedHomePanel only (mine devices stay in settings)', () => {
    const linkedAdmin = readFileSync(join(here, '../web/dsh/DshLinkedAdminApp.tsx'), 'utf8')
    assert.match(linkedAdmin, /LinkedHomePanel/)
    assert.doesNotMatch(linkedAdmin, /MineDevicesPanel/)
    assert.doesNotMatch(linkedAdmin, /ensureLocalMineDevice/)
    assert.doesNotMatch(linkedAdmin, /dsh-linked-admin-mine/)
    assert.doesNotMatch(linkedAdmin, /NearbyStoreSyncPanel/)
    assert.doesNotMatch(linkedAdmin, /CLOUD_SERVICE|本机 \/ 桌面 \/ 云端/)
  })

  it('pair / claim host bridges mount once on linked admin, not rail', () => {
    const linkedAdmin = readFileSync(join(here, '../web/dsh/DshLinkedAdminApp.tsx'), 'utf8')
    const linkedRail = readFileSync(join(here, '../web/dsh/DshLinkedRailApp.tsx'), 'utf8')
    assert.match(linkedAdmin, /<PairOfferHostBridge/)
    assert.match(linkedAdmin, /<HostedPairOfferHostBridge/)
    assert.match(linkedAdmin, /<MineClaimHostBridge/)
    assert.doesNotMatch(linkedRail, /import\s*\{[^}]*PairOfferHostBridge/)
    assert.doesNotMatch(linkedRail, /import\s*\{[^}]*HostedPairOfferHostBridge/)
    assert.doesNotMatch(linkedRail, /import\s*\{[^}]*MineClaimHostBridge/)
    assert.doesNotMatch(linkedRail, /<PairOfferHostBridge/)
    assert.doesNotMatch(linkedRail, /<HostedPairOfferHostBridge/)
    assert.doesNotMatch(linkedRail, /<MineClaimHostBridge/)
  })

  it('DSH linked admin tab chrome is 互联, not mine-device management', () => {
    const tab = readFileSync(
      join(root, 'apps/dsh-desktop/src/client/LinkedAdminTabBody.tsx'),
      'utf8',
    )
    const tabs = readFileSync(
      join(root, 'apps/dsh-desktop/src/client/scopeAdminTabs.ts'),
      'utf8',
    )
    const locales = readFileSync(
      join(root, 'apps/dsh-desktop/src/client/locales.ts'),
      'utf8',
    )
    assert.match(tab, /linked-admin-tab/)
    assert.match(tab, /linkedAdminUrl/)
    assert.match(tab, /chrome\.linkedHeading/)
    assert.match(tabs, /LINKED_ADMIN_TAB/)
    assert.match(tabs, /tab\.linked/)
    assert.match(locales, /'tab\.linked': '互联'/)
    assert.match(locales, /'frame\.linkedAdmin': '互联 · 管理'/)
    assert.doesNotMatch(locales, /'frame\.linkedAdmin': '本人设备/)
  })

  it('LinkedHomePanel DSH boot skips runStore.unavailable copy', () => {
    const panel = readFileSync(
      join(root, 'plugins/node-linked/web/components/LinkedHomePanel.tsx'),
      'utf8',
    )
    const boot = readFileSync(
      join(root, 'src/lib/dshDesktopBoot.ts'),
      'utf8',
    )
    assert.match(boot, /isDshDesktopLinkedHostBoot/)
    assert.match(boot, /isDshDesktopDesktopBoot/)
    assert.match(boot, /isDshDesktopHomeBoot/)
    assert.match(boot, /__sepzok_replica/)
    assert.match(panel, /isDshDesktopLinkedHostBoot/)
    assert.match(panel, /DshLinkedNeedDesktopPanel/)
    assert.match(panel, /probeWebReplicaSidecar/)
    assert.match(panel, /dsh\.linked\.needDesktop/)
    assert.match(panel, /dsh-linked-leave-home/)
    assert.match(panel, /saveHomeScope\('mine'\)/)
    assert.doesNotMatch(panel, /dsh-linked-copy-prompt/)
    assert.doesNotMatch(
      panel,
      /isDshDesktopLinkedAdminBoot\(\)\s*\|\|\s*isDshDesktopLinkedRailBoot\(\)/,
    )
  })

  it('home launcher pins pager chrome above linked/cloud guide bodies', () => {
    const css = readFileSync(join(root, 'src/styles/in-use-home.css'), 'utf8')
    const home = readFileSync(join(root, 'src/dsh/DshHomeApp.tsx'), 'utf8')
    assert.match(
      css,
      /\.host-page\.in-use-home--launcher\s*\{[\s\S]*?height:\s*100%/,
    )
    assert.match(
      css,
      /\.host-page\.in-use-home--launcher\s*\{[\s\S]*?overflow:\s*hidden/,
    )
    assert.match(
      css,
      /\.host-page\.in-use-home--launcher\s*\{[\s\S]*?min-height:\s*0/,
    )
    assert.match(css, /\.linked-home-body\s*\{[\s\S]*?overflow:\s*auto/)
    assert.match(home, /flex:\s*['"]1 1 auto['"]/)
    assert.match(home, /InUseHomeView/)
  })
})
