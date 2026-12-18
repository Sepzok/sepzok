/**
 * Light-app capability invoke: heal in place, then retry the same call.
 * Does not wrap Agent / assertOfficialCapabilityGranted.
 * Never rewrites sepzok-reply → sepzok-llm.
 */
import { isNativeShell } from '../platformShell.ts'
import type { PocketApp } from '../../types.ts'
import { rewriteOfficialConnectionId } from './officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import { t } from '../i18n/runtime.ts'
import { onDeviceLoadGateReason } from '../llm/ondevice/catalog.ts'
import type { HostPermissionGroup } from '../hostPermissions.ts'
import { waitForAppGrant } from './grantWait.ts'
import { waitForPackEnable, type PackEnableKind } from './packEnable.ts'
import {
  listOnDeviceModelsFromNative,
  readOnDeviceLlmRuntimeStatus,
  readOnDeviceRecommend,
} from '../llm/ondevice/infer.ts'
import { loadOnDeviceLlmPrefs } from '../llm/ondevice/prefs.ts'
import {
  DEFAULT_ONDEVICE_ASR_ID,
  DEFAULT_ONDEVICE_TTS_ID,
  resolveDefaultSlm,
} from '../ondevice/defaultStack.ts'
import { IMAGE_ENGINE_PACK_ID } from '../image/ondevice/engine.ts'
import { OCR_ENGINE_PACK_ID } from '../ocr/ondevice/engine.ts'
import { contributedPackForConnection } from '../ondevice/contributedPacks.ts'
import { LLM_ENGINE_PACK_ID } from '../llm/ondevice/engine.ts'
import {
  capabilityLane,
  isHostLocalConnection,
} from '../gateway/grantsCovered.ts'
import { hasLightAppGrant } from './lightAppGrants.ts'
import { assertLightAppPeerInstalled, listLightAppLibrary } from './lightAppInvoke.ts'
import {
  classifyPlayerCapabilityRequest,
  playerNeedNextStepKey,
} from '../player/capabilityFit.ts'
import { isPlayerBuild } from '../player/mode.ts'
import {
  loadPlayerStrippedCapabilities,
  strippedCapabilityForConnection,
} from '../player/strippedCapabilities.ts'
import { loadSettings } from '../settings.ts'
import { localWebSearchEngine } from '../webSearch/resolve.ts'
import { WEB_SEARCH_NOT_SHIPPED, webSearchCapabilityOn } from '../webSearch/shipped.ts'

export type HealKind =
  | 'grant'
  | 'select_slm'
  | 'load_slm'
  | 'load_speech'
  | 'pack_enable'
  | 'permission'
  | 'honest'

export type HealPlan = {
  kind: HealKind
  packId?: string
  packKind?: PackEnableKind
  permission?: HostPermissionGroup
}

export type EnsureReadyIo = {
  getApp: (appId: string) => Promise<PocketApp | null>
  /** Library rows a pkg:/light: peer is resolved from at call time. */
  listLibrary: () => Promise<readonly PocketApp[]>
  listGranted: (
    principal: string,
  ) => Promise<Array<{ connectionId: string; name: string }>>
  ensurePaired: (connectionId: string) => Promise<void>
  waitGrant: (app: PocketApp) => Promise<'granted' | 'cancelled'>
  waitPack: (input: {
    packId: string
    kind: PackEnableKind
  }) => Promise<'done' | 'cancelled'>
  selectSlm: (modelId: string) => Promise<void>
  loadSlm: (modelId: string) => Promise<void>
  loadSpeech: (packId: string) => Promise<void>
  installedSlmIds: () => string[]
  selectedSlmId: () => string
  loadedSlmId: () => string
  recommend: () => {
    recommendedIds: string[]
    totalRamMb: number
    availMb: number
  }
  defaultSlmId: (fit: { totalRamMb: number; availMb: number }) => string | null
  defaultSpeechPackId: (name: string) => string | null
  packIdForConnection: (connectionId: string, name: string) => {
    packId: string
    kind: PackEnableKind
  } | null
  requestPermission: (group: HostPermissionGroup) => Promise<string>
}

export class CapabilityHealError extends Error {
  heal: HealKind
  constructor(message: string, heal: HealKind) {
    super(message)
    this.name = 'CapabilityHealError'
    this.heal = heal
  }
}

function errorText(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err ?? '')
}

function isMissingLlmEngine(err: unknown): boolean {
  return /还没有对话引擎|llm_native_not_installed|llm_native_missing|llm_native_load_failed/i.test(
    errorText(err),
  )
}

export function classifyCapabilityHeal(input: {
  connectionId: string
  name: string
  error?: unknown
}): HealPlan | null {
  const connectionId = rewriteOfficialConnectionId(input.connectionId)
  const raw = errorText(input.error)
  if (!raw && !connectionId) return null
  if (connectionId === 'sepzok-video') {
    return raw ? { kind: 'honest' } : null
  }

  if (/未授权|not granted|unauthorized/i.test(raw)) {
    if (isHostLocalConnection(connectionId)) {
      return packPlan(connectionId, input.name) ?? { kind: 'honest' }
    }
    return { kind: 'grant' }
  }
  if (/low_ram|low_avail|内存不够/.test(raw)) {
    return { kind: 'honest' }
  }
  if (
    /permission|denied|麦克风|相机|RECORD_AUDIO|CAMERA|ACTIVITY_RECOGNITION/i.test(
      raw,
    )
  ) {
    const permission = permissionFor(connectionId, input.name)
    return permission ? { kind: 'permission', permission } : { kind: 'honest' }
  }
  if (
    /not_loaded|还没准备好|needs_manual_start|手动启动|已停止/i.test(raw) &&
    !/not_installed|engine_missing|engine_not_installed|还没有语音引擎|还没有对话引擎|请先下载/i.test(
      raw,
    )
  ) {
    if (connectionId === 'sepzok-reply') return { kind: 'load_slm' }
    if (connectionId === 'sepzok-speech') return { kind: 'load_speech' }
    return packPlan(connectionId, input.name) ?? { kind: 'load_slm' }
  }
  if (
    /还没有对话引擎|llm_native_not_installed|llm_native_missing|llm_native_load_failed/i.test(
      raw,
    )
  ) {
    return {
      kind: 'pack_enable',
      packKind: 'engine',
      packId: LLM_ENGINE_PACK_ID,
    }
  }
  if (
    /not_installed|engine_missing|engine_not_installed|还没有语音引擎|尚未链接|请到设置|请先下载/i.test(
      raw,
    )
  ) {
    return packPlan(connectionId, input.name) ?? { kind: 'honest' }
  }
  return null
}

function permissionFor(
  connectionId: string,
  name: string,
): HostPermissionGroup | null {
  if (
    connectionId === 'sepzok-speech' &&
    (name === 'speech_recognize' || name === 'record')
  ) {
    return 'microphone'
  }
  if (
    connectionId === 'sepzok-media' ||
    connectionId === 'sepzok-camera' ||
    connectionId === 'sepzok-detect'
  ) {
    return 'camera'
  }
  if (connectionId === 'sepzok-activity') return 'activity'
  return null
}

function isPackEnableKind(kind: string): kind is PackEnableKind {
  return (
    kind === 'slm' ||
    kind === 'speech' ||
    kind === 'engine' ||
    kind === 'image' ||
    kind === 'ocr' ||
    kind === 'decision'
  )
}

function packPlan(connectionId: string, name: string): HealPlan | null {
  if (connectionId === 'sepzok-reply') {
    return { kind: 'pack_enable', packKind: 'slm' }
  }
  if (connectionId === 'sepzok-speech') {
    return { kind: 'pack_enable', packKind: 'speech' }
  }
  if (connectionId === 'sepzok-image') {
    return { kind: 'pack_enable', packKind: 'image' }
  }
  if (connectionId === 'sepzok-ocr' || connectionId === 'sepzok-detect') {
    return { kind: 'pack_enable', packKind: 'ocr' }
  }
  const contributed = contributedPackForConnection(connectionId)
  if (contributed && isPackEnableKind(contributed.kind)) {
    return { kind: 'pack_enable', packKind: contributed.kind }
  }
  if (connectionId === 'sepzok-video') {
    return { kind: 'honest' }
  }
  void name
  return null
}

export function appRequestsConnection(
  app: PocketApp,
  connectionId: string,
  name: string,
): boolean {
  const want = rewriteOfficialConnectionId(connectionId)
  return declaredRequestedCapabilities(app).some((req) => {
    const id = rewriteOfficialConnectionId(req.connectionId?.trim())
    if (id !== want) return false
    if (!req.capabilities?.length) return true
    return req.capabilities.includes(name)
  })
}

export function isOfficialGranted(
  granted: Array<{ connectionId: string; name: string }>,
  connectionId: string,
  name: string,
): boolean {
  const want = rewriteOfficialConnectionId(connectionId)
  return granted.some(
    (row) =>
      rewriteOfficialConnectionId(row.connectionId) === want &&
      row.name === name,
  )
}

export function pickFittingInstalledSlm(
  installed: string[],
  recommend: {
    recommendedIds: string[]
    totalRamMb: number
    availMb: number
  },
): string | null {
  const tryId = (id: string): string | null => {
    if (!installed.includes(id)) return null
    const gate = onDeviceLoadGateReason(
      recommend.totalRamMb,
      recommend.availMb,
      id,
    )
    return gate ? null : id
  }
  for (const id of recommend.recommendedIds) {
    const hit = tryId(id)
    if (hit) return hit
  }
  for (const id of installed) {
    const hit = tryId(id)
    if (hit) return hit
  }
  return null
}

function cancelledMessage(kind: HealKind): string {
  if (kind === 'grant') return t('prompts.capabilityHeal.grantCancelled')
  if (kind === 'pack_enable') return t('prompts.capabilityHeal.packCancelled')
  if (kind === 'permission') {
    return t('prompts.capabilityHeal.permissionDenied')
  }
  return t('prompts.capabilityHeal.unresolved')
}

/** Gateway rows plus host-local pkg:/light: grants. Gateway down must not hide light grants. */
export async function listGrantedCapabilityRows(
  principal: string,
): Promise<Array<{ connectionId: string; name: string }>> {
  const { listHostGrantedRows } = await import('./hostGrants.ts')
  return listHostGrantedRows(principal)
}

export function defaultEnsureReadyIo(): EnsureReadyIo {
  return {
    getApp: async (appId) => {
      const { getApp } = await import('../db.ts')
      return getApp(appId)
    },
    listLibrary: listLightAppLibrary,
    listGranted: listGrantedCapabilityRows,
    ensurePaired: async (connectionId) => {
      const { ensureGatewayPaired, ensureNativeGatewayPaired } = await import('../gateway/client.ts')
      if (connectionId === 'sepzok-llm' && !isNativeShell()) return ensureGatewayPaired()
      await ensureNativeGatewayPaired()
    },
    waitGrant: waitForAppGrant,
    waitPack: waitForPackEnable,
    selectSlm: async (modelId) => {
      const { selectReplyProvider } = await import('../llm/hostSlmPrefs.ts')
      await selectReplyProvider(modelId)
    },
    loadSlm: async (modelId) => {
      const { loadOnDeviceLlmModel } = await import('../llm/ondevice/infer.ts')
      await loadOnDeviceLlmModel(modelId)
    },
    loadSpeech: async (packId) => {
      const { loadOnDeviceSpeechPack } = await import('../speech/speechBridge.generated.ts')
      await loadOnDeviceSpeechPack(packId)
    },
    installedSlmIds: () => {
      const native = listOnDeviceModelsFromNative()
      if (native.length) return native
      return loadOnDeviceLlmPrefs().installedModelIds
    },
    selectedSlmId: () => loadOnDeviceLlmPrefs().activeModelId,
    loadedSlmId: () => readOnDeviceLlmRuntimeStatus()?.loadedModelId || '',
    recommend: () => readOnDeviceRecommend(),
    defaultSlmId: (fit) => resolveDefaultSlm(fit)?.id ?? null,
    defaultSpeechPackId: (name) => {
      if (name === 'speech_recognize') return DEFAULT_ONDEVICE_ASR_ID
      if (name === 'speech_synthesis') return DEFAULT_ONDEVICE_TTS_ID
      return DEFAULT_ONDEVICE_ASR_ID
    },
    packIdForConnection: (connectionId, name) => {
      const id = rewriteOfficialConnectionId(connectionId)
      if (id === 'sepzok-reply') {
        return { packId: '', kind: 'slm' }
      }
      if (id === 'sepzok-speech') {
        return {
          packId:
            name === 'speech_synthesis'
              ? DEFAULT_ONDEVICE_TTS_ID
              : DEFAULT_ONDEVICE_ASR_ID,
          kind: 'speech',
        }
      }
      if (id === 'sepzok-image') {
        return { packId: IMAGE_ENGINE_PACK_ID, kind: 'image' }
      }
      if (id === 'sepzok-ocr' || id === 'sepzok-detect') {
        return { packId: OCR_ENGINE_PACK_ID, kind: 'ocr' }
      }
      const contributed = contributedPackForConnection(id)
      if (contributed && isPackEnableKind(contributed.kind)) {
        return { packId: contributed.id, kind: contributed.kind }
      }
      return null
    },
    requestPermission: async (group) => {
      const { requestHostPermission } = await import('../hostPermissions.ts')
      return requestHostPermission(group)
    },
  }
}

export async function applyHeal(
  plan: HealPlan,
  input: { connectionId: string; name: string; app: PocketApp },
  io: EnsureReadyIo,
): Promise<boolean> {
  if (plan.kind === 'honest') return false
  if (plan.kind === 'grant') {
    const result = await io.waitGrant(input.app)
    return result === 'granted'
  }
  if (plan.kind === 'permission') {
    if (!plan.permission) return false
    const status = await io.requestPermission(plan.permission)
    return status === 'granted' || status === 'unsupported'
  }
  if (plan.kind === 'select_slm' || plan.kind === 'load_slm') {
    return readySlm(io, { load: true, allowPack: plan.kind === 'load_slm' })
  }
  if (plan.kind === 'load_speech') {
    const packId =
      plan.packId || io.defaultSpeechPackId(input.name) || ''
    if (!packId) return false
    await io.loadSpeech(packId)
    return true
  }
  if (plan.kind === 'pack_enable') {
    const resolved = resolvePack(plan, input, io)
    if (!resolved) return false
    const result = await io.waitPack(resolved)
    if (result !== 'done') return false
    if (resolved.kind === 'slm' || resolved.kind === 'engine') {
      return readySlm(io, { load: true, allowPack: false })
    }
    if (resolved.kind === 'speech') {
      await io.loadSpeech(resolved.packId)
    }
    return true
  }
  return false
}

function resolvePack(
  plan: HealPlan,
  input: { connectionId: string; name: string },
  io: EnsureReadyIo,
): { packId: string; kind: PackEnableKind } | null {
  if (plan.packId && plan.packKind) {
    return { packId: plan.packId, kind: plan.packKind }
  }
  const mapped = io.packIdForConnection(input.connectionId, input.name)
  if (mapped?.packId) return mapped
  if (plan.packKind === 'slm' || rewriteOfficialConnectionId(input.connectionId) === 'sepzok-reply') {
    const rec = io.recommend()
    const id = io.defaultSlmId({
      totalRamMb: rec.totalRamMb,
      availMb: rec.availMb,
    })
    return id ? { packId: id, kind: 'slm' } : null
  }
  if (mapped) return mapped
  return null
}

async function readySlm(
  io: EnsureReadyIo,
  opts: { load: boolean; allowPack: boolean },
): Promise<boolean> {
  const rec = io.recommend()
  const fitted = pickFittingInstalledSlm(io.installedSlmIds(), rec)
  if (fitted) {
    const already =
      io.selectedSlmId() === fitted &&
      (!opts.load || io.loadedSlmId() === fitted)
    if (already) return true
    if (io.selectedSlmId() !== fitted) await io.selectSlm(fitted)
    if (opts.load && io.loadedSlmId() !== fitted) {
      try {
        await io.loadSlm(fitted)
      } catch (err) {
        if (!isMissingLlmEngine(err) || !opts.allowPack) throw err
        const result = await io.waitPack({
          packId: LLM_ENGINE_PACK_ID,
          kind: 'engine',
        })
        if (result !== 'done') return false
        await io.loadSlm(fitted)
      }
    }
    return true
  }
  if (!opts.allowPack) return false
  const fallback = io.defaultSlmId({
    totalRamMb: rec.totalRamMb,
    availMb: rec.availMb,
  })
  if (!fallback) return false
  const result = await io.waitPack({ packId: fallback, kind: 'slm' })
  if (result !== 'done') return false
  await io.selectSlm(fallback)
  if (opts.load) await io.loadSlm(fallback)
  return true
}

export async function ensureLightAppCapabilityReady(
  input: { appId: string; connectionId: string; name: string },
  io: EnsureReadyIo = defaultEnsureReadyIo(),
): Promise<void> {
  const connectionId = rewriteOfficialConnectionId(input.connectionId)
  if (connectionId === 'sepzok-web' && !webSearchCapabilityOn()) {
    throw new CapabilityHealError(WEB_SEARCH_NOT_SHIPPED, 'honest')
  }
  // DeepSeek Responses web_search uses the BYOK key on the host. No gateway
  // pair / sepzok-web grant — same shape as host-local plugins.
  if (
    connectionId === 'sepzok-web' &&
    input.name === 'web_search' &&
    localWebSearchEngine(loadSettings()) !== undefined
  ) {
    return
  }
  const app = await io.getApp(input.appId)
  if (!app) return

  const lightAppLane = capabilityLane(connectionId) === 'light-app'
  const hostLocalLane = isHostLocalConnection(connectionId)
  // The peer may be absent (never installed, or deleted later). That is the
  // caller's own case to answer, before any sheet asks to share with it.
  if (lightAppLane) {
    assertLightAppPeerInstalled(
      await io.listLibrary(),
      connectionId,
      input.name,
    )
  }
  // pkg:/light: and host-local plugins live on the host. Pairing / listing
  // gateway capabilities must not run here — a hanging gateway would leave the
  // caller stuck, and unpaired web still needs sepzok-decision / ocr / …
  if (!lightAppLane && !hostLocalLane) {
    await io.ensurePaired(connectionId)
  }

  const granted = lightAppLane || hostLocalLane
    ? []
    : await io.listGranted(`app:${input.appId}`)
  const requested = appRequestsConnection(app, connectionId, input.name)
  if (isPlayerBuild()) {
    const fit = classifyPlayerCapabilityRequest({
      connectionId,
      capabilities: [input.name],
    })
    if (fit === 'unavailable') {
      throw new CapabilityHealError(
        t(playerNeedNextStepKey({ connectionId })),
        'honest',
      )
    }
    // Assets the app did not request were dropped at pack time.
    const dropped = strippedCapabilityForConnection(
      connectionId,
      await loadPlayerStrippedCapabilities(),
    )
    if (dropped) {
      throw new CapabilityHealError(
        t(playerNeedNextStepKey({ connectionId })),
        'honest',
      )
    }
  }
  let allowed = lightAppLane
    ? hasLightAppGrant(`app:${input.appId}`, connectionId, input.name)
    : hostLocalLane ||
      isOfficialGranted(granted, connectionId, input.name)
  if (requested && !allowed) {
    const ok = await applyHeal({ kind: 'grant' }, { ...input, app }, io)
    if (!ok) {
      throw new CapabilityHealError(cancelledMessage('grant'), 'grant')
    }
    allowed = true
  }

  if (lightAppLane) return

  if (connectionId === 'sepzok-reply' && allowed) {
    const ok = await readySlm(io, { load: true, allowPack: true })
    if (!ok) {
      throw new CapabilityHealError(cancelledMessage('pack_enable'), 'pack_enable')
    }
  }

  if (connectionId === 'sepzok-speech' && input.name === 'speech_recognize') {
    const status = await io.requestPermission('microphone')
    if (status === 'denied') {
      throw new CapabilityHealError(cancelledMessage('permission'), 'permission')
    }
  }
}

export async function invokeLightAppCapabilityWithEnsure(input: {
  appId: string
  connectionId: string
  name: string
  args?: unknown
  invoke: (
    appId: string,
    connectionId: string,
    name: string,
    args: unknown,
  ) => Promise<unknown>
  io?: EnsureReadyIo
}): Promise<unknown> {
  const io = input.io ?? defaultEnsureReadyIo()
  const connectionId = input.connectionId
  const name = input.name
  await ensureLightAppCapabilityReady(
    { appId: input.appId, connectionId, name },
    io,
  )
  try {
    return await input.invoke(input.appId, connectionId, name, input.args)
  } catch (err) {
    const app = await io.getApp(input.appId)
    const plan = classifyCapabilityHeal({ connectionId, name, error: err })
    if (!app || !plan || plan.kind === 'honest') throw err
    if (
      plan.kind === 'grant' &&
      (!appRequestsConnection(app, connectionId, name) ||
        isHostLocalConnection(connectionId))
    ) {
      throw err
    }
    const ok = await applyHeal(plan, { connectionId, name, app }, io)
    if (!ok) {
      throw new CapabilityHealError(cancelledMessage(plan.kind), plan.kind)
    }
    return input.invoke(input.appId, connectionId, name, input.args)
  }
}

export function invokeLightAppCapabilityStreamWithEnsure(input: {
  appId: string
  connectionId: string
  name: string
  args?: unknown
  handlers: {
    onDelta: (text: string) => void
    onDone?: (payload: { text: string; status?: number }) => void
    onError?: (message: string) => void
  }
  startStream: (
    appId: string,
    connectionId: string,
    name: string,
    args: unknown,
    handlers: {
      onDelta: (text: string) => void
      onDone?: (payload: { text: string; status?: number }) => void
      onError?: (message: string) => void
    },
  ) => { cancel: () => void; done: Promise<string> }
  io?: EnsureReadyIo
}): { cancel: () => void; done: Promise<string> } {
  const io = input.io ?? defaultEnsureReadyIo()
  let cancelInner: (() => void) | null = null
  let cancelled = false
  const done = (async () => {
    await ensureLightAppCapabilityReady(
      {
        appId: input.appId,
        connectionId: input.connectionId,
        name: input.name,
      },
      io,
    )
    if (cancelled) throw new CapabilityHealError(t('errors.gateway.cancelled'), 'honest')
    const run = () => {
      const handle = input.startStream(
        input.appId,
        input.connectionId,
        input.name,
        input.args,
        input.handlers,
      )
      cancelInner = handle.cancel
      return handle.done
    }
    try {
      return await run()
    } catch (err) {
      const app = await io.getApp(input.appId)
      const plan = classifyCapabilityHeal({
        connectionId: input.connectionId,
        name: input.name,
        error: err,
      })
      if (!app || !plan || plan.kind === 'honest') throw err
      if (
        plan.kind === 'grant' &&
        (!appRequestsConnection(app, input.connectionId, input.name) ||
          isHostLocalConnection(input.connectionId))
      ) {
        throw err
      }
      const ok = await applyHeal(
        plan,
        {
          connectionId: input.connectionId,
          name: input.name,
          app,
        },
        io,
      )
      if (!ok) {
        throw new CapabilityHealError(cancelledMessage(plan.kind), plan.kind)
      }
      if (cancelled) throw err
      return run()
    }
  })()
  return {
    cancel: () => {
      cancelled = true
      cancelInner?.()
    },
    done,
  }
}
