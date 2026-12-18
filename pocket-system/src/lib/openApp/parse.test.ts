import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { before, describe, it } from 'node:test'
import type { PocketPackage } from '../../types.ts'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  looksLikeOpenAppPack,
  openAppPackToPocketPackage,
  parseInstallableLightAppPackage,
  parseOpenAppPack,
} from './parse.ts'

const here = dirname(fileURLToPath(import.meta.url))
const hello = readFileSync(join(here, 'fixtures/oap-hello.json'), 'utf8')
const metaOnly = readFileSync(join(here, 'fixtures/oap-meta-only.json'), 'utf8')

function stubParseSepzok(raw: string): PocketPackage {
  const data = JSON.parse(raw) as PocketPackage
  if (data.format !== 'sepzok-app' || data.version !== 1 || !data.app?.files) {
    throw new Error('not sepzok-app')
  }
  return data
}

before(() => {
  setLocaleForTests('zh-CN')
})

describe('openApp parse', () => {
  it('looksLikeOpenAppPack detects protocol marker', () => {
    assert.equal(looksLikeOpenAppPack(JSON.parse(hello)), true)
    assert.equal(looksLikeOpenAppPack({ format: 'sepzok-app', version: 1 }), false)
  })

  it('parses runnable pack and maps to PocketPackage', () => {
    const pack = parseOpenAppPack(hello)
    assert.equal(pack.package_key, 'oap.e2e.hello')
    assert.equal(pack.entry, 'index.html')
    const pkg = openAppPackToPocketPackage(pack)
    assert.equal(pkg.format, 'sepzok-app')
    assert.equal(pkg.app.packageKey, 'oap.e2e.hello')
    assert.equal(pkg.app.packageVersion, '1.0.0')
    assert.match(pkg.app.files['index.html']!, /OAP Hello/)
    assert.equal(pkg.app.entry, 'index.html')
  })

  it('rejects metadata-only OAP envelope for install', () => {
    assert.throws(() => parseOpenAppPack(metaOnly))
  })

  it('parseInstallableLightAppPackage routes OAP then sepzok-app', () => {
    const fromOap = parseInstallableLightAppPackage(hello, stubParseSepzok)
    assert.equal(fromOap.app.packageKey, 'oap.e2e.hello')

    const sepzok = JSON.stringify({
      format: 'sepzok-app',
      version: 1,
      exportedAt: '2026-01-01T00:00:00.000Z',
      app: {
        name: '随造包',
        files: { 'index.html': '<!doctype html><title>s</title>' },
        messages: [],
      },
    })
    const fromSepzok = parseInstallableLightAppPackage(sepzok, stubParseSepzok)
    assert.equal(fromSepzok.app.name, '随造包')
  })

  it('Linked thin pack: top-level icon installs when annex.iconCatalog missing', () => {
    const thin = JSON.stringify({
      protocol: 'open-app',
      version: 1,
      package_key: 'demo.linked.thin',
      name: '互联薄包',
      entry: 'index.html',
      files: { 'index.html': '<!doctype html><title>t</title>' },
      icon: {
        kind: 'catalog',
        id: 'note',
        color: '#111',
        background: '#eee',
      },
    })
    const pkg = parseInstallableLightAppPackage(thin, stubParseSepzok)
    assert.equal(pkg.app.icon?.kind, 'catalog')
    assert.equal(pkg.app.icon?.id, 'note')
    assert.equal(pkg.app.icon?.color, '#111')
  })

  it('annex.iconCatalog wins over top-level icon', () => {
    const pack = parseOpenAppPack(
      JSON.stringify({
        protocol: 'open-app',
        version: 1,
        package_key: 'demo.linked.prefer',
        name: '优先 annex',
        entry: 'index.html',
        files: { 'index.html': '<!doctype html><title>t</title>' },
        icon: { kind: 'catalog', id: 'note' },
        annex: {
          'sepzok.app': {
            iconCatalog: {
              kind: 'catalog',
              id: 'music',
              color: '#222',
              background: '#ddd',
            },
            preferredOrientation: 'landscape',
            themeColor: '#abcdef',
            category: '工具',
          },
        },
      }),
    )
    const pkg = openAppPackToPocketPackage(pack)
    assert.equal(pkg.app.icon?.id, 'music')
    assert.equal(pkg.app.preferredOrientation, 'landscape')
    assert.equal(pkg.app.themeColor, '#abcdef')
    assert.equal(pkg.app.category, '工具')
  })
})
