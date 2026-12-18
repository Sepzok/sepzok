import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('sepzok-dsh-saas contract', () => {
  it('space id is sepzok:saas and title is 随造节点', () => {
    const src = readFileSync(join(root, 'src/client/index.tsx'), 'utf8')
    assert.match(src, /SAAS_PROJECT_ID = 'sepzok:saas'/)
    assert.doesNotMatch(src, /LIGHT_APPS_PROJECT_ID|sepzok:light-apps['"]/)
    const locales = readFileSync(join(root, 'src/client/locales.ts'), 'utf8')
    assert.match(locales, /'space\.title': '节点名单'/)
    assert.match(locales, /'space\.title': 'Node list'/)
    assert.match(locales, /'empty': '还没有节点'/)
    assert.match(locales, /'create': '新建节点'/)
    assert.match(locales, /'start': '启动'/)
    assert.match(locales, /'stop': '停止'/)
    assert.match(locales, /'code': '连接码'/)
  })

  it('view walks create → start → code path with QR + string', () => {
    const view = readFileSync(join(root, 'src/client/SaasView.tsx'), 'utf8')
    assert.match(view, /createService\(/)
    assert.match(view, /startService\(/)
    assert.match(view, /fetchCode\(/)
    assert.match(view, /navigator\.clipboard\.writeText/)
    assert.match(view, /form\.nameHint/)
    assert.match(view, /status\.failed/)
    assert.match(view, /encodeCodeQrSvg/)
    assert.match(view, /sepzok-saas-code-qr/)
    assert.match(view, /sepzok-saas-code-preview/)
    assert.doesNotMatch(view, /fetchPairInbox|PairIncomingModal/)
    const qr = readFileSync(join(root, 'src/client/codeQr.ts'), 'utf8')
    assert.match(qr, /from 'uqr'/)
    assert.match(qr, /encodeCodeQrSvg/)
  })

  it('pair door is one plugin-level shell.overlay with its own poller', () => {
    const overlay = readFileSync(
      join(root, 'src/client/PairInboxOverlay.tsx'),
      'utf8',
    )
    assert.match(overlay, /createPortal/)
    assert.match(overlay, /document\.body/)
    assert.match(overlay, /sepzok-saas-pair-modal/)
    const store = readFileSync(join(root, 'src/client/pairInboxStore.ts'), 'utf8')
    assert.match(store, /fetchPairInbox/)
    assert.match(store, /acceptPairOffer/)
    assert.match(store, /rejectPairOffer/)
    const index = readFileSync(join(root, 'src/client/index.tsx'), 'utf8')
    assert.match(index, /shell\.overlay/)
    assert.match(index, /startPairInbox\(\)/)
    for (const f of ['SaasView.tsx', 'SpaceNodeSection.tsx']) {
      const src = readFileSync(join(root, 'src/client', f), 'utf8')
      assert.doesNotMatch(src, /fetchPairInbox|PairIncomingModal|acceptPairOffer/)
    }
    const css = readFileSync(join(root, 'src/client/styles.css'), 'utf8')
    assert.match(css, /\.sepzok-saas-pair-modal[\s\S]*z-index:\s*12000/)
  })

  it('built client registers ModuleLoader and saas id', () => {
    const client = readFileSync(join(root, 'lib/client.js'), 'utf8')
    assert.match(client, /window\.__ModuleLoader__\.load/)
    assert.match(client, /sepzok:saas/)
    assert.match(client, /sepzok-saas-code-qr/)
    assert.match(client, /sepzok-node-home/)
    assert.match(client, /createPortal/)
    assert.match(client, /sepzok-saas-pair-modal/)
    assert.match(client, /sepzok-vite-host/)
    assert.match(client, /host-down-start/)
    assert.doesNotMatch(client, /随造宿主未就绪/)
    assert.doesNotMatch(client, /mineLocal|ChildProcess/)
  })

  it('node home registered; enable UI is menu-only (no dashboard block)', () => {
    const index = readFileSync(join(root, 'src/client/index.tsx'), 'utf8')
    assert.doesNotMatch(index, /registerSpaceDashboardSection\?\.\(/)
    assert.doesNotMatch(index, /sepzok-space-node/)
    assert.match(index, /registerProjectAddonView/)
    assert.match(index, /NODE_HOME_VIEW_ID/)
    const section = readFileSync(join(root, 'src/client/SpaceNodeSection.tsx'), 'utf8')
    assert.match(section, /ensureSpaceService/)
    assert.match(section, /sepzok-space-node-enable/)
    assert.match(section, /EXCLUDED/)
    assert.match(section, /sepzok:saas/)
    assert.doesNotMatch(section, /light-apps/)
    const home = readFileSync(join(root, 'src/client/NodeHomeView.tsx'), 'utf8')
    assert.match(home, /sepzok-node-home-grid/)
    assert.match(home, /sepzok-node-home-back/)
    assert.match(home, /sepzok-node-home-layout/)
    assert.match(home, /layoutGrid|layoutList|setLayout/)
  })

  it('mine peer menu grid is one shared host component', () => {
    const repo = join(root, '../..')
    const grid = readFileSync(
      join(repo, 'plugins/node-mine/web/components/MinePeerMenuGrid.tsx'),
      'utf8',
    )
    assert.match(grid, /data-testid="mine-peer-menu-grid"/)
    assert.match(grid, /mine-peer-menu-tiles/)
    assert.match(grid, /mine-peer-menu-list/)
    assert.doesNotMatch(grid, /data-fixture/)
    const linked = readFileSync(
      join(repo, 'plugins/node-linked/web/components/LinkedHomePanel.tsx'),
      'utf8',
    )
    assert.match(linked, /from '\.\.\/\.\.\/\.\.\/\.\.\/src\/lib\/hostNodeSurfaces\.ts'/)
    assert.match(linked, /<MinePeerMenuGrid/)
    const boot = readFileSync(join(repo, 'src/main.tsx'), 'utf8')
    assert.match(boot, /installHostUnits\(HOST_PLUGIN_UNITS, \['node\.hosted', 'node\.mine'\]\)/)
    assert.match(
      boot,
      /installHostUnits\(HOST_PLUGIN_UNITS, \[\s*'node\.linked',\s*'node\.mine',\s*'node\.nearby',\s*\]\)/,
    )
    const lab = readFileSync(
      join(repo, 'plugins/node-hosted/web/dsh/DshSaasLabApp.tsx'),
      'utf8',
    )
    assert.match(lab, /MinePeerMenuGrid/)
    assert.match(lab, /SpaceNodeSection/)
    assert.match(lab, /sepzok-space-node-enable|openHomeOnEnable=\{false\}/)
    assert.doesNotMatch(lab, /data-fixture/)
  })

  it('package injects dsh-session-view only', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    assert.deepEqual(pkg.dsh.client.inject, ['dsh-session-view'])
  })

  it('bundle patch inserts sepzok-dsh-saas into the profile plugin list', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
    const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
    assert.match(patch, /id:\s*sepzok-dsh-saas/)
    assert.match(patch, /name:\s*sepzok-dsh-saas/)
  })

  it('saas API targets Vite host base like desktop', () => {
    const api = readFileSync(join(root, 'src/client/api.ts'), 'utf8')
    assert.match(api, /dsh-desktop\.hostBase/)
    assert.match(api, /127\.0\.0\.1:5173/)
    assert.match(api, /__sepzok_saas/)
  })
})
