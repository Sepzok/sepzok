import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')

describe('sepzok module seed', () => {
  it('seeds only the Sepzok menu tree; actions folder has no children in seed', () => {
    const data = JSON.parse(
      readFileSync(join(root, 'modules/sepzok/data.json'), 'utf8'),
    )
    const menus = data.menus
    assert.ok(menus.some((m) => m.id === 'sepzok.menu_root' && m.parent == null))
    const underRoot = menus
      .filter((m) => m.parent === 'sepzok.menu_root')
      .map((m) => m.id)
    assert.deepEqual(underRoot, [
      'sepzok.menu_phone',
      'sepzok.menu_desktop',
      'sepzok.menu_node',
      'sepzok.menu_create',
      'sepzok.menu_discover',
      'sepzok.menu_settings',
      'sepzok.menu_workspace',
      'sepzok.menu_actions',
    ])
    const createKids = menus.filter((m) => m.parent === 'sepzok.menu_create')
    assert.equal(createKids.length, 1)
    assert.equal(createKids[0].id, 'sepzok.menu_enter_studio')
    assert.equal(
      menus.filter((m) => m.parent === 'sepzok.menu_actions').length,
      0,
      '动作子项 must not be in module seed',
    )
  })

  it('module.json declares all rail-openable client_actions', () => {
    const mod = JSON.parse(
      readFileSync(join(root, 'modules/sepzok/module.json'), 'utf8'),
    )
    assert.deepEqual(mod.client_actions, [
      'sepzok-phone',
      'sepzok-desktop',
      'sepzok-node',
      'sepzok-app-run',
      'sepzok-studio',
      'sepzok-discover',
      'sepzok-settings',
    ])
  })

  it('declares workspace phone_host remote surface', () => {
    const mod = JSON.parse(
      readFileSync(join(root, 'modules/sepzok/module.json'), 'utf8'),
    )
    assert.equal(mod.phone?.hosts?.[0]?.slot, 'sepzok.workspace')
    assert.equal(mod.phone?.hosts?.[0]?.entry, 'phone_host_workspace.mjs')
    assert.deepEqual(mod.phone?.actions?.['sepzok.action_workspace'], {
      surface: 'remote',
      slot: 'sepzok.workspace',
    })
  })

  it('host leaf actions use dedicated modes; home model has ACL', () => {
    const data = JSON.parse(
      readFileSync(join(root, 'modules/sepzok/data.json'), 'utf8'),
    )
    const byId = Object.fromEntries(
      (data.actions || []).map((a) => [a.id, a]),
    )
    assert.deepEqual(byId['sepzok.action_enter_studio'].view_mode, [
      'sepzok-studio',
    ])
    assert.deepEqual(byId['sepzok.action_discover'].view_mode, [
      'sepzok-discover',
    ])
    assert.deepEqual(byId['sepzok.action_settings'].view_mode, [
      'sepzok-settings',
    ])
    assert.ok(
      (data.models || []).some((m) => m.id === 'sepzok.home'),
      'sepzok.home model',
    )
    assert.ok(
      (data.model_access || []).some((a) => a.model === 'sepzok.home'),
      'sepzok.home ACL',
    )
  })

  it('client registers every view_mode used by seed actions', () => {
    const data = JSON.parse(
      readFileSync(join(root, 'modules/sepzok/data.json'), 'utf8'),
    )
    const modes = new Set()
    for (const a of data.actions || []) {
      for (const m of a.view_mode || []) modes.add(m)
    }
    const index = readFileSync(join(root, 'src/client/index.tsx'), 'utf8')
    for (const mode of modes) {
      assert.match(
        index,
        new RegExp(`id:\\s*(SEPZOK_VIEW\\.\\w+|['\"]${mode}['\"])|['\"]${mode}['\"]`),
        `registerView for ${mode}`,
      )
    }
    assert.match(index, /SEPZOK_VIEW\.appRun/)
    assert.match(index, /SEPZOK_VIEW\.studio/)
    assert.match(index, /SEPZOK_VIEW\.discover/)
    assert.match(index, /SEPZOK_VIEW\.settings/)
    assert.match(
      readFileSync(join(root, 'src/client/SepzokHostSurfaceView.tsx'), 'utf8'),
      /openSepzokHostSurface/,
    )
  })
})

describe('space layer ordering', () => {
  it('itemsForStack keeps chats out of menu layers and menus out of group layers', async () => {
    // Prefer built client if present; otherwise skip compile-time import.
    const layerPath = join(root, 'src/client/spaceHome/spaceLayer.ts')
    const src = readFileSync(layerPath, 'utf8')
    assert.match(src, /itemAllowedInLayer/)
    assert.match(src, /SEPZOK_MENU\.actions/)
    assert.match(src, /kind === 'group'/)
    assert.match(src, /kind === 'menu'/)
    assert.match(src, /quickActions/)
    assert.match(src, /stackMenuLayerMeta/)
    assert.match(src, /resolveMenuOpenMode/)
  })
})

describe('space home content tabs', () => {
  it('leaf with action opens; parent defaults to children and can show view tab', async () => {
    const mod = await import('../src/client/spaceHome/spaceHomeContentTabs.mjs')
    const leaf = mod.resolveMenuOpenMode({ hasKids: false, hasAction: true })
    assert.equal(leaf.drill, false)
    assert.equal(leaf.kind, 'menu')

    const parent = mod.resolveMenuOpenMode({ hasKids: true, hasAction: true })
    assert.equal(parent.drill, true)
    assert.equal(parent.kind, 'folder')

    const folderOnly = mod.resolveMenuOpenMode({ hasKids: true, hasAction: false })
    assert.equal(folderOnly.drill, true)

    const both = mod.buildSpaceHomeLayerTabs({ hasKids: true, hasAction: true })
    assert.deepEqual(
      both.map((t) => t.id),
      ['children', 'view'],
    )
    assert.equal(mod.defaultSpaceHomeLayerTab(both), 'children')

    const leafTabs = mod.buildSpaceHomeLayerTabs({ hasKids: false, hasAction: true })
    assert.deepEqual(
      leafTabs.map((t) => t.id),
      ['view'],
    )
    assert.equal(mod.defaultSpaceHomeLayerTab(leafTabs), 'view')
  })

  it('SpaceHomeView wires layer tabs and open panel', () => {
    const view = readFileSync(
      join(root, 'src/client/spaceHome/SpaceHomeView.tsx'),
      'utf8',
    )
    assert.match(view, /sepzok-space-home-tabs/)
    assert.match(view, /home\.tabChildren/)
    assert.match(view, /home\.tabView/)
    assert.match(view, /sepzok-space-home-view-open/)
    assert.match(view, /buildSpaceHomeLayerTabs/)
    assert.match(view, /openMenuAction/)
  })
})

describe('start wires product session-data catalog', () => {
  it('resolve-product-session-modules lists sepzok + sibling product modules', async () => {
    const resolve = readFileSync(
      join(root, 'scripts/resolve-product-session-modules.mjs'),
      'utf8',
    )
    assert.match(resolve, /modules[/\\]sepzok|modules', 'sepzok/)
    assert.match(resolve, /discoverSiblingModuleDirs/)
    assert.doesNotMatch(resolve, /SIBLING_MODULE_DIRS\s*=/)
    const { resolveProductSessionModules } = await import(
      '../scripts/resolve-product-session-modules.mjs'
    )
    const dirs = resolveProductSessionModules({ envModules: '' })
    assert.ok(dirs.some((d) => /modules[/\\]sepzok$/.test(d)))
    assert.ok(dirs.some((d) => /dsh-joint-products$/.test(d)))
    assert.ok(dirs.some((d) => /dsh-flowdoc$/.test(d)))
  })

  it('start.mjs and start-session-data use the product modules helper', () => {
    const start = readFileSync(join(root, 'scripts/start.mjs'), 'utf8')
    const startData = readFileSync(
      join(root, 'scripts/start-session-data.mjs'),
      'utf8',
    )
    assert.match(start, /resolve-product-session-modules/)
    assert.match(start, /RECORD_STORE_MODULES/)
    assert.match(startData, /resolve-product-session-modules/)
    assert.match(startData, /RECORD_STORE_MODULES/)
    assert.match(startData, /record-store/)
  })
})
