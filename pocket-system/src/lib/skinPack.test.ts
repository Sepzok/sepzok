import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cloneDefaultHostTokens } from './hostTokens.ts'
import {
  assertHomeCapabilityMatrix,
  parseSkinPack,
  serializeSkinPackage,
  toSkinPackage,
} from './skinPackFormat.ts'
import type { PocketApp, UserSkinRecord } from '../types.ts'

function sample(): { skin: UserSkinRecord; home: PocketApp } {
  const tokens = cloneDefaultHostTokens()
  const now = Date.now()
  const skin: UserSkinRecord = {
    id: 'user_test_skin',
    label: '测试皮',
    description: '单测',
    colorScheme: 'light',
    themeColor: '#f7f1e8',
    hostTokens: tokens,
    homeAppId: 'pocket-home-user_test_skin',
    createdAt: now,
    updatedAt: now,
  }
  const home: PocketApp = {
    id: skin.homeAppId,
    name: skin.label,
    description: skin.description,
    files: {
      'index.html': '<!doctype html><html><body></body></html>',
      'styles.css': 'body{}',
      'main.js': `
function createSepzokHostClient() { return {} }
const host = createSepzokHostClient()
host.openSettings
host.openLibrary
host.openStudio
host.listApps
host.openApp
host.installPreset
`,
    },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'home',
  }
  return { skin, home }
}

describe('skinPack', () => {
  it('round-trips serialize/parse', () => {
    const { skin, home } = sample()
    const json = serializeSkinPackage(skin, home)
    const pkg = parseSkinPack(json)
    assert.equal(pkg.format, 'sepzap-skin')
    assert.equal(pkg.skin.id, 'user_test_skin')
    assert.equal(pkg.skin.label, '测试皮')
    assert.ok(pkg.skin.hostTokens['--color-bg'])
    assert.ok(pkg.skin.hostTokens['--color-nav-bg'])
    assert.ok(pkg.skin.hostTokens['--color-nav-active'])
  })

  it('round-trips optional nav.tabs', () => {
    const { skin, home } = sample()
    skin.nav = {
      tabs: [
        { type: 'home', label: '主页' },
        { type: 'app', appId: 'today-workbench', label: '工作台' },
        { type: 'settings' },
      ],
    }
    const pkg = parseSkinPack(serializeSkinPackage(skin, home))
    assert.equal(pkg.skin.nav?.tabs.length, 3)
    assert.equal(pkg.skin.nav?.tabs[0]?.type, 'home')
  })

  it('migrates missing nav token keys on parse', () => {
    const { skin, home } = sample()
    const pkg = toSkinPackage(skin, home)
    const tokens = { ...pkg.skin.hostTokens }
    delete tokens['--color-nav-bg']
    delete tokens['--color-nav-active']
    const parsed = parseSkinPack(
      JSON.stringify({
        ...pkg,
        skin: { ...pkg.skin, hostTokens: tokens },
      }),
    )
    assert.ok(parsed.skin.hostTokens['--color-nav-bg'])
    assert.ok(parsed.skin.hostTokens['--color-nav-active'])
  })

  it('rejects builtin ids and missing tokens', () => {
    const { skin, home } = sample()
    const pkg = toSkinPackage(skin, home)
    assert.throws(
      () => parseSkinPack(JSON.stringify({ ...pkg, skin: { ...pkg.skin, id: 'hum' } })),
      /user_/,
    )
    assert.throws(
      () =>
        parseSkinPack(
          JSON.stringify({
            ...pkg,
            skin: { ...pkg.skin, hostTokens: { '--color-bg': '#fff' } },
          }),
        ),
      /缺少必填/,
    )
  })

  it('assertHomeCapabilityMatrix', () => {
    const { home } = sample()
    assert.doesNotThrow(() => assertHomeCapabilityMatrix(home.files))
    assert.throws(
      () => assertHomeCapabilityMatrix({ 'main.js': 'console.log(1)' }),
      /必达/,
    )
  })
})
