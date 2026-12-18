import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  USER_FEEDBACK_FORMAT,
  USER_FEEDBACK_IMAGE_MAX_EDGE,
  USER_FEEDBACK_MESSAGE_MAX,
  USER_FEEDBACK_PACK_MAX_BYTES,
  buildUserFeedbackPack,
  clipFeedbackMessage,
  ensurePackFits,
  estimateDataUrlBytes,
  formatFeedbackSendError,
  isSentFeedbackCategory,
  isUserFeedbackCategory,
  isUserFeedbackSource,
  prepareFeedbackImage,
  resolveUserFeedbackSendPath,
  serializeUserFeedbackPack,
  validateFeedbackMessage,
} from './userFeedback.ts'
import { clearWebhookUrl, saveWebhookUrl } from './webhookSettings.ts'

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
      clear() {
        store.clear()
      },
    },
  })
}

afterEach(() => {
  try {
    clearWebhookUrl()
  } catch {
    /* ignore */
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

describe('userFeedback', () => {
  it('clips and requires a message', () => {
    assert.equal(clipFeedbackMessage('  hi  '), 'hi')
    assert.equal(clipFeedbackMessage('x'.repeat(3000)).length, USER_FEEDBACK_MESSAGE_MAX)
    assert.equal(validateFeedbackMessage('   ').ok, false)
    assert.equal(validateFeedbackMessage('卡住了').ok, true)
  })

  it('accepts known categories only', () => {
    assert.equal(isUserFeedbackCategory('problem'), true)
    assert.equal(isUserFeedbackCategory('idea'), true)
    assert.equal(isUserFeedbackCategory('bug'), false)
    assert.equal(isUserFeedbackCategory('repair'), false)
    assert.equal(isSentFeedbackCategory('repair'), true)
    assert.equal(isUserFeedbackSource('studio-repair'), true)
    assert.equal(isUserFeedbackSource('session'), true)
  })

  it('omits session unless the caller attached one', () => {
    const pack = buildUserFeedbackPack({
      category: 'problem',
      message: '卡住了',
      source: 'settings',
    })
    assert.equal('session' in pack, false)
    const withSession = buildUserFeedbackPack({
      category: 'problem',
      message: '卡住了',
      source: 'session',
      session: {
        sessionId: 'live:app-1',
        appId: 'app-1',
        appName: '海报',
        source: 'studio',
        status: 'current',
        messageCount: 1,
        startedAt: 1,
        endedAt: 2,
        messages: [{ role: 'user', content: '做一张海报' }],
      },
    })
    assert.equal(withSession.source, 'session')
    assert.equal(withSession.session?.sessionId, 'live:app-1')
    assert.equal(withSession.session?.messages?.[0]?.content, '做一张海报')
    assert.equal(withSession.title, '海报')
    assert.equal(pack.title, '卡住了')
    assert.notEqual(pack.title, 'problem')
    assert.notEqual(pack.title, '遇到问题')
  })

  it('builds a pack without embedding invalid screenshots', () => {
    mockLocalStorage()
    const pack = buildUserFeedbackPack({
      category: 'problem',
      message: '  预览空白  ',
      source: 'screenshot',
      screenshotDataUrl: 'not-an-image',
    })
    assert.equal(pack.format, USER_FEEDBACK_FORMAT)
    assert.equal(pack.category, 'problem')
    assert.equal(pack.source, 'screenshot')
    assert.equal(pack.message, '预览空白')
    assert.equal(pack.screenshot, null)
    assert.deepEqual(pack.images, [])
    assert.equal(pack.webhookConfigured, false)
  })

  it('keeps a jpeg data URL on the pack', () => {
    mockLocalStorage()
    const dataUrl = `data:image/jpeg;base64,${'A'.repeat(40)}`
    const pack = buildUserFeedbackPack({
      category: 'idea',
      message: '加个深色',
      source: 'settings',
      screenshotDataUrl: dataUrl,
    })
    assert.equal(pack.screenshot?.mime, 'image/jpeg')
    assert.equal(pack.screenshot?.dataUrl, dataUrl)
    assert.equal(pack.images.length, 1)
  })

  it('keeps up to three album images and mirrors the first as screenshot', () => {
    mockLocalStorage()
    const urls = [1, 2, 3, 4].map((n) => `data:image/png;base64,${'B'.repeat(40)}${n}`)
    const pack = buildUserFeedbackPack({
      category: 'problem',
      message: '相册图',
      source: 'settings',
      imageDataUrls: urls,
    })
    assert.equal(pack.images.length, 3)
    assert.equal(pack.screenshot?.dataUrl, urls[0])
    assert.equal(pack.images[0]?.mime, 'image/png')
  })

  it('strips trailing images when the serialized pack is too large', () => {
    const huge = `data:image/jpeg;base64,${'A'.repeat(3_000_000)}`
    const packed = ensurePackFits({
      format: USER_FEEDBACK_FORMAT,
      exportedAt: '2026-01-01T00:00:00.000Z',
      pocketVersion: '1.0.0',
      platform: 'test',
      channelId: '',
      userAgent: '',
      webhookConfigured: false,
      source: 'capture',
      category: 'other',
      message: 'ok',
      screenshot: { mime: 'image/jpeg', dataUrl: huge },
      images: [{ mime: 'image/jpeg', dataUrl: huge }],
    })
    assert.equal(packed.screenshot, null)
    assert.deepEqual(packed.images, [])
    assert.ok(new TextEncoder().encode(serializeUserFeedbackPack(packed)).length < 2000)
  })

  it('estimates data-url bytes from base64', () => {
    assert.equal(estimateDataUrlBytes('data:image/jpeg;base64,AAAA'), 3)
  })

  it('uses official when logged in; login when not; local when cloud off', () => {
    assert.equal(
      resolveUserFeedbackSendPath({
        cloudEnabled: true,
        loggedIn: true,
        apiBase: 'https://example.test',
        profile: 'official',
      }),
      'official',
    )
    assert.equal(
      resolveUserFeedbackSendPath({
        cloudEnabled: true,
        loggedIn: false,
        apiBase: 'https://example.test',
        profile: 'official',
      }),
      'login',
    )
    assert.equal(
      resolveUserFeedbackSendPath({
        cloudEnabled: false,
        loggedIn: true,
        apiBase: 'https://example.test',
        profile: 'official',
      }),
      'local',
    )
    assert.equal(
      resolveUserFeedbackSendPath({
        cloudEnabled: true,
        loggedIn: true,
        apiBase: null,
        profile: 'offline',
      }),
      'local',
    )
  })

  it('does not gate official send on diagnostic consent or experience-improve', () => {
    const resolver = readFileSync(new URL('./userFeedback.ts', import.meta.url), 'utf8')
    const modal = readFileSync(
      new URL('../../components/UserFeedbackModal.tsx', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(resolver, /hasDiagnosticConsent|canUploadDiagnosticsToHost|isExperienceImproveEnabled|officialReady/)
    assert.match(
      resolver,
      /export function resolveUserFeedbackSendPath\(opts: \{\s*cloudEnabled: boolean\s*loggedIn: boolean\s*apiBase: string \| null\s*profile: string\s*\}/s,
    )
    assert.match(
      modal,
      /resolveUserFeedbackSendPath\(\{\s*cloudEnabled: isCloudEnabled\(\),\s*loggedIn: Boolean\(getCloudSessionToken\(\)\),\s*apiBase: resolveServiceApiBase\(\) \|\| getCloudApiBase\(\),\s*profile: getServiceProfile\(\),\s*\}\)/s,
    )
    const sender = readFileSync(
      new URL('./sendOfficialUserFeedback.ts', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(modal, /canUploadDiagnosticsToHost/)
    assert.doesNotMatch(modal, /isExperienceImproveEnabled/)
    assert.doesNotMatch(modal, /getBuiltInFeedbackUrl/)
    assert.doesNotMatch(modal, /hasDiagnosticConsent/)
    assert.doesNotMatch(modal, /cloudGrantDiagnosticConsent/)
    assert.doesNotMatch(modal, /cloudSubmitDiagnostic/)
    assert.match(modal, /startOfficialUserFeedbackSend/)
    assert.match(sender, /hooks.hasConsent \?\? hasDiagnosticConsent/)
    assert.match(sender, /hooks.grantConsent \?\? cloudGrantDiagnosticConsent/)
    assert.match(sender, /if \(!hasConsent\(\)\) \{\s*await grantConsent\(\)/s)
    assert.match(modal, /sendPath === 'login'/)
    assert.match(modal, /onGoLogin/)
  })

  it('keeps serialized packs under the share-safe budget', () => {
    assert.ok(USER_FEEDBACK_PACK_MAX_BYTES <= 384_000)
    const pack = buildUserFeedbackPack({
      category: 'other',
      message: 'hello',
      source: 'settings',
    })
    assert.ok(
      new TextEncoder().encode(serializeUserFeedbackPack(pack)).length <
        USER_FEEDBACK_PACK_MAX_BYTES,
    )
  })

  it('prepareFeedbackImage uses the tighter feedback edge', async () => {
    const fakeJpeg = 'data:image/jpeg;base64,' + 'C'.repeat(80)
    const out = await prepareFeedbackImage(
      'data:image/png;base64,' + 'A'.repeat(200),
      {
        skipBelowBytes: 1,
        probeSize: async () => ({ width: 2880, height: 1440 }),
        encode: async ({ width, height }) => {
          assert.equal(width, USER_FEEDBACK_IMAGE_MAX_EDGE)
          assert.equal(height, USER_FEEDBACK_IMAGE_MAX_EDGE / 2)
          return fakeJpeg
        },
      },
    )
    assert.equal(out, fakeJpeg)
  })

  it('formatFeedbackSendError never returns empty', () => {
    assert.equal(formatFeedbackSendError(new Error('线上拒绝')), '线上拒绝')
    assert.match(formatFeedbackSendError(new Error('')), /发送失败|Could not send/)
    assert.match(formatFeedbackSendError(''), /发送失败|Could not send/)
  })

  it('records webhookConfigured from saved URL', () => {
    mockLocalStorage()
    saveWebhookUrl('https://example.com/hook')
    const pack = buildUserFeedbackPack({
      category: 'other',
      message: 'hello',
      source: 'settings',
    })
    assert.equal(pack.webhookConfigured, true)
  })
})
