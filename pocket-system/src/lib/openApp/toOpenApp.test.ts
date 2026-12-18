import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import type { PocketApp } from '../../types.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { serializePackage, toPackage } from '../exportImport.ts'
import {
  looksLikeOpenAppPack,
  openAppPackToPocketPackage,
  parseInstallableLightAppPackage,
  parseOpenAppPack,
} from './parse.ts'
import { pocketAppToOpenAppPack } from './toOpenApp.ts'
import { parsePackage } from '../exportImport.ts'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../aigcLabel.ts'

before(() => {
  setLocaleForTests('zh-CN')
  setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE)
})

function sampleApp(partial: Partial<PocketApp> = {}): PocketApp {
  const now = Date.now()
  return {
    id: 'app_export_1',
    name: '导出验收',
    description: '描述保留',
    files: { 'index.html': '<!doctype html><title>e</title><h1>ok</h1>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    packageKey: 'sepzok.demo.export',
    packageVersion: '1.2.3',
    themeColor: '#2878c8',
    icon: { kind: 'catalog', id: 'note', color: '#111' },
    acceptShare: { mimeTypes: ['text/plain'] },
    acceptScan: { prefixes: ['demo:'] },
    quickActions: [{ id: 'write', label: '写一句', description: '记下' }],
    requestedCapabilities: [
      { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
    ],
    preferredOrientation: 'landscape',
    ...partial,
  }
}

describe('OAP export / import', () => {
  it('serializePackage writes open-app envelope with icons and annex', () => {
    const raw = serializePackage(sampleApp())
    const data = JSON.parse(raw) as Record<string, unknown>
    assert.equal(looksLikeOpenAppPack(data), true)
    assert.equal(data.format, undefined)
    const pack = parseOpenAppPack(raw)
    assert.equal(pack.package_key, 'sepzok.demo.export')
    assert.equal(pack.package_version, '1.2.3')
    assert.ok(pack.icons?.length === 3)
    assert.ok(pack.files['icons/32.png'])
    assert.ok(pack.files['icons/128.png'])
    assert.ok(pack.files['icons/512.png'])
    assert.deepEqual(pack.accept?.share, ['text/plain'])
    assert.deepEqual(pack.accept?.scan, ['demo:'])
    assert.equal(pack.actions?.[0]?.name, 'write')
    assert.ok(pack.requires?.includes('speech.recognize'))
    assert.equal(pack.capabilities?.invoke, false)
    assert.equal(pack.capabilities?.handoff, true)
    const annex = pack.annex?.['sepzok.app']
    assert.equal(annex?.description, '描述保留')
    assert.deepEqual(annex?.iconCatalog, {
      kind: 'catalog',
      id: 'note',
      color: '#111',
    })
    assert.equal(annex?.acceptShare, undefined)
    assert.equal(annex?.quickActions, undefined)
  })

  it('round-trips product fields through annex', () => {
    const raw = serializePackage(sampleApp())
    const pkg = parseInstallableLightAppPackage(raw, parsePackage)
    assert.equal(pkg.app.packageKey, 'sepzok.demo.export')
    assert.equal(pkg.app.description, '描述保留')
    assert.equal(pkg.app.icon?.id, 'note')
    assert.deepEqual(pkg.app.acceptShare?.mimeTypes, ['text/plain'])
    assert.deepEqual(pkg.app.acceptScan?.prefixes, ['demo:'])
    assert.equal(pkg.app.quickActions?.[0]?.id, 'write')
    assert.equal(pkg.app.preferredOrientation, 'landscape')
    assert.ok(pkg.app.files['icons/128.png'])
  })

  it('toPackage still produces sepzok-app for internal shape tests', () => {
    const pkg = toPackage(sampleApp())
    assert.equal(pkg.format, 'sepzok-app')
  })

  it('legacy sepzok-app still installs via parseInstallableLightAppPackage', () => {
    const legacy = JSON.stringify(toPackage(sampleApp({ packageKey: 'sepzok.demo.legacy' })))
    const pkg = parseInstallableLightAppPackage(legacy, parsePackage)
    assert.equal(pkg.format, 'sepzok-app')
    assert.equal(pkg.app.packageKey, 'sepzok.demo.legacy')
  })

  it('unknown annex keys survive import and re-export', () => {
    const pack = pocketAppToOpenAppPack(sampleApp())
    const withExtra = {
      ...pack,
      annex: {
        'sepzok.app': { ...pack.annex['sepzok.app'], customFlag: true },
        'vendor.x': { token: 'keep' },
      },
    }
    const restored = openAppPackToPocketPackage(
      parseOpenAppPack(JSON.stringify(withExtra)),
    )
    assert.equal(restored.app.description, '描述保留')
    assert.equal(restored.app.openAppAnnex?.['vendor.x']?.token, 'keep')
    assert.equal(restored.app.openAppAnnex?.['sepzok.app']?.customFlag, true)

    const app = {
      ...sampleApp(),
      ...restored.app,
      id: 'app_round',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    } as PocketApp
    const again = pocketAppToOpenAppPack(app)
    assert.deepEqual(again.annex['vendor.x'], { token: 'keep' })
    assert.equal(again.annex['sepzok.app'].customFlag, true)
  })
})

describe('pocketAppToOpenAppPack thin rows', () => {
  it('refuses an app without its entry file instead of inventing a blank page', () => {
    const thin = { id: 'thin_1', name: 'thin', files: {}, entry: 'index.html' } as never
    assert.throws(() => pocketAppToOpenAppPack(thin), /no entry file/)
  })
})
