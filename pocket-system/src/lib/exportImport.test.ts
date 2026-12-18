import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import {
  packageToApp,
  parsePackage,
  serializePackage,
  toPackage,
} from './exportImport.ts'
import { looksLikeOpenAppPack } from './openApp/parse.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  AIGC_TEST_PROVIDER_CODE as TEST_PROVIDER_CODE,
  setAigcProviderCodeForTests,
} from './aigcLabel.ts'
import type { PocketApp } from '../types.ts'

before(() => {
  setLocaleForTests('zh-CN')
  setAigcProviderCodeForTests(TEST_PROVIDER_CODE)
})

function sampleApp(partial: Partial<PocketApp> = {}): PocketApp {
  const now = Date.now()
  return {
    id: 'app_1',
    name: '立体几何小课堂',
    description: '',
    files: { 'index.html': '<p>ok</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    ...partial,
  }
}

describe('parsePackage', () => {
  it('serializePackage writes OAP; toPackage still reads as sepzok-app v1', () => {
    const oapRaw = serializePackage(sampleApp())
    assert.equal(looksLikeOpenAppPack(JSON.parse(oapRaw)), true)

    const raw = JSON.stringify(toPackage(sampleApp()))
    const pkg = parsePackage(raw)
    assert.equal(pkg.format, 'sepzok-app')
    assert.equal(pkg.version, 1)
    assert.equal(pkg.app.name, '立体几何小课堂')
    assert.equal(pkg.app.files['index.html'], '<p>ok</p>')
  })

  it('rejects leftover formats after open-source purge', () => {
    for (const format of ['pocket-app', 'zaoget-app', 'sepzap-app', 'nope']) {
      assert.throws(
        () =>
          parsePackage(
            JSON.stringify({
              format,
              version: 1,
              app: { name: '课', files: { 'index.html': 'x' } },
            }),
          ),
        /应用包格式无法识别/,
      )
    }
  })

  it('rejects missing files', () => {
    assert.throws(
      () =>
        parsePackage(
          JSON.stringify({
            format: 'sepzok-app',
            version: 1,
            app: { name: '课' },
          }),
        ),
      /应用包内容不完整|缺少 files/,
    )
  })

  it('rejects missing name', () => {
    assert.throws(
      () =>
        parsePackage(
          JSON.stringify({
            format: 'sepzok-app',
            version: 1,
            app: { name: '  ', files: { 'index.html': 'x' } },
          }),
        ),
      /缺少名称/,
    )
  })
})

describe('AIGC implicit label', () => {
  it('toPackage writes GB 45438 AIGC metadata', () => {
    const pkg = toPackage(sampleApp())
    assert.equal(pkg.AIGC?.Label, '1')
    assert.equal(pkg.AIGC?.ContentProducer, TEST_PROVIDER_CODE)
    assert.equal(pkg.AIGC?.ContentPropagator, TEST_PROVIDER_CODE)
    assert.match(pkg.AIGC?.ProduceID ?? '', /^\d{14}-[0-9a-f]{12}$/)
  })

  it('serializePackage writes AIGC into open app annex', () => {
    const pack = JSON.parse(serializePackage(sampleApp())) as {
      annex: { 'sepzok.app': { AIGC?: { Label?: string; ContentProducer?: string } } }
    }
    assert.equal(pack.annex['sepzok.app'].AIGC?.Label, '1')
    assert.equal(pack.annex['sepzok.app'].AIGC?.ContentProducer, TEST_PROVIDER_CODE)
  })

  it('export fails loudly when the provider code is not configured', () => {
    setAigcProviderCodeForTests(null)
    try {
      assert.throws(() => serializePackage(sampleApp()), /VITE_AIGC_PROVIDER_CODE/)
    } finally {
      setAigcProviderCodeForTests(TEST_PROVIDER_CODE)
    }
  })
})

describe('packageToApp', () => {
  it('rewrites window.zaoget and window.pocket without touching pocketTest', () => {
    const pkg = parsePackage(
      JSON.stringify({
        format: 'sepzok-app',
        version: 1,
        exportedAt: '2026-09-20T00:00:00.000Z',
        app: {
          name: '联动',
          files: {
            'main.js':
              "window.zaoget.capability.invoke('zaoget-llm','x');\nwindow.pocket.alert.present({});\nzaoget.remind.schedule({});\nwindow.pocketTest.run(async function () {})",
          },
        },
      }),
    )
    const app = packageToApp(pkg)
    assert.match(app.files['main.js']!, /window\.sepzok\.capability/)
    assert.match(app.files['main.js']!, /sepzok\.remind\.schedule/)
    assert.match(app.files['main.js']!, /window\.pocketTest\.run/)
    assert.match(app.files['main.js']!, /'zaoget-llm'/)
    assert.doesNotMatch(app.files['main.js']!, /window\.zaoget\./)
    assert.doesNotMatch(app.files['main.js']!, /window\.pocket\./)
    assert.doesNotMatch(app.files['main.js']!, /\bzaoget\.remind\b/)
  })
})

describe('imported packages declare detected host capability use once', () => {
  const speechJs = 'sepzok.speech.speak("go")\n'

  it('a foreign package that calls sepzok.speech lands with an optional speech row', () => {
    const raw = JSON.stringify(
      toPackage(
        sampleApp({ files: { 'index.html': '<p>ok</p>', 'main.js': speechJs } }),
      ),
    )
    const imported = packageToApp(parsePackage(raw))
    const row = imported.requestedCapabilities?.find(
      (r) => r.connectionId === 'sepzok-speech',
    )
    assert.ok(row)
    assert.equal(row.optional, true)
  })

  it('a package that already declares the row keeps it as written', () => {
    const raw = JSON.stringify(
      toPackage(
        sampleApp({
          files: { 'index.html': '<p>ok</p>', 'main.js': speechJs },
          requestedCapabilities: [
            { connectionId: 'sepzok-speech', capabilities: ['speech_synthesis'] },
          ],
        }),
      ),
    )
    const imported = packageToApp(parsePackage(raw))
    const rows = imported.requestedCapabilities?.filter(
      (r) => r.connectionId === 'sepzok-speech',
    )
    assert.equal(rows?.length, 1)
    assert.equal(rows?.[0]?.optional, undefined)
  })
})
