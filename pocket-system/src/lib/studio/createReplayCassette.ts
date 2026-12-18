import {
  bindCreateReplayApp,
  clearCreateReplayBind,
  createReplayScope,
  isCreateReplayActive,
  setReplayChatFacade,
} from './replayChatRegistry.ts'
import { t } from '../i18n/runtime.ts'
import { setPreviewCheckRunner } from '../agent/previewCheck.ts'
import { setPreviewInteractRunner } from '../agent/previewInteract.ts'
import { setAppTestRunner, type AppTestRunner } from '../agent/appTestRunner.ts'
import {
  applyHostPlugin,
  disposeHostPlugin,
  registerHostPlugin,
  unregisterHostPlugin,
} from '../capability/context.ts'
import { resetLightAppInvokeForTests, setLightAppListApps } from '../capability/lightAppInvoke.ts'
import { HOST_SPACES } from '../capability/hostSpaces.generated.ts'
import { createEmptyApp } from '../db.ts'
import { isEmptyStarterApp } from './emptyStarter.ts'
import { replayNoToolsPhase } from './createImIntent.ts'
import { createIdeaHoldMs, ideaFreezeLog } from './ideaFreezeDebug.ts'
import { createByokProvider, normalizeEffortBindings } from '../llm/aiProviders.ts'
import { setHostTtsLabMuted } from '../speech/speechBridge.generated.ts'
import type { ApiSettings, AppFileMap, PocketApp } from '../../types'
import { hasPreviewableCreateLayout } from './createLayout.ts'
import { buildCreateReplayLoopDocument, completionToOpenAi } from './createReplayLoopDoc.ts'
import type {
  CreateReplayCompletion,
  CreateReplayFixture,
  CreateReplayToolPhase,
  InstallCreateReplayLabOpts,
} from './createReplayTypes.ts'
import {
  phaseCompletions,
  noToolsJson,
  ideaJsonForLlmPick,
  isFixtureSource,
  requestOpensUserTurn,
  userMessageFingerprint,
  isCreateReplayAutofixUserPrompt,
  pickCreateReplayToolPhase,
  sanitizePlanPhaseForEmptyStarter,
} from './createReplayPhases.ts'
import {
  CREATE_REPLAY_PLUGIN_ID,
  fixtureNeedsProvideConnection,
  loadCreateReplayFixture,
  loadPromoReplayFixture,
  readCreateReplayQuery,
  withActionInvokeProvideConnection,
} from './createReplayFixtureRegistry.ts'

/** Bumped on each install so a parked Studio's in-flight chatCompletions
 * cannot advance the new fixture's tool index. */
let createReplayGeneration = 0

let replayInstalled = false
/** Read-only view of the installed cassette's per-phase queue position (tests). */
let replayQueueProbe: (() => Record<CreateReplayToolPhase, number>) | null = null
let replayChat: {
  chatCompletions: (params: {
    body?: {
      tools?: unknown[]
      messages?: ReadonlyArray<{ role?: string; content?: unknown }>
    }
    onContent?: (cumulative: string) => void
  }) => Promise<{ status: number; text: string }>
} | null = null

function syncReplayRegistry(nextScope?: Parameters<typeof setReplayChatFacade>[2]): void {
  setReplayChatFacade(replayChat, replayInstalled, nextScope)
}

export function nativeCreateReplayLabAllowed(): boolean {
  if (typeof window === 'undefined') return false
  const bridge = window.SepzokAndroid
  if (!bridge || typeof bridge.createReplayLabAllowed !== 'function') return false
  try {
    return bridge.createReplayLabAllowed() === true
  } catch {
    return false
  }
}

export function createReplayLabAllowed(opts?: { dev?: boolean }): boolean {
  const dev =
    opts?.dev ??
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV === true)
  return Boolean(dev) || nativeCreateReplayLabAllowed()
}

/** One 做同款 card is one app: promo edits cursor lives on that cassette only. */
type PromoContinueState = {
  edits: string[]
  index: number
}

type ProductCassetteState = {
  remixId: string
  appId: string
  promoContinue: PromoContinueState | null
}

/** Official 做同款 cassette bound to exactly one app (null = none / lab only). */
let productCassette: ProductCassetteState | null = null

/**
 * Replay test runner: the recorded run_tests results are already validated, so a
 * replay answers run_tests with a pass. Gate semantics stay real: the tool still
 * has to be called, and suite coverage / thin-UI checks still run in the tool.
 */
export const REPLAY_APP_TEST_RUNNER: AppTestRunner = async ({ waitMs, suite }) => ({
  ok: true,
  waitMs,
  suite,
  capabilityMode: 'stub',
  empty: false,
  results: [],
  screenshots: [],
  runtimeErrors: [],
})

function armPromoContinueOnCassette(fixture: CreateReplayFixture, appId: string): void {
  if (!productCassette || productCassette.appId !== appId) return
  productCassette.promoContinue = {
    edits: [...(fixture.promo?.edits ?? [])],
    index: 0,
  }
}

/**
 * Official 做同款 may drain scripted promo edits only after the first usable
 * preview landed on this app (not a false finish on the empty starter).
 */
export function isPromoRemixEligibleForContinue(app: {
  id: string
  files: AppFileMap
  productRemixReplayId?: string
}): boolean {
  const remixId = app.productRemixReplayId?.trim()
  const id = String(app.id || '').trim()
  if (!remixId || !id) return false
  if (!productCassette || productCassette.appId !== id) return false
  if (!productCassette.promoContinue) return false
  if (isEmptyStarterApp(app.files)) return false
  return hasPreviewableCreateLayout(app.files)
}

/** After a finished promo run: the next recorded edit on this app, if any. */
export function takePromoRemixContinue(
  appId: string,
): { kind: 'edit'; text: string } | null {
  const id = String(appId || '').trim()
  if (!id || !productCassette || productCassette.appId !== id) return null
  const state = productCassette.promoContinue
  if (!state) return null
  if (state.index < state.edits.length) {
    const text = state.edits[state.index]
    state.index += 1
    return { kind: 'edit', text }
  }
  productCassette.promoContinue = null
  return null
}

function remixFixtureForInstall(fixture: CreateReplayFixture): CreateReplayFixture {
  const starter = { ...createEmptyApp('新应用').files }
  const plan = sanitizePlanPhaseForEmptyStarter(fixture.plan, starter)
  if (plan === fixture.plan) return fixture
  return { ...fixture, plan }
}

/** Throws when 做同款 would fall through to a real model instead of scripted replay. */
export function assertProductRemixReplayReady(): void {
  if (!replayInstalled || !replayChat) {
    throw new Error(t('chrome.remix.replayRequired'))
  }
}

/** Product 做同款: sync install already bound to one Studio app id. */
const RECORDED_GATEWAY_PLUGIN_ID = 'promo-record-gateway'
let recordedHostEnvTeardown: (() => void) | null = null

/**
 * Install the phone state a recording ran on (see promo.hostEnvironment). A recording without
 * it runs on a phone with no light apps, so a replayed call_capability finds nothing.
 */
function installRecordedHostEnvironment(fixture: CreateReplayFixture): void {
  recordedHostEnvTeardown?.()
  recordedHostEnvTeardown = null
  const env = fixture.promo?.hostEnvironment
  if (!env) return
  setLightAppListApps(async () =>
    env.lightApps.map((app) => ({ ...app, updatedAt: Date.now() }) as PocketApp),
  )
  registerHostPlugin({
    id: RECORDED_GATEWAY_PLUGIN_ID,
    kind: 'capability',
    space: HOST_SPACES.http,
    provides: [HOST_SPACES.http],
    requires: [],
    layer: 'L1',
    titleKey: 'settings.hostPlugin.http.title',
    summaryKey: 'settings.hostPlugin.http.summary',
    resolveState: () => 'active',
  })
  applyHostPlugin(RECORDED_GATEWAY_PLUGIN_ID)
  recordedHostEnvTeardown = () => {
    resetLightAppInvokeForTests()
    disposeHostPlugin(RECORDED_GATEWAY_PLUGIN_ID)
    unregisterHostPlugin(RECORDED_GATEWAY_PLUGIN_ID)
  }
}

export function installProductRemixReplayForApp(
  fixture: CreateReplayFixture,
  appId: string,
  remixId: string,
): CreateReplayFixture {
  const boundId = String(appId || '').trim()
  const id = String(remixId || '').trim()
  if (!boundId) throw new Error('create-replay: product remix requires appId')
  if (!id) throw new Error('create-replay: product remix requires remixId')
  const prepared = remixFixtureForInstall(fixture)
  installCreateReplayLlm(prepared)
  installRecordedHostEnvironment(fixture)
  productCassette = { remixId: id, appId: boundId, promoContinue: null }
  syncReplayRegistry({ kind: 'app', appId: boundId })
  setPreviewCheckRunner(async ({ waitMs }) => ({
    ok: true,
    waitMs,
    errors: [],
    consoles: [],
  }))
  // Recorded 做同款 already validated the page; live preview interaction must not
  // block the replayed finish gate (same stance as check_preview / run_tests).
  setPreviewInteractRunner(async () => ({
    ok: true,
    logs: [],
  }))
  setAppTestRunner(REPLAY_APP_TEST_RUNNER)
  setHostTtsLabMuted(true)
  armPromoContinueOnCassette(prepared, boundId)
  const document = {
    ...buildCreateReplayLoopDocument(prepared, boundId),
    id: prepared.id,
  }
  applyNativeProductRemix(JSON.stringify(document))
  assertProductRemixReplayReady()
  return prepared
}

let ensureRemixInFlight: { key: string; run: Promise<void> } | null = null

/** True while an official Discover 做同款 cassette (not DEV lab) is installed. */
export function isProductRemixReplayInstalled(): boolean {
  return productCassette != null
}

/**
 * Drop a product cassette that does not belong to this Studio open, or claim a
 * DEV lab cassette for the first Studio app. Sync — no dynamic import.
 */
export function reconcileCreateReplayForStudioOpen(app: {
  id: string
  productRemixReplayId?: string
}): void {
  if (!isCreateReplayActive()) return
  const appId = String(app.id || '').trim()
  if (!appId) return
  if (productCassette) {
    const remixId = app.productRemixReplayId?.trim()
    if (
      remixId &&
      remixId === productCassette.remixId &&
      appId === productCassette.appId
    ) {
      return
    }
    uninstallCreateReplay()
    return
  }
  bindCreateReplayApp(appId)
}

/** Before a non-remix create or when switching apps — sync uninstall stray product cassette. */
export function uninstallLingeringProductCassetteUnlessApp(appId: string): void {
  if (!productCassette) return
  const id = String(appId || '').trim()
  if (id && productCassette.appId === id) return
  uninstallCreateReplay()
}

/**
 * The recording lives in memory; it is dropped when Studio parks, another app
 * opens, or the process restarts. An app that still carries its 做同款 id has an
 * unfinished scripted create, so every run re-arms that recording and binds it
 * to this app before settings are resolved. No-op for any other app.
 */
export async function ensureProductRemixReplayForApp(app: {
  id: string
  productRemixReplayId?: string
}): Promise<void> {
  const replayId = app.productRemixReplayId?.trim()
  if (!replayId) return
  const sc = createReplayScope()
  if (
    productCassette &&
    productCassette.remixId === replayId &&
    productCassette.appId === app.id &&
    isCreateReplayActive() &&
    sc?.kind === 'app' &&
    sc.appId === app.id
  ) {
    return
  }
  const key = `${app.id}:${replayId}`
  if (ensureRemixInFlight?.key === key) return ensureRemixInFlight.run
  const run = (async () => {
    try {
      const fixture = remixFixtureForInstall(await loadPromoReplayFixture(replayId))
      installProductRemixReplayForApp(fixture, app.id, replayId)
    } catch (err) {
      uninstallCreateReplay()
      throw err
    }
  })()
  const entry = { key, run }
  ensureRemixInFlight = entry
  try {
    await run
  } finally {
    if (ensureRemixInFlight === entry) ensureRemixInFlight = null
  }
}

export function applyNativeProductRemix(json: string): void {
  if (typeof window === 'undefined') return
  const payload = String(json ?? '')
  const clearing = !payload.trim()
  const needsBridge = !clearing && nativeCreateReplayLabAllowed()
  const bridge = window.SepzokAndroid
  if (!bridge || typeof bridge.setProductRemixDocument !== 'function') {
    if (needsBridge) {
      throw new Error(t('chrome.remix.nativeBridgeRequired'))
    }
    return
  }
  const token = window.__sepzokHostBridgeToken?.trim() || ''
  const raw = bridge.setProductRemixDocument(token, payload)
  if (typeof raw !== 'string' || !raw.trim()) {
    if (needsBridge) {
      throw new Error(t('chrome.remix.nativeBridgeRequired'))
    }
    return
  }
  try {
    const parsed = JSON.parse(raw) as { ok?: boolean; error?: string }
    if (parsed.ok === false) {
      throw new Error(parsed.error || t('chrome.remix.nativeBridgeRequired'))
    }
  } catch (err) {
    if (err instanceof SyntaxError) {
      if (needsBridge) {
        throw new Error(t('chrome.remix.nativeBridgeRequired'))
      }
      return
    }
    throw err
  }
}

function applyNativeCreateReplayLab(id: string | null): void {
  if (typeof window === 'undefined') return
  const bridge = window.SepzokAndroid
  if (!bridge || typeof bridge.setCreateReplayLab !== 'function') return
  const token = window.__sepzokHostBridgeToken?.trim() || ''
  const raw = bridge.setCreateReplayLab(token, id ?? '')
  if (typeof raw !== 'string' || !raw.trim()) return
  try {
    const parsed = JSON.parse(raw) as { ok?: boolean; error?: string }
    if (parsed.ok === false) {
      if (!id) return
      throw new Error(parsed.error || 'setCreateReplayLab failed')
    }
  } catch (err) {
    if (err instanceof SyntaxError) return
    throw err
  }
}

/** Installs the scripted LLM only. Does not open Studio or seed the composer. */
export function installCreateReplayLab(
  id: string,
  opts?: InstallCreateReplayLabOpts,
): CreateReplayFixture {
  if (!createReplayLabAllowed(opts)) {
    throw new Error('create-replay lab is not allowed')
  }
  let fixture = loadCreateReplayFixture(id)
  if (fixtureNeedsProvideConnection(fixture)) {
    if (!opts?.provideConnectionId) {
      throw new Error(`create-replay: ${id} needs provideConnectionId`)
    }
    fixture = withActionInvokeProvideConnection(fixture, opts.provideConnectionId)
  }
  setHostTtsLabMuted(true)
  installCreateReplayLlm(fixture)
  syncReplayRegistry({ kind: 'lab' })
  setPreviewCheckRunner(async ({ waitMs }) => ({
    ok: true,
    waitMs,
    errors: [],
    consoles: [],
  }))
  setAppTestRunner(REPLAY_APP_TEST_RUNNER)
  try {
    applyNativeCreateReplayLab(id)
  } catch (err) {
    uninstallCreateReplay()
    throw err
  }
  return fixture
}

export function createReplaySettings(): ApiSettings {
  const providers = [
    createByokProvider({
      id: 'create-replay',
      name: 'Create replay',
      apiKey: 'sk-create-replay',
      baseUrl: 'https://create-replay.local/v1',
      models: ['create-replay'],
    }),
  ]
  return {
    apiKey: 'sk-create-replay',
    baseUrl: 'https://create-replay.local/v1',
    model: 'create-replay',
    providers,
    effortBindings: normalizeEffortBindings(null, providers),
    aiTransport: 'byok',
  }
}

/** After `installCreateReplayLlm` in unit tests, arm DEV-lab scope (production uses lab/product install entrypoints). */
export function armCreateReplayLabScopeForTests(): void {
  syncReplayRegistry({ kind: 'lab' })
}

export function installCreateReplayLlm(
  source: CreateReplayFixture | CreateReplayCompletion[],
  opts?: { forcePhase?: CreateReplayToolPhase },
): () => void {
  clearCreateReplayBind()
  productCassette = null
  const fixture = isFixtureSource(source) ? source : null
  const linear = fixture ? null : source
  const toolIndex: Record<CreateReplayToolPhase, number> = {
    plan: 0,
    layout: 0,
    layoutIterate: 0,
    fill: 0,
    fillIterate: 0,
  }
  let linearIndex = 0
  let ideaIndex = 0
  replayQueueProbe = () => {
    const out = {} as Record<CreateReplayToolPhase, number>
    for (const phase of Object.keys(toolIndex) as CreateReplayToolPhase[]) {
      out[phase] = fixture
        ? Math.max(0, phaseCompletions(fixture, phase).length - toolIndex[phase])
        : 0
    }
    return out
  }
  let lastUsers = ''
  let stopUntilNewUser = false
  const myGeneration = ++createReplayGeneration
  const assertCurrent = () => {
    if (myGeneration !== createReplayGeneration) {
      throw new Error('create-replay: superseded by a newer install')
    }
  }
  disposeHostPlugin(CREATE_REPLAY_PLUGIN_ID)
  unregisterHostPlugin(CREATE_REPLAY_PLUGIN_ID)
  replayChat = {
    chatCompletions: async (params: {
      body?: {
        tools?: unknown[]
        messages?: ReadonlyArray<{ role?: string; content?: unknown }>
      }
      onContent?: (cumulative: string) => void
    }) => {
      assertCurrent()
      if (!params.body?.tools?.length) {
            const phase = replayNoToolsPhase(params.body?.messages)
            let content: string
            if (!fixture) {
              throw new Error('create-replay: no-tools rounds need a fixture')
            }
            const usedIdea = phase === 'idea' ? ideaIndex : 0
            content =
              phase === 'idea'
                ? ideaJsonForLlmPick(fixture, usedIdea, params.body?.messages) ??
                  noToolsJson(fixture, phase, usedIdea)
                : noToolsJson(fixture, phase, usedIdea)
            if (phase === 'idea') {
              const hold = createIdeaHoldMs()
              if (hold > 0) {
                ideaFreezeLog('idea-hold', { hold, usedIdea })
                await new Promise((resolve) => {
                  setTimeout(resolve, hold)
                })
                assertCurrent()
              }
              ideaIndex += 1
            }
            params.onContent?.(content)
            return {
              status: 200,
              text: JSON.stringify({
                id: `create-replay-${phase}`,
                choices: [
                  {
                    finish_reason: 'stop',
                    message: { role: 'assistant', content },
                  },
                ],
                usage: { prompt_tokens: 4, completion_tokens: 4, total_tokens: 8 },
              }),
            }
          }
          const users = userMessageFingerprint(params.body?.messages)
          if (users !== lastUsers || requestOpensUserTurn(params.body?.messages)) {
            lastUsers = users
            stopUntilNewUser = false
          }
          if (stopUntilNewUser) {
            params.onContent?.('')
            return {
              status: 200,
              text: JSON.stringify({
                id: `create-replay-stop`,
                choices: [
                  {
                    finish_reason: 'stop' as const,
                    message: { role: 'assistant', content: '' },
                  },
                ],
                usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 },
              }),
            }
          }
          // Empty-starter sandbox autofix must not burn plan → layout writes.
          if (!opts?.forcePhase && isCreateReplayAutofixUserPrompt(users)) {
            params.onContent?.('')
            return {
              status: 200,
              text: JSON.stringify({
                id: `create-replay-skip-autofix`,
                choices: [
                  {
                    finish_reason: 'stop' as const,
                    message: { role: 'assistant', content: '' },
                  },
                ],
                usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 },
              }),
            }
          }
          let next: CreateReplayCompletion | undefined
          if (fixture) {
            let phase = opts?.forcePhase ?? pickCreateReplayToolPhase(users)
            let queue = phaseCompletions(fixture, phase)
            next = queue[toolIndex[phase]]
            if (!next && !opts?.forcePhase && phase === 'plan') {
              phase = 'layout'
              queue = phaseCompletions(fixture, phase)
              next = queue[toolIndex[phase]]
            }
            if (!next) {
              params.onContent?.('')
              return {
                status: 200,
                text: JSON.stringify({
                  id: `create-replay-stop-${phase}`,
                  choices: [
                    {
                      finish_reason: 'stop' as const,
                      message: { role: 'assistant', content: '' },
                    },
                  ],
                  usage: { prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 },
                }),
              }
            }
            toolIndex[phase] += 1
          } else {
            next = linear?.[linearIndex]
            if (!next) {
              throw new Error('create-replay: no more completions')
            }
            linearIndex += 1
          }
          assertCurrent()
          // A recorded finish or ask_user is replayed as recorded. The host may reject it (the
          // recording holds those rejections too), so the loop keeps asking and the next
          // recorded turn must still be served; only the forced phase stops the cassette.
          if (opts?.forcePhase) {
            stopUntilNewUser = true
          }
      const payload = completionToOpenAi(
        next,
        linearIndex + Object.values(toolIndex).reduce((a, b) => a + b, 0),
      )
      params.onContent?.(next.content ?? '')
      return { status: 200, text: JSON.stringify(payload) }
    },
  }
  replayInstalled = true
  syncReplayRegistry({ kind: 'lab' })
  return uninstallCreateReplay
}

/** Recorded tool turns not yet played, per phase; null when no cassette is installed. */
export function createReplayRemainingTurns(): Record<CreateReplayToolPhase, number> | null {
  return replayQueueProbe ? replayQueueProbe() : null
}

export function uninstallCreateReplay(): void {
  replayQueueProbe = null
  createReplayGeneration += 1
  recordedHostEnvTeardown?.()
  recordedHostEnvTeardown = null
  disposeHostPlugin(CREATE_REPLAY_PLUGIN_ID)
  unregisterHostPlugin(CREATE_REPLAY_PLUGIN_ID)
  replayInstalled = false
  replayChat = null
  productCassette = null
  syncReplayRegistry(null)
  setPreviewCheckRunner(null)
  setPreviewInteractRunner(null)
  setAppTestRunner(null)
  setHostTtsLabMuted(false)
  applyNativeCreateReplayLab(null)
  applyNativeProductRemix('')
}

/** DEV query only. Official / release builds ignore `pocket-create-replay`. */
export function startCreateReplayFromQuery(opts?: {
  search?: string
  dev?: boolean
}): CreateReplayFixture | null {
  const dev =
    opts?.dev ??
    (typeof import.meta !== 'undefined' && import.meta.env?.DEV === true)
  if (!dev) return null
  const id = readCreateReplayQuery(opts?.search)
  if (!id) return null
  const fixture = loadCreateReplayFixture(id)
  if (fixtureNeedsProvideConnection(fixture)) return null
  return installCreateReplayLab(id, { dev: true })
}
