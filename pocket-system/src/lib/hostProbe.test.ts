import { readAppSource } from '../../scripts/lib/read-app-source.mjs'
import { readStudioViewSource } from '../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { installSecretStoreTestAdapter } from './durableStore/secureKv.ts'
import {
  bindHostCapabilitySheet,
  closeHostCapabilitySheet,
  maybeOfferHostCapabilitySheetAfterHold,
  resetHostCapabilitySheetDismissedForTests,
} from './ondevice/capabilitySheet.ts'
import {
  bindHostProbeStudioToolFailures,
  bindHostProbeStudioPlanFiles,
  bindHostProbeStudioAppMeta,
  unbindHostProbeStudioPlanFiles,
  unbindHostProbeStudioToolFailures,
  unbindHostProbeStudioAppMeta,
  createHostProbeApi,
  hostProbeAdoptSession,
  hostProbeChat,
  hostProbeDismissInvite,
  hostProbeEnterHome,
  hostProbeExportSession,
  hostProbeGoHome,
  hostProbeOpenApp,
  hostProbeOpenSheet,
  hostProbeRefreshSession,
  installHostProbe,
  readTokenExpiry,
  snapshotHostProbe,
  pickStudioProbeTextFiles,
  pickStudioAppMeta,
} from './hostProbe.ts'
import { LAST_SESSION_KEY } from './lastSession.ts'
import { bindParkedOverlayReplayInstaller } from './studio/parkedOverlayReplay.ts'

const here = dirname(fileURLToPath(import.meta.url))
const mem = new Map<string, string>()

function installStorage(): void {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
}

function jwtWithExp(exp: number): string {
  const header = Buffer.from('{"alg":"none"}').toString('base64url')
  const payload = Buffer.from(JSON.stringify({ exp })).toString('base64url')
  return `${header}.${payload}.x`
}

describe('hostProbe', { concurrency: false }, () => {
  beforeEach(() => {
    installStorage()
    installSecretStoreTestAdapter({
      get: (key) => mem.get(key) ?? null,
      set: (key, value) => {
        mem.set(key, value)
      },
      remove: (key) => {
        mem.delete(key)
      },
    })
    bindHostProbeStudioToolFailures(null)
    closeHostCapabilitySheet()
  })

  afterEach(() => {
    installSecretStoreTestAdapter(null)
    bindHostProbeStudioToolFailures(null)
    mem.clear()
  })

  it('marks an expired JWT without returning the token', () => {
    const now = 1_700_000_000
    const expired = readTokenExpiry(jwtWithExp(now - 10), now)
    const live = readTokenExpiry(jwtWithExp(now + 10), now)
    assert.deepEqual(expired, { hasToken: true, tokenExpired: true })
    assert.deepEqual(live, { hasToken: true, tokenExpired: false })
    assert.deepEqual(readTokenExpiry(null, now), {
      hasToken: false,
      tokenExpired: false,
    })
    mem.set('sepzok.cloud.sessionToken', jwtWithExp(now - 10))
    const snap = snapshotHostProbe()
    assert.equal(snap.hasToken, true)
    assert.equal(snap.tokenExpired, true)
    const dumped = JSON.stringify(snap)
    assert.doesNotMatch(dumped, /sessionToken|refreshToken|eyJ/)
  })

  it('openSheet reaches the capability-sheet listener', () => {
    const seen: string[] = []
    bindHostCapabilitySheet((open, focus) => {
      if (open) seen.push(focus)
    })
    hostProbeOpenSheet('tts')
    assert.deepEqual(seen, ['tts'])
    bindHostCapabilitySheet(null)
  })

  it('chat answers through the official route', async () => {
    const out = await hostProbeChat('你好', {
      officialReady: true,
      ready: false,
      officialChat: async () => '官方回一句',
    })
    assert.equal(out.source, 'official')
    assert.match(out.text, /官方回一句/)
  })

  it('refreshSession is unavailable without an API root', async () => {
    assert.equal(await hostProbeRefreshSession(), 'unavailable')
  })

  it('refreshSession returns ok without a network call when access is still live', async () => {
    mem.set('sepzok.cloud.sessionToken', jwtWithExp(Math.floor(Date.now() / 1000) + 600))
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () => {
      throw new Error('refresh must not run while access is live')
    }) as typeof fetch
    try {
      assert.equal(await hostProbeRefreshSession(), 'ok')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('dismissInvite clicks the same first-run control as emu-cdp', () => {
    assert.equal(hostProbeDismissInvite(), 'none')
    const clicks: string[] = []
    const btn = {
      click: () => {
        clicks.push('ok')
      },
    }
    ;(globalThis as { document?: unknown }).document = {
      querySelector(sel: string) {
        if (sel === '.first-run-invite-dismiss') return btn
        return null
      },
    }
    assert.equal(hostProbeDismissInvite(), 'dismissed')
    assert.deepEqual(clicks, ['ok'])
    delete (globalThis as { document?: unknown }).document
  })

  it('installs a window probe without leaking tokens', () => {
    const target: { __sepzokHostProbe?: ReturnType<typeof createHostProbeApi> } =
      {}
    const uninstall = installHostProbe(target as unknown as Window)
    assert.equal(typeof target.__sepzokHostProbe?.snapshot, 'function')
    const snap = target.__sepzokHostProbe?.snapshot()
    assert.ok(snap)
    assert.doesNotMatch(JSON.stringify(snap), /eyJ|sessionToken/)
    uninstall()
    assert.equal(target.__sepzokHostProbe, undefined)
  })

  it('speak and recognize are the settings test helpers', () => {
    const src = readFileSync(join(here, 'hostProbe.ts'), 'utf8')
    const home = readFileSync(join(here, 'hostProbeHome.ts'), 'utf8')
    const perf = readFileSync(join(here, 'hostProbePerf.ts'), 'utf8')
    assert.match(src, /hostTestSpeak/)
    assert.match(src, /hostTestRecognizeWav/)
    assert.match(src, /tryRefreshSession/)
    assert.match(src, /sessionAccessStillLive/)
    assert.match(src, /requestHostCapabilitySheet/)
    assert.match(home, /setInviteGateState\('skipped'\)/)
    assert.match(home, /setInviteGateState\('redeemed'\)/)
    assert.match(home, /markFirstRunDone/)
    assert.match(home, /markCreateGuideDone/)
    assert.match(home, /clearLastSession/)
    assert.match(src, /hostProbeEnterHome/)
    assert.match(src, /hostProbeGoHome/)
    assert.match(src, /hostProbeAdoptSession/)
    assert.match(src, /hostProbeExportSession/)
    assert.match(src, /setCloudSessionToken/)
    assert.match(src, /setCloudEnabled/)
    assert.match(
      src.slice(src.indexOf('export async function hostProbeAdoptSession')),
      /setCloudEnabled[\s\S]*hostProbeRefreshSession[\s\S]*settleHostProbeHome[\s\S]*applyAfterCloudSession/,
    )
    assert.match(src, /applyAfterCloudSession/)
    assert.match(src, /__sepzokHostProbe/)
    assert.match(src, /studioToolFailures/)
    assert.doesNotMatch(src, /window\.pocket\s*=/)
    assert.doesNotMatch(src, /e2e-mock-session|E2E_AUTH_TOKEN/)
    assert.match(src, /installCreateReplayLab/)
    assert.match(src, /provideConnectionId/)
    assert.match(src, /createReplayActive/)
    assert.match(src, /studioPlanFiles/)
    assert.match(src, /studioAppMeta/)
    assert.match(src, /pickStudioProbeTextFiles/)
    assert.match(src, /hostProbeSeedCatalog/)
    assert.match(src, /hostProbeCatalogPerf/)
    assert.match(src, /hostProbePurgePerfCatalog/)
    assert.match(src, /hostProbeMeasureListApps/)
    assert.match(src, /hostProbeOpenChatsSurface/)
    assert.match(src, /from '\.\/hostProbeCatalog\.ts'/)
    assert.match(src, /from '\.\/hostProbeHome\.ts'/)
    assert.match(src, /from '\.\/hostProbePerf\.ts'/)
    assert.match(perf, /export async function hostProbeMeasureHostNavJank/)
    assert.match(perf, /export async function hostProbeMeasureCatalogNav/)
    const catalog = readFileSync(join(here, 'hostProbeCatalog.ts'), 'utf8')
    assert.match(catalog, /CATALOG_SCALE_SEED_PREFIX/)
    assert.match(catalog, /export async function hostProbeSeedCatalog/)
    assert.match(catalog, /export async function hostProbeCatalogPerf/)
    assert.match(src, /unbindHostProbeStudioPlanFiles/)
    assert.match(src, /unbindHostProbeStudioAppMeta/)
    const view = readStudioViewSource()
    assert.match(view, /pickStudioProbeTextFiles/)
    assert.match(view, /pickStudioAppMeta/)
    assert.match(view, /unbindHostProbeStudioPlanFiles/)
    assert.match(view, /unbindHostProbeStudioAppMeta/)
    assert.match(
      view,
      /if \(!sessionActive\) return[\s\S]{0,500}bindHostProbeStudioPlanFiles/,
    )
    assert.doesNotMatch(view, /path === 'index.html'/)
    assert.match(src, /copyOfficialTemplate/)
    assert.match(src, /openInstalledLightApp/)
    assert.match(src, /hostProbeOpenStudioEdit/)
    assert.match(src, /hostProbeSeedPlanArchiveApp/)
    assert.match(src, /bindHostProbeOpenStudioEdit/)
    assert.match(src, /grantAppRequestedCapabilities/)
    assert.match(src, /selectReplyProvider/)
    const appSrc = readAppSource()
    assert.match(appSrc, /bindHostProbeOpenStudioEdit/)
    assert.match(appSrc, /openStudio\(app, \{ intent: 'edit', openChat: false \}/)
  })

  it('snapshot marks the invite page open without a session', () => {
    ;(globalThis as { document?: unknown }).document = {
      querySelector(sel: string) {
        if (sel === '.invite-gate-page') return {}
        return null
      },
    }
    const snap = snapshotHostProbe()
    assert.equal(snap.hasToken, false)
    assert.equal(snap.inviteOpen, true)
    assert.doesNotMatch(JSON.stringify(snap), /eyJ|sessionToken/)
    assert.deepEqual(hostProbeExportSession(), { error: 'no_session' })
    assert.deepEqual(hostProbeGoHome(), { ok: false, error: 'no_session' })
    assert.equal(mem.get('sepzok.inviteGate.v1'), undefined)
    delete (globalThis as { document?: unknown }).document
  })

  it('dismissInvite on the invite page does not skip as a guest', () => {
    ;(globalThis as { document?: unknown }).document = {
      querySelector(sel: string) {
        if (sel === '.invite-gate-page') return {}
        return null
      },
    }
    assert.equal(hostProbeDismissInvite(), 'none')
    assert.equal(mem.get('sepzok.inviteGate.v1'), undefined)
    assert.equal(mem.has('sepzok.cloud.sessionToken'), false)
    delete (globalThis as { document?: unknown }).document
  })

  it('enterHome settles guest home without writing a session token', () => {
    resetHostCapabilitySheetDismissedForTests()
    const reloads: number[] = []
    const loc = { reload: () => { reloads.push(1) } }
    Object.defineProperty(globalThis, 'location', {
      value: loc,
      configurable: true,
    })
    mem.set(LAST_SESSION_KEY, JSON.stringify({ view: 'studio' }))
    ;(globalThis as { document?: unknown }).document = {
      querySelector(sel: string) {
        if (sel === '.invite-gate-page') return {}
        return null
      },
    }
    const out = hostProbeEnterHome()
    assert.equal(out.ok, true)
    assert.equal(out.reloading, true)
    assert.equal(out.inviteSettled, true)
    assert.equal(out.firstRunPhase, 'done')
    assert.equal(mem.get('sepzok.inviteGate.v1'), 'skipped')
    assert.notEqual(mem.get('sepzok.inviteGate.v1'), 'redeemed')
    assert.equal(mem.get('sepzok.firstRun.phase'), 'done')
    assert.equal(mem.get('sepzok.onboarding.done'), '1')
    assert.equal(mem.get('sepzok.createGuide.done'), '1')
    assert.equal(mem.get('sepzok.capabilitySheet.dismissed'), '1')
    assert.equal(mem.has(LAST_SESSION_KEY), false)
    assert.equal(mem.has('sepzok.cloud.sessionToken'), false)
    assert.equal(reloads.length, 1)
    assert.equal(maybeOfferHostCapabilitySheetAfterHold('asr'), false)
    const api = createHostProbeApi()
    assert.equal(typeof api.enterHome, 'function')
    delete (globalThis as { document?: unknown }).document
  })

  it('enterHome does not reload when login UI is already gone', () => {
    const reloads: number[] = []
    Object.defineProperty(globalThis, 'location', {
      value: { reload: () => { reloads.push(1) } },
      configurable: true,
    })
    ;(globalThis as { document?: unknown }).document = {
      querySelector() {
        return null
      },
    }
    const out = hostProbeEnterHome()
    assert.equal(out.ok, true)
    assert.equal(out.reloading, false)
    assert.equal(out.inviteSettled, true)
    assert.equal(reloads.length, 0)
    delete (globalThis as { document?: unknown }).document
  })

  it('goHome fails without a session and does not skip invite', () => {
    const out = hostProbeGoHome()
    assert.deepEqual(out, { ok: false, error: 'no_session' })
    assert.equal(mem.get('sepzok.inviteGate.v1'), undefined)
  })

  it('adoptSession writes a test JWT, redeems invite, and omits the token from returns', async () => {
    const token = jwtWithExp(1_800_000_000)
    mem.set(LAST_SESSION_KEY, JSON.stringify({ view: 'studio' }))
    const out = await hostProbeAdoptSession({
      sessionToken: token,
      refreshToken: 'refresh-not-jwt',
    })
    assert.equal(out.ok, true)
    if (!out.ok) return
    assert.equal(out.hasToken, true)
    assert.equal(out.inviteSettled, true)
    assert.equal(mem.get('sepzok.inviteGate.v1'), 'redeemed')
    assert.equal(mem.has(LAST_SESSION_KEY), false)
    assert.equal(mem.get('sepzok.cloud.sessionToken'), token)
    assert.doesNotMatch(JSON.stringify(out), /eyJ|sessionToken/)
    const snap = snapshotHostProbe()
    assert.equal(snap.hasToken, true)
    assert.doesNotMatch(JSON.stringify(snap), /eyJ|sessionToken/)
    const exported = hostProbeExportSession()
    assert.equal('sessionToken' in exported, true)
    if ('sessionToken' in exported) {
      assert.equal(exported.sessionToken, token)
    }
    const api = createHostProbeApi()
    assert.equal(typeof api.goHome, 'function')
    assert.equal(typeof api.adoptSession, 'function')
    assert.equal(typeof api.exportSession, 'function')
    assert.equal(typeof api.clearCloudSession, 'function')
    assert.equal(typeof api.seedCloudCapProcesses, 'function')
    assert.equal(typeof api.parkedOverlay, 'function')
    bindParkedOverlayReplayInstaller(null)
    assert.deepEqual(api.parkedOverlay(), { ok: false, error: 'unbound' })
    assert.equal(typeof api.studioToolFailures, 'function')
    assert.deepEqual(api.studioToolFailures(), [])
    assert.deepEqual(
      pickStudioProbeTextFiles({
        'index.html': '<html></html>',
        'main.js': 'sepzok.quickAction.consume()',
        'styles.css': 'body{}',
        'icon.png': 'binary',
        skip: 1,
      }),
      {
        'index.html': '<html></html>',
        'main.js': 'sepzok.quickAction.consume()',
        'styles.css': 'body{}',
      },
    )
    assert.deepEqual(
      pickStudioAppMeta({
        id: 'uuid-app',
        icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
        quickActions: [{ id: 'write' }],
        requestedCapabilities: [{ connectionId: 'light:uuid-app' }],
      }),
      {
        id: 'uuid-app',
        quickActionIds: ['write'],
        requestedConnectionIds: ['light:uuid-app'],
        iconId: 'wallet',
        iconColor: '#1d3a2d',
        iconBackground: '#e8f0ec',
        createPlanLabels: [],
        createPlanUsable: false,
      },
    )
    bindHostProbeStudioToolFailures(() => [
      {
        tool: 'set_icon',
        args: '{"icon":"settings"}',
        error: 'set_icon 需要 id',
        narrative: 'Failed: Set app icon',
      },
    ])
    assert.equal(api.studioToolFailures()[0]?.args, '{"icon":"settings"}')
  })

  it('goHome with an existing session clears last session and does not skip', () => {
    const token = jwtWithExp(1_800_000_000)
    mem.set('sepzok.cloud.sessionToken', token)
    mem.set('sepzok.inviteGate.v1', 'redeemed')
    mem.set(LAST_SESSION_KEY, JSON.stringify({ view: 'run', appId: 'demo' }))
    const out = hostProbeGoHome()
    assert.equal(out.ok, true)
    if (!out.ok) return
    assert.equal(out.hasToken, true)
    assert.equal(mem.get('sepzok.inviteGate.v1'), 'redeemed')
    assert.notEqual(mem.get('sepzok.inviteGate.v1'), 'skipped')
    assert.equal(mem.has(LAST_SESSION_KEY), false)
    assert.equal(mem.get('sepzok.cloud.sessionToken'), token)
  })

  it('older StudioView unbind does not clear the later bind', () => {
    const api = createHostProbeApi()
    const older = () => ({ 'index.html': 'older' })
    const newer = () => ({ 'index.html': 'newer' })
    const olderMeta = () => ({
      id: 'old',
      quickActionIds: [] as string[],
      requestedConnectionIds: [] as string[],
      iconId: '',
      iconColor: '',
      iconBackground: '',
      createPlanLabels: [] as string[],
      createPlanUsable: false,
    })
    const newerMeta = () => ({
      id: 'new',
      quickActionIds: ['write'],
      requestedConnectionIds: ['light:new'],
      iconId: 'note',
      iconColor: '#1d3a2d',
      iconBackground: '#e8f0ec',
      createPlanLabels: [] as string[],
      createPlanUsable: false,
    })
    bindHostProbeStudioPlanFiles(older)
    bindHostProbeStudioAppMeta(olderMeta)
    bindHostProbeStudioPlanFiles(newer)
    bindHostProbeStudioAppMeta(newerMeta)
    unbindHostProbeStudioPlanFiles(older)
    unbindHostProbeStudioAppMeta(olderMeta)
    assert.equal(api.studioPlanFiles()['index.html'], 'newer')
    assert.equal(api.studioAppMeta()?.id, 'new')
    unbindHostProbeStudioPlanFiles(newer)
    unbindHostProbeStudioAppMeta(newerMeta)
    assert.deepEqual(api.studioPlanFiles(), {})
    assert.equal(api.studioAppMeta(), null)
  })

  it('openApp reports unbound when the host has not registered a sink', () => {
    const api = createHostProbeApi()
    const out = hostProbeOpenApp('demo-reply-chat')
    assert.equal(out.ok, false)
    if (out.ok) return
    assert.match(out.error, /未注册|回调/)
    assert.equal(typeof api.copyOfficial, 'function')
    assert.equal(typeof api.openApp, 'function')
    assert.equal(typeof api.grantRequested, 'function')
    assert.equal(typeof api.selectSlm, 'function')
  })
})
