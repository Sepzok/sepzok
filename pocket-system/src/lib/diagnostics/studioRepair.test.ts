import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  STUDIO_REPAIR_FORMAT,
  STUDIO_REPAIR_PACK_MAX_BYTES,
  classifyRepairFile,
  buildStudioRepairPack,
  isRepairImagePayload,
  isOfficialRepairAuthorized,
  prepareRepairImage,
  resolveOfficialRepairGate,
  setOfficialRepairAuthorized,
  studioRepairPackOverLimit,
  summarizeStudioRepairFiles,
  utf8ByteLength,
  validateStudioRepairSend,
} from './studioRepair.ts'

const here = dirname(fileURLToPath(import.meta.url))
const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
    },
  })
}

afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

function app(files: Record<string, string>) {
  return {
    id: 'app_1',
    name: '试一试',
    description: 'desc',
    entry: 'index.html',
    files,
  }
}

describe('studioRepair', () => {
  it('persists first-time official repair authorization', () => {
    mockLocalStorage()
    assert.equal(isOfficialRepairAuthorized(), false)
    setOfficialRepairAuthorized(true)
    assert.equal(isOfficialRepairAuthorized(), true)
    setOfficialRepairAuthorized(false)
    assert.equal(isOfficialRepairAuthorized(), false)
  })

  it('requires login and an online API base', () => {
    assert.deepEqual(
      resolveOfficialRepairGate({
        loggedIn: true,
        profile: 'offline',
        apiBase: 'https://example.com',
      }),
      { ok: false, reason: 'offline' },
    )
    assert.deepEqual(
      resolveOfficialRepairGate({
        loggedIn: false,
        profile: 'official',
        apiBase: 'https://example.com',
      }),
      { ok: false, reason: 'login' },
    )
    assert.deepEqual(
      resolveOfficialRepairGate({
        loggedIn: true,
        profile: 'official',
        apiBase: 'https://example.com',
      }),
      { ok: true },
    )
  })

  it('includes ordinary images and omits other binaries', () => {
    const photo = `data:image/png;base64,${'A'.repeat(20_000)}`
    const glb = `data:model/gltf-binary;base64,${'B'.repeat(20_000)}`
    assert.equal(classifyRepairFile('index.html', '<h1>ok</h1>'), 'include')
    assert.equal(classifyRepairFile('assets/hero.png', photo), 'include')
    assert.equal(isRepairImagePayload('assets/hero.png', photo), true)
    const omitted = classifyRepairFile('assets/hero.glb', glb)
    assert.notEqual(omitted, 'include')
    if (omitted !== 'include') assert.equal(omitted.reason, 'binary')

    const summary = summarizeStudioRepairFiles({
      'index.html': '<h1>ok</h1>',
      'main.js': 'const token = "sk-abcdefghijklmnop"',
      'assets/hero.png': photo,
      'assets/hero.glb': glb,
    })
    assert.deepEqual(
      summary.included.map((row) => row.path),
      ['assets/hero.png', 'index.html', 'main.js'],
    )
    assert.equal(summary.omitted[0]?.path, 'assets/hero.glb')
  })

  it('keeps a phone screenshot that already matches the screen', async () => {
    const shot = `data:image/jpeg;base64,${'A'.repeat(200)}`
    let encoded = 0
    const prepared = await prepareRepairImage(shot, {
      device: { width: 1080, height: 2340 },
      skipBelowBytes: 1,
      probeSize: async () => ({ width: 720, height: 1560 }),
      encode: async ({ width, height }) => {
        encoded += 1
        return `data:image/jpeg;base64,${width}x${height}`
      },
    })
    assert.equal(prepared.enough, true)
    assert.equal(prepared.dataUrl, 'data:image/jpeg;base64,720x1560')
    assert.equal(encoded, 1)
  })

  it('does not crush an enough screenshot down to 720 on the long edge', async () => {
    const shot = `data:image/jpeg;base64,${'A'.repeat(200)}`
    const prepared = await prepareRepairImage(shot, {
      device: { width: 1080, height: 2340 },
      skipBelowBytes: 1,
      probeSize: async () => ({ width: 720, height: 1560 }),
      encode: async ({ width, height }) => {
        assert.ok(Math.max(width, height) >= 1560)
        return `data:image/jpeg;base64,${width}x${height}`
      },
    })
    assert.equal(prepared.enough, true)
  })

  it('flags a 720-long screenshot as too small on a tall phone', async () => {
    const shot = `data:image/jpeg;base64,${'A'.repeat(200)}`
    const prepared = await prepareRepairImage(shot, {
      device: { width: 1080, height: 2340 },
      probeSize: async () => ({ width: 331, height: 720 }),
      encode: async () => shot,
    })
    assert.equal(prepared.enough, false)
  })

  it('compresses app images before sending', async () => {
    const photo = `data:image/jpeg;base64,${'A'.repeat(20_000)}`
    const pack = await buildStudioRepairPack({
      app: app({
        'index.html': '<h1>ok</h1>',
        'photo.jpg': photo,
      }),
      message: '图错了',
      downscale: {
        probeSize: async () => ({ width: 1600, height: 900 }),
        encode: async () => 'data:image/jpeg;base64,COMPRESSED',
      },
    })
    assert.equal(pack.app.files['photo.jpg'], 'data:image/jpeg;base64,COMPRESSED')
    assert.equal(pack.includedFileCount, 2)
    assert.equal(pack.omittedFiles.length, 0)
  })

  it('builds a repair pack with redacted secrets', async () => {
    const pack = await buildStudioRepairPack({
      app: app({
        'index.html': '<h1>ok</h1>',
        'main.js': 'const apiKey = "secret-value"',
      }),
      message: '  预览空白  ',
      errors: ['Uncaught TypeError: x is not a function'],
    })
    assert.equal(pack.format, STUDIO_REPAIR_FORMAT)
    assert.equal(pack.category, 'repair')
    assert.equal(pack.source, 'studio-repair')
    assert.equal(pack.message, '预览空白')
    assert.equal(pack.includedFileCount, 2)
    assert.match(pack.app.files['main.js'] || '', /\[REDACTED\]/)
    assert.doesNotMatch(pack.app.files['main.js'] || '', /secret-value/)
    assert.equal(pack.errors[0], 'Uncaught TypeError: x is not a function')
    assert.equal(studioRepairPackOverLimit(pack), false)
  })

  it('requires a message and at least one included file', () => {
    assert.equal(validateStudioRepairSend({ message: '卡住了', includedFileCount: 1 }).ok, true)
    assert.equal(validateStudioRepairSend({ message: '   ', includedFileCount: 1 }).ok, false)
    assert.equal(validateStudioRepairSend({ message: '卡住了', includedFileCount: 0 }).ok, false)
  })

  it('keeps attached album photos on the pack', async () => {
    const shot = `data:image/png;base64,${'C'.repeat(40)}`
    const pack = await buildStudioRepairPack({
      app: app({ 'index.html': '<p>ok</p>' }),
      message: '见图',
      imageDataUrls: [shot],
    })
    assert.equal(pack.images.length, 1)
    assert.equal(pack.screenshot?.dataUrl, shot)
  })

  it('can attach a create session projection alongside code', async () => {
    const pack = await buildStudioRepairPack({
      app: app({ 'index.html': '<p>ok</p>', 'main.js': 'console.log(1)' }),
      message: '附会话',
      session: {
        sessionId: 'sess_1',
        appId: 'app_1',
        appName: '试一试',
        source: 'studio',
        status: 'current',
        messageCount: 1,
        startedAt: 1,
        endedAt: 1,
        excerpt: '',
        messages: [
          {
            role: 'user',
            content: '帮我改一下',
            createdAt: 1,
          },
        ],
      },
    })
    assert.ok(pack.session)
    assert.equal(pack.session?.messages?.length, 1)
    assert.ok(pack.app.files['index.html'])
    assert.ok(pack.app.files['main.js'])
  })

  it('modal offers attach-session and does not put full code on feedback', () => {
    const modal = readFileSync(
      join(here, '../../components/StudioOfficialRepairModal.tsx'),
      'utf8',
    )
    assert.match(modal, /attachSession/)
    assert.match(modal, /studio\.repair\.attachSession/)
    assert.match(modal, /buildFeedbackSessionSnapshot/)
    const feedbackModal = readFileSync(
      join(here, '../../components/UserFeedbackModal.tsx'),
      'utf8',
    )
    assert.doesNotMatch(feedbackModal, /buildStudioRepairPack/)
    assert.doesNotMatch(feedbackModal, /studio\.repair\.attachSession/)
  })

  it('drops files when the pack exceeds the byte budget', async () => {
    const big = 'x'.repeat(80 * 1024)
    const files: Record<string, string> = { 'keep.html': '<p>ok</p>' }
    for (let i = 0; i < 30; i += 1) {
      files[`chunk-${i}.js`] = `// ${i}\n${big}`
    }
    const pack = await buildStudioRepairPack({
      app: app(files),
      message: '太大了',
    })
    assert.ok(utf8ByteLength(JSON.stringify(pack)) <= STUDIO_REPAIR_PACK_MAX_BYTES)
    assert.ok(pack.omittedFiles.some((row) => row.reason === 'budget' || row.reason === 'too_large'))
  })

  it('drops app images first when the pack exceeds the byte budget', async () => {
    const photo = `data:image/jpeg;base64,${'D'.repeat(1_700_000)}`
    const pack = await buildStudioRepairPack({
      app: app({
        'index.html': '<h1>keep source</h1>',
        'hero.jpg': photo,
      }),
      message: '图太大',
    })
    assert.ok(pack.app.files['index.html'])
    assert.equal(pack.app.files['hero.jpg'], undefined)
    assert.ok(
      pack.omittedFiles.some((row) => row.path === 'hero.jpg' && row.reason === 'budget'),
    )
  })

  it('lets Studio pick album photos for repair', () => {
    const modal = readFileSync(
      join(here, '../../components/StudioOfficialRepairModal.tsx'),
      'utf8',
    )
    assert.match(modal, /pickImageFiles/)
    assert.match(modal, /prepareRepairImage/)
    assert.match(modal, /studio\.repair\.addFromAlbum/)
    assert.match(modal, /studio\.repair\.shotSmall/)
    assert.match(modal, /imageDataUrls:\s*images/)
    assert.match(modal, /buildRepairSentMessages/)
    assert.match(modal, /onPersistMessages/)
    assert.match(modal, /appId:\s*app\.id/)
  })

  it('keeps official repair on the studio surface after the side rail was retired', () => {
    const studio = readStudioViewSource()
    assert.match(studio, /StudioOfficialRepairModal/)
    assert.match(studio, /onPersistMessages/)
    assert.match(studio, /subscribeRepairTranscript/)
    assert.match(studio, /setLiveStudioAppId/)
    assert.doesNotMatch(studio, /id: 'official-repair'/)
  })

  it('opens 反馈与举报 from the studio surface, not an injected app button', () => {
    const studio = readStudioViewSource()
    const ask = readFileSync(join(here, '../../views/studio/StudioAskHud.tsx'), 'utf8')
    assert.match(studio, /requestOpenAppReport/)
    assert.match(studio, /onSendErrorDetail/)
    assert.match(studio, /intent: 'trace'/)
    assert.doesNotMatch(studio, /id: 'app-report'/)
    assert.doesNotMatch(studio, /cloudSubmitGenerationReport/)
    assert.match(ask, /ask.purpose === 'feedback'/)
    assert.match(ask, /studio\.report\.action/)
  })

  it('exposes Library 送修 from the apps more menu and tap sheet', () => {
    const library = readFileSync(join(here, '../../views/LibraryView.tsx'), 'utf8')
    assert.match(library, /id: 'officialRepair'/)
    assert.match(library, /case 'officialRepair'/)
    assert.match(library, /library\.apps\.action\.officialRepair/)
    assert.match(library, /StudioOfficialRepairModal/)
    assert.match(library, /persistRepairTranscriptToApp/)
    assert.match(library, /onPersistMessages/)
    assert.match(library, /onGoSettings\('online-account'\)/)
    assert.match(library, /const openOfficialRepair = async/)
    assert.match(library, /void openOfficialRepair\(app\)/)
    assert.match(library, /const full = await getApp\(listed\.id\)/)
    assert.match(library, /setRepairApp\(full\)/)
    assert.doesNotMatch(library, /setRepairApp\(app\)/)
    assert.match(library, /id: 'reportApp'/)
    assert.match(library, /case 'reportApp'/)
    assert.match(library, /library\.apps\.action\.reportApp/)
    assert.match(library, /const openAppReport = async/)
    assert.match(library, /requestOpenAppReport/)
  })
})
