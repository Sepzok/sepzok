import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('client bundle registers ModuleLoader and space home views', () => {
  const client = fs.readFileSync(path.join(root, 'lib', 'client.js'), 'utf8')
  assert.match(client, /window\.__ModuleLoader__\.load/)
  assert.match(client, /sepzok-phone/)
  assert.match(client, /sepzok-desktop/)
  assert.match(client, /sepzok-node/)
  assert.match(client, /Sepzok/)
  assert.match(client, /\\u968[Ff]\\u9020/)
  assert.match(client, /sepzok-space-home/)
  assert.match(client, /registerFolderContributor/)
  assert.match(client, /shell\.overlay/)
  assert.match(client, /surfaceColumns:\s*2/)
  assert.match(client, /surfaceColumns:\s*1/)
  assert.doesNotMatch(client, /layoutMode:\s*["']two-pane["']/)
  assert.doesNotMatch(client, /layoutMode:\s*["']three-pane["']/)
  assert.doesNotMatch(client, /127\.0\.0\.1:4541/)
  assert.doesNotMatch(client, /^\s*import\s/m)
})

test('no parallel light-apps root; module seed + space home', () => {
  const contributor = fs.readFileSync(
    path.join(root, 'src', 'client', 'lightAppsContributor.ts'),
    'utf8',
  )
  const index = fs.readFileSync(path.join(root, 'src', 'client', 'index.tsx'), 'utf8')
  const light = fs.readFileSync(
    path.join(root, 'src', 'client', 'LightAppView.tsx'),
    'utf8',
  )
  const desktop = fs.readFileSync(
    path.join(root, 'src', 'client', 'SepzokDesktopView.tsx'),
    'utf8',
  )
  assert.match(contributor, /LIGHT_APP_VIEW_ID = 'sepzok-phone'/)
  assert.match(contributor, /SEPZOK_NODE_VIEW_ID/)
  assert.match(contributor, /rootProjects\(\)\s*\{\s*return \[\]/)
  assert.match(index, /SpaceHomeShell|LightAppView/)
  assert.match(index, /SepzokDesktopView/)
  assert.match(index, /SepzokNodeView/)
  assert.match(index, /startModuleNodeLifecycle/)
  assert.match(index, /migrateGlobalAppsToSepzokSpace/)
  const nodeView = fs.readFileSync(
    path.join(root, 'src', 'client', 'SepzokNodeView.tsx'),
    'utf8',
  )
  assert.match(nodeView, /SpaceNodeSection/)
  assert.doesNotMatch(index, /registerSpaceDashboardSection/)
  const startData = fs.readFileSync(
    path.join(root, 'scripts', 'start-session-data.mjs'),
    'utf8',
  )
  assert.match(startData, /RECORD_STORE_MODULES/)
  assert.match(startData, /resolve-product-session-modules|productSessionModulesCsv/)
  const productMods = fs.readFileSync(
    path.join(root, 'scripts', 'resolve-product-session-modules.mjs'),
    'utf8',
  )
  assert.match(productMods, /modules[/\\]sepzok/)
  assert.match(productMods, /discoverSiblingModuleDirs/)
  assert.match(index, /chrome: 'immersive'/)
  assert.match(light, /SpaceHomeShell/)
  assert.match(desktop, /SpaceHomeShell/)
  assert.doesNotMatch(light, /adoptSepzokEmbed/)
  assert.doesNotMatch(desktop, /adoptSepzokEmbed/)
  assert.doesNotMatch(index, /createMineCloudContributor/)
})

test('productTitle follows installed host locale dictionaries', async () => {
  const { installDesktopLocale } = await import('../src/client/i18n.ts')
  const { en, zh } = await import('../src/client/locales.ts')
  const {
    sepzokProductTitle,
    sepzokPhoneViewTitle,
    sepzokDesktopViewTitle,
    scopeFolderTitle,
  } = await import('../src/client/productTitle.ts')

  assert.equal(sepzokProductTitle(), '随造')
  assert.equal(scopeFolderTitle('local'), '我的')
  assert.equal(scopeFolderTitle('mine'), '我的')
  assert.equal(scopeFolderTitle('cloud'), '我的')

  let active = 'zh'
  /** @type {{ zh: Record<string, string>; en: Record<string, string> }} */
  let dicts = { zh: { ...zh }, en: { ...en } }
  installDesktopLocale({
    register(_ns, next) {
      dicts = next
      return () => {}
    },
    bind() {
      return (key, params) => {
        const table = String(active).toLowerCase().startsWith('en')
          ? dicts.en
          : dicts.zh
        const template = table[key] ?? key
        if (!params) return template
        return template.replace(/\{(\w+)\}/g, (_, name) =>
          params[name] == null ? `{${name}}` : String(params[name]),
        )
      }
    },
    subscribe() {
      return () => {}
    },
    getSnapshot() {
      return { revision: 1, active }
    },
  })

  assert.equal(sepzokProductTitle(), '随造')
  assert.equal(sepzokPhoneViewTitle(), '手机视图')
  assert.equal(sepzokDesktopViewTitle(), '桌面视图')
  assert.equal(scopeFolderTitle('linked'), '互联')

  active = 'en'
  assert.equal(sepzokProductTitle(), 'Sepzok')
  assert.equal(sepzokPhoneViewTitle(), 'Phone')
  assert.equal(sepzokDesktopViewTitle(), 'Desktop')
  assert.equal(scopeFolderTitle('mine'), 'Mine')
  assert.equal(scopeFolderTitle('linked'), 'Linked')
})
