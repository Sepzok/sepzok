/**
 * Agent / CDP entry for host speech, login, first-run, the capability
 * sheet, and Studio tool-failure dumps. Same functions the UI already
 * calls. Do not put this on window.sepzok (light apps). Do not return
 * session or refresh tokens.
 */
import { isCloudEnabled, getUserMode, setCloudEnabled } from './cloud/index.ts'
import { currentReplicaBridge } from './replicaBridge.ts'
import {
  clearCloudLocalState,
  getCloudRefreshToken,
  getCloudSessionToken,
  sessionAccessStillLive,
  setCloudRefreshToken,
  setCloudSessionToken,
} from './cloud/prefs.ts'
import { tryRefreshSession } from './cloud/providers/api-client.ts'
import { readTokenExpiry } from './cloud/tokenExpiry.ts'
import { resolveServiceApiBase } from './cloud/serviceProfile.ts'
import {
  readHostSpeechAsrPath,
  readHostSpeechTtsPath,
  shouldOfferHostCapabilitySheet,
} from './capability/hostAiPath.ts'
import { readCapabilityJournal } from './meshBridge.ts'
import { editionTag } from './distribution/mode.ts'
import { youthModeEnabled } from './distribution/compliance.ts'
import {
  isYouthAdsVerifyOverrideActive,
  setYouthAdsVerifyOverride,
} from './distribution/youthAdsVerifyOverride.ts'
import { applyAfterCloudSession } from './firstRun/afterLogin.ts'
import { getFirstRunPhase } from './firstRun/state.ts'
import {
  generateVoiceChatReply,
  type VoiceChatReplyDeps,
} from './voiceChat/reply.ts'
import { setInviteGateState } from './inviteGate.ts'
import {
  closeHostCapabilitySheet,
  requestHostCapabilitySheet,
  type CapabilitySheetFocus,
} from './ondevice/capabilitySheet.ts'
import {
  hostTestRecognizeWav,
  hostTestSpeak,
} from './speech/hostSpeechTest.ts'
import { isDurableDevRefreshToken } from './devSession.ts'
import { applyBoundParkedOverlayReplay } from './studio/parkedOverlayReplay.ts'
import { readCreateProbe } from './studio/createProbe.ts'
import { isCreateReplayActive } from './studio/replayChatRegistry.ts'
import type { StudioToolFailureDump } from './studio/studioToolFailures.ts'
import { getApp, listApps, putApp } from './db.ts'
import { installOrUpdateFromPackage } from './appsDedupe.ts'
import { parsePackage } from './exportImport.ts'
import { assertExternalFileImportAllowed } from './fileImport/external.ts'
import { parseInstallableLightAppPackage } from './openApp/parse.ts'
import {
  applyCreatePlanUpdate,
  createPlanPatchFromToolArgs,
} from './studio/createPlan.ts'
import { saveCreatePlanAutoMakePref } from './studio/createPlanAutoMake.ts'
import {
  serializeAppSpecMarkdown,
  serializeCreatePlanMarkdown,
} from './studio/createPlanMarkdown.ts'
import { PLAN_SPEC_PATH, planRunPath } from './studio/planFiles.ts'
import { persistCreatePlanFile } from './studio/planSync.ts'
import {
  type CatalogScaleNavSample,
  type CatalogScalePerfJudgement,
} from './diagnostics/catalogScalePerf.ts'
import {
  readParkedHostRenderCounts,
  resetParkedHostRenderCounts,
} from './hostParkedRender.ts'
import { grantAppRequestedCapabilities } from './gateway/grantAppRequested.ts'
import {
  openInstalledLightApp,
} from './capability/lightAppInvoke.ts'
import { isArchived } from './libraryOrg.ts'
import { selectReplyProvider } from './llm/hostSlmPrefs.ts'
import {
  copyOfficialTemplate,
  officialCopyTemplateId,
  syncOfficialCopyFromTemplate,
} from './officialTemplates/copy.ts'
import { setHostCapabilityMeshTestHooks } from './meshBridge.ts'
import { setMinePeerOriginTestOverride } from './mineBridge.ts'
import {
  askNodeScopeChat,
  ensureNodeScopeChat,
} from './mobile/nodeScopeChat.ts'
import { publishSvChatScope } from './mobile/svChatScope.ts'
import { readHostNodeSurface } from './hostNodeSurfaces.ts'

import {
  hostProbeCatalogPerf,
  hostProbeMeasureListApps,
  hostProbePurgePerfCatalog,
  hostProbeSeedCatalog,
} from './hostProbeCatalog.ts'
export {
  hostProbeCatalogPerf,
  hostProbeMeasureListApps,
  hostProbePurgePerfCatalog,
  hostProbeSeedCatalog,
} from './hostProbeCatalog.ts'
import {
  hostProbeEnsureChatPageChrome,
  hostProbeEnterHome,
  hostProbeGoHome,
  hostProbeOpenChatsSurface,
  hostProbeOpenVoiceChat,
  isInviteGateUiOpen,
  settleHostProbeHome,
  type HostProbeEnterHome,
  type HostProbeGoHome,
} from './hostProbeHome.ts'
export {
  bindHostProbeOpenChatsSurface,
  bindHostProbeOpenVoiceChat,
  hostProbeEnsureChatPageChrome,
  hostProbeEnterHome,
  hostProbeGoHome,
  hostProbeOpenChatsSurface,
  hostProbeOpenVoiceChat,
  type HostProbeEnterHome,
  type HostProbeGoHome,
} from './hostProbeHome.ts'
import {
  hostProbeMeasureCatalogNav,
  hostProbeMeasureChatsOpen,
  hostProbeMeasureHomeReturnGrid,
  hostProbeMeasureHostNavJank,
  hostProbeMeasureSettingsEnter,
  hostProbeMeasureStudioEnter,
  type HostNavJankHop,
  type HostProbeHomeReturnGrid,
  type HostProbeSettingsEnter,
  type HostProbeStudioEnter,
} from './hostProbePerf.ts'
export {
  hostProbeMeasureCatalogNav,
  hostProbeMeasureChatsOpen,
  hostProbeMeasureHomeReturnGrid,
  hostProbeMeasureHostNavJank,
  hostProbeMeasureSettingsEnter,
  hostProbeMeasureStudioEnter,
  type HostNavJankHop,
  type HostProbeHomeReturnGrid,
  type HostProbeSettingsEnter,
  type HostProbeStudioEnter,
} from './hostProbePerf.ts'

export type HostProbeSnapshot = {
  cloudEnabled: boolean
  hasToken: boolean
  tokenExpired: boolean
  asrPath: ReturnType<typeof readHostSpeechAsrPath>
  ttsPath: ReturnType<typeof readHostSpeechTtsPath>
  offerSheet: boolean
  firstRunPhase: ReturnType<typeof getFirstRunPhase>
  inviteOpen: boolean
  distribution: ReturnType<typeof editionTag>
  userMode: ReturnType<typeof getUserMode>
  youthMode: boolean
  youthAdsVerify: boolean
}

export type HostProbeApi = {
  snapshot: () => HostProbeSnapshot
  openSheet: (focus?: CapabilitySheetFocus) => void
  closeSheet: () => void
  chat: (
    text: string,
    deps?: VoiceChatReplyDeps,
  ) => Promise<{ text: string; source: 'ondevice' | 'official' }>
  speak: typeof hostTestSpeak
  recognize: typeof hostTestRecognizeWav
  dismissInvite: () => 'dismissed' | 'invite' | 'none'
  enterHome: () => HostProbeEnterHome
  goHome: () => HostProbeGoHome
  adoptSession: (input: {
    sessionToken: string
    refreshToken?: string | null
  }) => Promise<HostProbeAdoptSession>
  exportSession: () => HostProbeExportSession
  refreshSession: () => Promise<'ok' | 'rejected' | 'unavailable'>
  /** DEV / CDP: drop local cloud JWT so guest / need-login UI can be shown. */
  clearCloudSession: () => { ok: true; hasToken: boolean }
  /** DEV / CDP: bypass the minors-mode ads UI gate (loopback Vite or debug emulator only). */
  setYouthAdsVerify: (on: boolean) => {
    ok: boolean
    status: 'ok' | 'denied'
    active: boolean
  }
  /** DEV / CDP: official cloud-cap process host retired — always fails closed. */
  seedCloudCapProcesses: () => Promise<
    | { ok: true; processes: { id: string; kind: string; status: string }[] }
    | { ok: false; error: string }
  >
  parkedOverlay: () => ReturnType<typeof applyBoundParkedOverlayReplay>
  createProbe: () => ReturnType<typeof readCreateProbe>
  studioToolFailures: () => StudioToolFailureDump[]
  studioPlanFiles: () => Record<string, string>
  studioAppMeta: () => StudioAppMetaDump | null
  installCreateReplay: (
    id: string,
    opts?: { provideConnectionId?: string },
  ) => { ok: true; id: string }
  createReplayActive: () => boolean
  copyOfficial: (templateId: string) => Promise<HostProbeCopyOfficial>
  openApp: (appId: string) => HostProbeOpenApp
  /** DEV / CDP: install sepzok-app or OAP runnable pack via the same import path as Discover. */
  importLightAppPackage: (
    raw: string,
  ) => Promise<{ ok: true; id: string; name: string; packageKey?: string; skipped: boolean } | { ok: false; error: string }>
  /** DEV / CDP: find installed app by packageKey. */
  findAppByPackageKey: (
    packageKey: string,
  ) => Promise<{ id: string; name: string; packageKey?: string } | null>
  /**
   * DEV / CDP: bidirectional package_key storage align with a peer Open App host,
   * then write merged bags back to durableStore.
   */
  /** DEV / CDP: push every package this mine peer may receive (share scope aware). */
  pushMinePackages: (
    peerOrigin: string,
  ) => Promise<
    { ok: true; pushed: number; errors: string[] } | { ok: false; error: string }
  >
  syncAppStorageWithPeer: (opts: {
    peerBaseUrl: string
    ownerToken: string
    localBaseUrl?: string
    /** Force mine-space export filter; auto when peer origin is mine. */
    mineSpaceOnly?: boolean
    /** When set with mineSpaceOnly, per-peer share scope applies. */
    peerDeviceId?: string
  }) => Promise<
    | {
        ok: true
        applied: number
        exported: number
        writtenBack: number
        conflicts: number
        byPackage: Record<string, Record<string, string>>
        mineSpaceOnly: boolean
      }
    | { ok: false; error: string }
  >
  /**
   * DEV / CDP: Android Open App LAN replica bridge
   * (available | start | stop | status | setPeerToken | notePeer | alignNow).
   */
  openAppReplicaRpc: (
    method: string,
    body?: Record<string, unknown> | null,
  ) =>
    | { ok: true; status: number; body: Record<string, unknown> }
    | { ok: false; status?: number; error: string; body?: Record<string, unknown> }
  /** DEV / CDP: replace appStorage bag (package_key sync seed / assert). */
  replaceAppStorage: (
    appId: string,
    bag: Record<string, string>,
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  getAppStorage: (
    appId: string,
  ) => Promise<{ ok: true; bag: Record<string, string> } | { ok: false; error: string }>
  /** DEV / CDP: open Studio edit for an installed app (full getApp hydrate). */
  openStudioEdit: (appId: string) => Promise<HostProbeOpenApp>
  /** DEV / CDP: re-list apps into React host state after putApp seeds. */
  refreshApps: () => Promise<{ ok: true } | { ok: false; error: string }>
  /** DEV / CDP: seed a light app with plans/1.md + plans/2.md for 历史版本. */
  seedPlanArchiveApp: () => Promise<{ id: string; name: string }>
  /** DEV / CDP: seed one older chat segment plus a late current stretch. */
  seedChatTimeline: () => Promise<{ id: string; name: string }>
  grantRequested: (appId: string) => Promise<HostProbeGrantRequested>
  selectSlm: (modelId: string) => ReturnType<typeof selectReplyProvider>
  /** DEV / CDP: seed N slim catalog apps with conversation previews (perf). */
  seedCatalog: (count?: number) => Promise<{ added: number; total: number }>
  /** Capability journal: state and slot only, no body. */
  capabilityJournal: () => readonly {
    at: number
    slot: string
    deviceName: string
    state: string
    ms: number
  }[]
  purgePerfCatalog: () => Promise<{ removed: number; total: number }>
  measureListApps: () => Promise<{ ms: number; n: number }>
  openChatsSurface: () => { ok: boolean; error?: string }
  /** Open root voice conversation page. */
  openVoiceChat: () => { ok: boolean; error?: string }
  ensureChatPageChrome: () => { ok: boolean; error?: string }
  measureChatsOpen: () => Promise<{
    ok: boolean
    chatsOpenMs: number | null
    error?: string
  }>
  /** Sample home pager classes while the launcher exit sheet slides. */
  measureHomeReturnGrid: () => Promise<HostProbeHomeReturnGrid>
  /** Sample settings body layout while the launcher enter sheet slides. */
  measureSettingsEnter: () => Promise<HostProbeSettingsEnter>
  /** Sample studio body layout while the studio enter sheet slides (chats→studio). */
  measureStudioEnter: () => Promise<HostProbeStudioEnter>
  catalogPerf: (opts?: {
    requireVirtual?: boolean
    measure?: boolean
    nav?: CatalogScaleNavSample | null
    chatsOpenMs?: number | null
    coldSwipeableMs?: number | null
    listsReadyAfterDockMs?: number | null
  }) => Promise<CatalogScalePerfJudgement>
  /** Drive home↔chats↔studio; times first paint with wall clock. */
  measureCatalogNav: () => Promise<{
    ok: boolean
    nav: CatalogScaleNavSample
    error?: string
  }>
  /** Dock hops + settings subpage + studio send (emu:host-nav-jank). */
  measureHostNavJank: () => Promise<{
    ok: boolean
    hops: HostNavJankHop[]
    catalogNav?: CatalogScaleNavSample
    error?: string
  }>
  parkedRenderCounts: () => Record<string, number>
  resetParkedRenderCounts: () => { ok: true }
  /** DEV / CDP: mine-device circle (E1–E5). */
  mineDevices: (action: string, body?: Record<string, unknown>) =>
    | { ok: true; [k: string]: unknown }
    | { ok: false; error: string }
  /**
   * DEV: mine E3 env capability merge / peer invoke ack (catalog + invoke hooks).
   * Still for e2e; not a production path.
   */
  mineEnv: (
    action: string,
    body?: Record<string, unknown>,
  ) => Promise<{ ok: true; [k: string]: unknown } | { ok: false; error: string }>
  /**
   * DEV: node dual-mode chat (operator → peer workspace host-rpc by bindKey).
   * e2e / CDP only — not a product entry.
   */
  nodeDualMode: (
    action: string,
    body?: Record<string, unknown>,
  ) => Promise<{ ok: true; [k: string]: unknown } | { ok: false; error: string }>
}


export type HostProbeAdoptSession =
  | (HostProbeEnterHome & { ok: true; hasToken: true })
  | { ok: false; error: 'no_token' }

export type HostProbeExportSession =
  | { sessionToken: string; refreshToken: string | null }
  | { error: 'no_session' }

export type HostProbeCopyOfficial = {
  id: string
  name: string
  templateId: string
  reused: boolean
}

export type HostProbeOpenApp =
  | { ok: true }
  | { ok: false; error: string }

export type HostProbeGrantRequested =
  | { ok: true }
  | { ok: false; error: string }

const WINDOW_KEY = '__sepzokHostProbe'

type ProbeWindow = Window & { [WINDOW_KEY]?: HostProbeApi }

export type StudioAppMetaDump = {
  id: string
  quickActionIds: string[]
  requestedConnectionIds: string[]
  iconId: string
  iconColor: string
  iconBackground: string
  /** Feature checklist labels on the live create plan (empty when wiped). */
  createPlanLabels: string[]
  createPlanUsable: boolean
}

let studioToolFailuresSink: (() => StudioToolFailureDump[]) | null = null
let studioPlanFilesSink: (() => Record<string, string>) | null = null
let studioAppMetaSink: (() => StudioAppMetaDump | null) | null = null
let openStudioEditSink:
  | ((appId: string) => Promise<HostProbeOpenApp>)
  | null = null
let refreshAppsSink: (() => Promise<void>) | null = null

const PLAN_ARCHIVE_SEED_PREFIX = 'e2e-plan-archive-'

const STUDIO_PROBE_TEXT_PATH = /\.(html?|js|mjs|cjs|css|md|json|txt)$/i

/** Workspace text the create e2e can lock (plans + app source, not binaries). */
export function pickStudioProbeTextFiles(
  files: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [path, body] of Object.entries(files)) {
    if (typeof body !== 'string') continue
    if (!STUDIO_PROBE_TEXT_PATH.test(path)) continue
    out[path] = body
  }
  return out
}

export function pickStudioAppMeta(app: {
  id?: string
  icon?: { id?: string; color?: string; background?: string } | null
  quickActions?: { id?: string }[] | null
  requestedCapabilities?: { connectionId?: string }[] | null
  createPlan?: {
    items?: { label?: string }[]
    groups?: { kind?: string; items?: { label?: string }[] }[]
  } | null
}): StudioAppMetaDump | null {
  const id = String(app?.id || '').trim()
  if (!id) return null
  const icon = app.icon
  const groups = app.createPlan?.groups
  const fromGroups = (groups ?? [])
    .filter((group) => group.kind !== 'meta')
    .flatMap((group) => group.items ?? [])
    .map((row) => String(row?.label || '').trim())
    .filter(Boolean)
  const fromItems = (app.createPlan?.items ?? [])
    .map((row) => String(row?.label || '').trim())
    .filter(Boolean)
  const createPlanLabels = fromGroups.length ? fromGroups : fromItems
  return {
    id,
    quickActionIds: (app.quickActions ?? [])
      .map((row) => String(row?.id || '').trim())
      .filter(Boolean),
    requestedConnectionIds: (app.requestedCapabilities ?? [])
      .map((row) => String(row?.connectionId || '').trim())
      .filter(Boolean),
    iconId: String(icon?.id || '').trim(),
    iconColor: String(icon?.color || '').trim(),
    iconBackground: String(icon?.background || '').trim(),
    createPlanLabels,
    createPlanUsable: createPlanLabels.filter((label) => label).length >= 2,
  }
}

export function bindHostProbeOpenStudioEdit(
  fn: ((appId: string) => Promise<HostProbeOpenApp>) | null,
): void {
  openStudioEditSink = fn
}

export function bindHostProbeRefreshApps(
  fn: (() => Promise<void>) | null,
): void {
  refreshAppsSink = fn
}

export async function hostProbeRefreshApps(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  if (!refreshAppsSink) return { ok: false, error: 'no_refresh_apps' }
  await refreshAppsSink()
  return { ok: true }
}

export function bindHostProbeStudioToolFailures(
  fn: (() => StudioToolFailureDump[]) | null,
): void {
  studioToolFailuresSink = fn
}

export function unbindHostProbeStudioToolFailures(
  fn: () => StudioToolFailureDump[],
): void {
  if (studioToolFailuresSink === fn) studioToolFailuresSink = null
}

export function bindHostProbeStudioPlanFiles(
  fn: (() => Record<string, string>) | null,
): void {
  studioPlanFilesSink = fn
}

export function unbindHostProbeStudioPlanFiles(
  fn: () => Record<string, string>,
): void {
  if (studioPlanFilesSink === fn) studioPlanFilesSink = null
}

export function bindHostProbeStudioAppMeta(
  fn: (() => StudioAppMetaDump | null) | null,
): void {
  studioAppMetaSink = fn
}

export function unbindHostProbeStudioAppMeta(
  fn: () => StudioAppMetaDump | null,
): void {
  if (studioAppMetaSink === fn) studioAppMetaSink = null
}

function hostProbeStudioToolFailures(): StudioToolFailureDump[] {
  return studioToolFailuresSink?.() ?? []
}

function hostProbeStudioPlanFiles(): Record<string, string> {
  return studioPlanFilesSink?.() ?? {}
}

function hostProbeStudioAppMeta(): StudioAppMetaDump | null {
  return studioAppMetaSink?.() ?? null
}

export { readTokenExpiry } from './cloud/tokenExpiry.ts'


export function snapshotHostProbe(): HostProbeSnapshot {
  const token = getCloudSessionToken()
  const expiry = readTokenExpiry(token)
  const asrPath = readHostSpeechAsrPath()
  const inviteOpen = isInviteGateUiOpen()
  return {
    cloudEnabled: isCloudEnabled(),
    hasToken: expiry.hasToken,
    tokenExpired: expiry.tokenExpired,
    asrPath,
    ttsPath: readHostSpeechTtsPath(),
    offerSheet: shouldOfferHostCapabilitySheet(asrPath),
    firstRunPhase: getFirstRunPhase(),
    inviteOpen,
    distribution: editionTag(),
    userMode: getUserMode(),
    youthMode: youthModeEnabled(),
    youthAdsVerify: isYouthAdsVerifyOverrideActive(),
  }
}

export function hostProbeSetYouthAdsVerify(on: boolean): {
  ok: boolean
  status: 'ok' | 'denied'
  active: boolean
} {
  const status = setYouthAdsVerifyOverride(on)
  return {
    ok: status === 'ok',
    status,
    active: isYouthAdsVerifyOverrideActive(),
  }
}

export async function hostProbeChat(
  text: string,
  deps?: VoiceChatReplyDeps,
): Promise<{ text: string; source: 'ondevice' | 'official' }> {
  const spoken = String(text || '').trim()
  return generateVoiceChatReply([{ role: 'user', content: spoken }], deps)
}

export function hostProbeOpenSheet(focus: CapabilitySheetFocus = 'asr'): void {
  requestHostCapabilitySheet(focus)
}

export function hostProbeCloseSheet(): void {
  closeHostCapabilitySheet()
}

export async function hostProbeSpeak(
  ...args: Parameters<typeof hostTestSpeak>
): ReturnType<typeof hostTestSpeak> {
  return hostTestSpeak(...args)
}

export async function hostProbeRecognize(
  ...args: Parameters<typeof hostTestRecognizeWav>
): ReturnType<typeof hostTestRecognizeWav> {
  return hostTestRecognizeWav(...args)
}

export function hostProbeDismissInvite(): 'dismissed' | 'invite' | 'none' {
  if (typeof document === 'undefined') return 'none'
  const btn = document.querySelector('.first-run-invite-dismiss') as {
    click?: () => void
  } | null
  if (btn && typeof btn.click === 'function') {
    btn.click()
    return 'dismissed'
  }
  return document.querySelector('.first-run-invite') ? 'invite' : 'none'
}


export async function hostProbeAdoptSession(input: {
  sessionToken: string
  refreshToken?: string | null
}): Promise<HostProbeAdoptSession> {
  const sessionToken = String(input?.sessionToken || '').trim()
  if (!sessionToken) return { ok: false, error: 'no_token' }
  setCloudSessionToken(sessionToken, 'host_probe_adopt')
  const refresh = String(input.refreshToken || '').trim()
  if (isDurableDevRefreshToken(refresh)) {
    setCloudRefreshToken(refresh, 'host_probe_adopt')
  }
  try {
    setCloudEnabled(true)
  } catch {
    /* missing API base must not block session write */
  }
  setInviteGateState('redeemed')
  if (isDurableDevRefreshToken(refresh) && !sessionAccessStillLive(sessionToken)) {
    try {
      await hostProbeRefreshSession()
    } catch {
      /* refresh is best-effort before /v1/me */
    }
  }
  const home = settleHostProbeHome('session')
  if (!home.reloading) {
    try {
      await applyAfterCloudSession()
    } catch {
      /* emulator / unit tests may lack a live API root */
    }
  }
  return {
    ok: true,
    hasToken: true,
    reloading: home.reloading,
    firstRunPhase: home.firstRunPhase,
    inviteSettled: home.inviteSettled,
  }
}

/** emu-cdp save-session only. Do not print this return value. */
export function hostProbeExportSession(): HostProbeExportSession {
  const sessionToken = getCloudSessionToken()
  if (!sessionToken) return { error: 'no_session' }
  return { sessionToken, refreshToken: getCloudRefreshToken() }
}

/** Drop JWT locally so home cloud can show the sign-in guide (web + installed). */
export function hostProbeClearCloudSession(): { ok: true; hasToken: boolean } {
  clearCloudLocalState()
  try {
    setCloudEnabled(false)
  } catch {
    /* offline / missing API base */
  }
  return { ok: true, hasToken: Boolean(getCloudSessionToken()) }
}

/** Official cloud-cap process host is retired; DEV seed must not recreate it. */
export async function hostProbeSeedCloudCapProcesses(): Promise<
  | { ok: true; processes: { id: string; kind: string; status: string }[] }
  | { ok: false; error: string }
> {
  return { ok: false, error: 'cloud_library_retired' }
}

export async function hostProbeRefreshSession(): Promise<
  'ok' | 'rejected' | 'unavailable'
> {
  if (sessionAccessStillLive(getCloudSessionToken())) return 'ok'
  const base = resolveServiceApiBase()
  if (!base) return 'unavailable'
  return tryRefreshSession(base)
}

export async function hostProbeCopyOfficial(
  templateId: string,
): Promise<HostProbeCopyOfficial> {
  const id = String(templateId || '').trim()
  if (!id) throw new Error('缺少模板 id')
  const apps = await listApps()
  const existing = apps.find(
    (app) => officialCopyTemplateId(app) === id && !isArchived(app),
  )
  if (existing) {
    try {
      const synced = await syncOfficialCopyFromTemplate(existing)
      return {
        id: synced.id,
        name: synced.name,
        templateId: id,
        reused: true,
      }
    } catch {
      return {
        id: existing.id,
        name: existing.name,
        templateId: id,
        reused: true,
      }
    }
  }
  const app = await copyOfficialTemplate(id)
  return { id: app.id, name: app.name, templateId: id, reused: false }
}

export function hostProbeOpenApp(appId: string): HostProbeOpenApp {
  try {
    openInstalledLightApp(appId)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeImportLightAppPackage(raw: string): Promise<
  | { ok: true; id: string; name: string; packageKey?: string; skipped: boolean }
  | { ok: false; error: string }
> {
  try {
    assertExternalFileImportAllowed()
    const pkg = parseInstallableLightAppPackage(String(raw || ''), parsePackage)
    const result = await installOrUpdateFromPackage(pkg)
    const skipped = result.skipped != null
    return {
      ok: true,
      id: result.app.id,
      name: result.app.name,
      packageKey: result.app.packageKey,
      skipped,
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeFindAppByPackageKey(
  packageKey: string,
): Promise<{ id: string; name: string; packageKey?: string } | null> {
  const key = String(packageKey || '').trim()
  if (!key) return null
  const hit = (await listApps()).find((app) => app.packageKey === key)
  if (!hit) return null
  return { id: hit.id, name: hit.name, packageKey: hit.packageKey }
}

export async function hostProbeReplaceAppStorage(
  appId: string,
  bag: Record<string, string>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const id = String(appId || '').trim()
    if (!id) return { ok: false, error: 'appId required' }
    const { applyAppStorageMutation } = await import('./db.ts')
    await applyAppStorageMutation(id, { method: 'clear' })
    for (const [key, value] of Object.entries(bag || {})) {
      await applyAppStorageMutation(id, {
        method: 'setItem',
        key: String(key),
        value: String(value),
      })
    }
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeGetAppStorage(
  appId: string,
): Promise<{ ok: true; bag: Record<string, string> } | { ok: false; error: string }> {
  try {
    const id = String(appId || '').trim()
    if (!id) return { ok: false, error: 'appId required' }
    const { getAppStorageSnapshot } = await import('./db.ts')
    return { ok: true, bag: await getAppStorageSnapshot(id) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export function hostProbeOpenAppReplicaRpc(
  method: string,
  body?: Record<string, unknown> | null,
):
  | { ok: true; status: number; body: Record<string, unknown> }
  | { ok: false; status?: number; error: string; body?: Record<string, unknown> } {
  try {
    const m = String(method || '').trim()
    if (!m) return { ok: false, error: 'method required' }
    if (typeof window === 'undefined') {
      return { ok: false, error: 'window unavailable' }
    }
    const token = window.__sepzokHostBridgeToken?.trim() || ''
    const bridge =
      (typeof window.SepzokAndroid?.openAppReplicaRpc === 'function'
        ? window.SepzokAndroid
        : null) ||
      (typeof window.SepzokMac?.openAppReplicaRpc === 'function'
        ? window.SepzokMac
        : null) ||
      (typeof window.SepzokIos?.openAppReplicaRpc === 'function'
        ? window.SepzokIos
        : null)
    if (!bridge || typeof bridge.openAppReplicaRpc !== 'function') {
      return { ok: false, error: 'openAppReplicaRpc unavailable' }
    }
    if (!token) return { ok: false, error: 'missing host bridge token' }
    const raw = bridge.openAppReplicaRpc(
      token,
      m,
      body == null ? null : JSON.stringify(body),
    )
    const parsed = JSON.parse(String(raw || '{}')) as {
      ok?: boolean
      status?: number
      body?: Record<string, unknown>
      error?: string
    }
    if (parsed.ok === false) {
      const errBody = parsed.body || {}
      return {
        ok: false,
        status: parsed.status,
        error: String(errBody.error || parsed.error || 'replica rpc failed'),
        body: errBody,
      }
    }
    return {
      ok: true,
      status: Number(parsed.status || 200),
      body: (parsed.body || {}) as Record<string, unknown>,
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeNodeDualMode(
  action: string,
  body: Record<string, unknown> = {},
): Promise<{ ok: true; [k: string]: unknown } | { ok: false; error: string }> {
  const act = String(action || '').trim()
  try {
    if (act === 'installRpcMock') {
      const sessionId = String(body.sessionId || 'node-sess-probe').trim()
      const cwd = String(body.cwd || '/node/probe-cwd').trim()
      const turns = new Map<
        string,
        { status: string; text: string; sessionId: string }
      >()
      setHostCapabilityMeshTestHooks({
        hostRpc: ({ method, body: rpcBody }) => {
          const bindKey = String(rpcBody.bindKey || '').trim()
          if (method === 'ensure') {
            if (!bindKey) {
              return {
                ok: false,
                status: 400,
                body: { error: 'bindKey_required', code: 'validation' },
              }
            }
            return {
              ok: true,
              status: 200,
              body: {
                ok: true,
                sessionId,
                cwd,
                bindKey,
                spaceId: String(rpcBody.spaceId || ''),
              },
            }
          }
          if (method === 'ask') {
            const turnId = `turn-${Date.now()}`
            turns.set(turnId, {
              status: 'done',
              text: `echo:${String(rpcBody.prompt || rpcBody.text || '')}`,
              sessionId,
            })
            return {
              ok: true,
              status: 200,
              body: { ok: true, turnId, sessionId, bindKey },
            }
          }
          if (method === 'history') {
            const scripted =
              body.history && typeof body.history === 'object'
                ? (body.history as {
                    recent?: unknown[]
                    older?: unknown[]
                  })
                : null
            const beforeRaw = rpcBody.before
            const before =
              beforeRaw == null || String(beforeRaw).trim() === ''
                ? null
                : Number(beforeRaw)
            const recent = Array.isArray(scripted?.recent) ? scripted.recent : []
            const older = Array.isArray(scripted?.older) ? scripted.older : []
            const page =
              before != null && Number.isFinite(before) ? older : recent
            const nextBefore =
              before == null && older.length && recent.length
                ? (recent[0] as { createdAt?: number }).createdAt ?? null
                : null
            return {
              ok: true,
              status: 200,
              body: {
                ok: true,
                sessionId,
                bindKey,
                messages: page,
                nextBefore,
              },
            }
          }
          if (method === 'state') {
            const turnId = String(rpcBody.turnId || '').trim()
            const turn = turns.get(turnId)
            return {
              ok: true,
              status: 200,
              body: {
                ok: true,
                turn: turn
                  ? {
                      status: turn.status,
                      text: turn.text,
                      sessionId: turn.sessionId,
                    }
                  : { status: 'unknown' },
              },
            }
          }
          return {
            ok: false,
            status: 404,
            body: { error: `unknown method ${method}` },
          }
        },
      })
      const peerOrigin = String(
        body.peerOrigin || 'http://10.0.0.2:8791',
      ).trim()
      setMinePeerOriginTestOverride([peerOrigin])
      return { ok: true, peerOrigin, sessionId, cwd }
    }
    if (act === 'clearRpcMock') {
      setHostCapabilityMeshTestHooks(null)
      setMinePeerOriginTestOverride(null)
      return { ok: true }
    }
    if (act === 'openScopedChat') {
      const peerOrigin = String(body.peerOrigin || '').trim()
      const spaceId = String(body.spaceId || '').trim()
      const bindKey = String(body.bindKey || body.scopeKey || '').trim()
      const spacePath = String(body.spacePath || '/node/workdir').trim()
      if (!peerOrigin || !spaceId || !bindKey) {
        return { ok: false, error: 'peerOrigin, spaceId, bindKey required' }
      }
      publishSvChatScope({
        scopeKey: bindKey,
        spacePath,
        peerOrigin,
        spaceId,
        title: String(body.title || bindKey),
        ...(body.workspaceSlot
          ? { workspaceSlot: String(body.workspaceSlot) }
          : {}),
      })
      const opened = hostProbeOpenVoiceChat()
      if (!opened.ok) {
        return { ok: false, error: opened.error || 'open_voice_failed' }
      }
      return { ok: true, bindKey, peerOrigin, spaceId }
    }
    if (act === 'ensure') {
      const r = await ensureNodeScopeChat({
        peerOrigin: String(body.peerOrigin || ''),
        spaceId: String(body.spaceId || ''),
        bindKey: String(body.bindKey || body.scopeKey || ''),
        spacePath:
          body.spacePath != null ? String(body.spacePath) : undefined,
        slot: body.slot != null ? String(body.slot) : undefined,
      })
      if (r.ok === false) return { ok: false, error: r.error }
      return { ok: true, ...r }
    }
    if (act === 'ask') {
      const r = await askNodeScopeChat(
        {
          peerOrigin: String(body.peerOrigin || ''),
          spaceId: String(body.spaceId || ''),
          bindKey: String(body.bindKey || body.scopeKey || ''),
          slot: body.slot != null ? String(body.slot) : undefined,
        },
        String(body.prompt || body.text || ''),
      )
      if (r.ok === false) return { ok: false, error: r.error }
      return { ok: true, ...r }
    }
    return { ok: false, error: `unknown nodeDualMode action: ${act}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeSyncAppStorageWithPeer(opts: {
  peerBaseUrl: string
  ownerToken: string
  localBaseUrl?: string
  mineSpaceOnly?: boolean
  peerDeviceId?: string
}): Promise<
  | {
      ok: true
      applied: number
      exported: number
      writtenBack: number
      conflicts: number
      byPackage: Record<string, Record<string, string>>
      mineSpaceOnly: boolean
    }
  | { ok: false; error: string }
> {
  try {
    const peerBaseUrl = String(opts.peerBaseUrl || '').trim()
    const ownerToken = String(opts.ownerToken || '').trim()
    if (!peerBaseUrl || !ownerToken) {
      return { ok: false, error: 'peerBaseUrl and ownerToken required' }
    }
    const nearby = currentReplicaBridge()
    if (!nearby) return { ok: false, error: 'node.nearby unavailable' }
    const {
      isMinePeerOrigin,
      applyMineSyncedBag,
      mineAppPackageKey,
    } = await import('./mineBridge.ts')
    const {
      getAppStorageSnapshot,
      applyAppStorageMutation,
      listApps: listInstalled,
    } = await import('./db.ts')
    const mineSpaceOnly =
      opts.mineSpaceOnly === true || isMinePeerOrigin(peerBaseUrl)
    const peerDeviceId = String(opts.peerDeviceId || '').trim() || undefined
    const apps = await listInstalled()
    const slices = []
    for (const app of apps) {
      const pk = mineAppPackageKey(app)
      if (!pk) continue
      slices.push({
        packageKey: pk,
        appStorage: await getAppStorageSnapshot(app.id),
      })
    }
    const localBaseUrl =
      String(opts.localBaseUrl || '').trim() ||
      (typeof location !== 'undefined' ? location.origin : 'http://127.0.0.1')
    const result = await nearby.syncAppStorageWithPeer({
      apps: slices,
      peerBaseUrl,
      ownerToken,
      localBaseUrl,
      mineSpaceOnly,
      ...(peerDeviceId ? { peerDeviceId } : {}),
      writeBack: {
        apps: apps.map((a) => ({
          id: a.id,
          packageKey: mineAppPackageKey(a),
        })),
        replaceBag: async (appId, bag) => {
          const app = apps.find((a) => a.id === appId)
          const pk = mineAppPackageKey(app || { id: appId })
          await applyAppStorageMutation(appId, { method: 'clear' })
          for (const [key, value] of Object.entries(bag)) {
            await applyAppStorageMutation(appId, { method: 'setItem', key, value })
          }
          if (mineSpaceOnly && pk) applyMineSyncedBag(pk, bag)
        },
      },
    })
    return {
      ok: true,
      applied: result.applied,
      exported: result.exported,
      writtenBack: result.writtenBack,
      conflicts: result.conflicts.length,
      byPackage: result.byPackage,
      mineSpaceOnly,
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbePushMinePackages(
  peerOrigin: string,
): Promise<
  { ok: true; pushed: number; errors: string[] } | { ok: false; error: string }
> {
  try {
    const origin = String(peerOrigin || '').trim()
    if (!origin) return { ok: false, error: 'peerOrigin required' }
    const { pushMineSharedPackages } = await import('./mineBridge.ts')
    const r = await pushMineSharedPackages({ peerOrigin: origin })
    return { ok: true, pushed: r.pushed, errors: r.errors.slice(0, 5) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeOpenStudioEdit(
  appId: string,
): Promise<HostProbeOpenApp> {
  const id = String(appId || '').trim()
  if (!id) return { ok: false, error: 'app_not_found' }
  if (!openStudioEditSink) return { ok: false, error: 'no_open_studio' }
  return openStudioEditSink(id)
}

/**
 * Seed a non-empty light app with two task-plan editions so the create-plan
 * 「历史版本」menu can open edition 1 while edition 2 is current.
 */
export async function hostProbeSeedPlanArchiveApp(): Promise<{
  id: string
  name: string
}> {
  saveCreatePlanAutoMakePref('manual')
  const past = applyCreatePlanUpdate(
    null,
    createPlanPatchFromToolArgs({
      name: '记花销',
      plan: ['加一笔', '看合计'],
      icon: { id: 'wallet', color: '#1d3a2d', background: '#e8f0ec' },
    }),
  )
  past.edition = 1
  past.editionSealedAt = 9
  past.confirmedAt = 8
  for (const item of past.items) {
    item.status = 'done'
  }
  const current = applyCreatePlanUpdate(
    past,
    createPlanPatchFromToolArgs({
      plan: ['按月翻页', '看合计'],
    }),
  )
  current.edition = 2
  current.confirmedAt = 10
  for (const item of current.items) {
    item.status = 'done'
  }
  const spec = {
    name: '记花销',
    purpose: '随手记下花销',
    features: ['加一笔', '看合计'],
  }
  const files: Record<string, string> = {
    'index.html':
      '<!doctype html><html><head><meta charset="utf-8"/><title>记花销</title></head><body><main>记花销</main></body></html>',
    'styles.css': 'body{font-family:sans-serif;margin:1rem}',
    'main.js': 'document.querySelector("main")?.setAttribute("data-ready","1")',
    ...persistCreatePlanFile({}, current, past),
    [PLAN_SPEC_PATH]: serializeAppSpecMarkdown(spec),
  }
  // Keep both edition files explicit (persist may only write current + prior).
  files[planRunPath(1)] = serializeCreatePlanMarkdown(past)
  files[planRunPath(2)] = serializeCreatePlanMarkdown(current)
  const id = `${PLAN_ARCHIVE_SEED_PREFIX}${Date.now().toString(36)}`
  const now = Date.now()
  await putApp({
    id,
    name: '记花销',
    description: 'e2e plan archive',
    files,
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    createPlan: current,
    appSpec: spec,
    icon: {
      kind: 'catalog',
      id: 'wallet',
      color: '#1d3a2d',
      background: '#e8f0ec',
    },
    conversation: { preview: '历史版本试例', at: now },
  })
  return { id, name: '记花销' }
}

/** Seed a late current chat plus one older segment file for the timeline. */
export async function hostProbeSeedChatTimeline(): Promise<{
  id: string
  name: string
}> {
  const { durableTreeIfReady } = await import('./durableStore/runtime.ts')
  const { writeText } = await import('./durableStore/vfs.ts')
  const { chatSegmentRel } = await import('./chatTimeline/cut.ts')
  const { encodeChatLines } = await import('./durableStore/persistChat.ts')
  const { SESSION_IDLE_GAP_MS } = await import('./chatTimeline/gap.ts')
  const now = Date.now()
  const olderAt = now - SESSION_IDLE_GAP_MS * 3
  const liveAt = now - SESSION_IDLE_GAP_MS - 60_000
  const id = `chat-timeline-${now.toString(36)}`
  const name = '测试记账'
  const older = [
    {
      id: 'old-user',
      role: 'user' as const,
      kind: 'chat' as const,
      content: '测试更早一句',
      createdAt: olderAt,
    },
    {
      id: 'old-assistant',
      role: 'assistant' as const,
      kind: 'chat' as const,
      content: '测试更早回答',
      createdAt: olderAt + 1000,
    },
  ]
  const messages = Array.from({ length: 18 }, (_, index) => ({
    id: `live-${index}`,
    role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    kind: 'chat' as const,
    content: index % 2 === 0 ? `测试当前第${index}句` : `测试回答第${index}句`,
    createdAt: liveAt + index * 1000,
  }))
  await putApp({
    id,
    name,
    description: '测试对话时间线',
    files: {
      'index.html':
        '<!doctype html><html><head><meta charset="utf-8"/><title>测试记账</title></head><body><main>测试记账</main></body></html>',
      'styles.css': 'body{font-family:sans-serif;margin:1rem}',
      'main.js': 'document.querySelector("main")?.setAttribute("data-ready","1")',
    },
    entry: 'index.html',
    messages,
    createdAt: olderAt,
    updatedAt: now,
    role: 'app',
    chatSegments: [
      {
        startedAt: olderAt,
        endedAt: olderAt + 1000,
        count: older.length,
        firstLine: '测试更早一句',
      },
    ],
  })
  const tree = await durableTreeIfReady(true)
  if (!tree) throw new Error('chat timeline store is not ready')
  await writeText(
    tree.vfs,
    chatSegmentRel(id, olderAt),
    `${encodeChatLines(older).join('\n')}\n`,
  )
  return { id, name }
}

export async function hostProbeGrantRequested(
  appId: string,
): Promise<HostProbeGrantRequested> {
  const id = String(appId || '').trim()
  if (!id) return { ok: false, error: 'app_not_found' }
  const app = await getApp(id)
  if (!app) return { ok: false, error: 'app_not_found' }
  try {
    await grantAppRequestedCapabilities(app)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function hostProbeSelectSlm(modelId: string) {
  return selectReplyProvider(modelId)
}

export function createHostProbeApi(): HostProbeApi {
  return {
    snapshot: snapshotHostProbe,
    openSheet: hostProbeOpenSheet,
    closeSheet: hostProbeCloseSheet,
    chat: hostProbeChat,
    speak: hostProbeSpeak,
    recognize: hostProbeRecognize,
    dismissInvite: hostProbeDismissInvite,
    enterHome: hostProbeEnterHome,
    goHome: hostProbeGoHome,
    adoptSession: hostProbeAdoptSession,
    exportSession: hostProbeExportSession,
    refreshSession: hostProbeRefreshSession,
    clearCloudSession: hostProbeClearCloudSession,
    setYouthAdsVerify: hostProbeSetYouthAdsVerify,
    seedCloudCapProcesses: hostProbeSeedCloudCapProcesses,
    parkedOverlay: applyBoundParkedOverlayReplay,
    createProbe: readCreateProbe,
    studioToolFailures: hostProbeStudioToolFailures,
    studioPlanFiles: hostProbeStudioPlanFiles,
    studioAppMeta: hostProbeStudioAppMeta,
    installCreateReplay: (id: string, opts?: { provideConnectionId?: string }) => {
      void import('./studio/createReplay.ts').then((m) => {
        m.installCreateReplayLab(String(id || '').trim(), opts)
      })
      return { ok: true as const, id: String(id || '').trim() }
    },
    createReplayActive: () => isCreateReplayActive(),
    copyOfficial: hostProbeCopyOfficial,
    openApp: hostProbeOpenApp,
    importLightAppPackage: hostProbeImportLightAppPackage,
    findAppByPackageKey: hostProbeFindAppByPackageKey,
    syncAppStorageWithPeer: hostProbeSyncAppStorageWithPeer,
    pushMinePackages: hostProbePushMinePackages,
    openAppReplicaRpc: hostProbeOpenAppReplicaRpc,
    replaceAppStorage: hostProbeReplaceAppStorage,
    getAppStorage: hostProbeGetAppStorage,
    openStudioEdit: hostProbeOpenStudioEdit,
    refreshApps: hostProbeRefreshApps,
    seedPlanArchiveApp: hostProbeSeedPlanArchiveApp,
    seedChatTimeline: hostProbeSeedChatTimeline,
    grantRequested: hostProbeGrantRequested,
    selectSlm: hostProbeSelectSlm,
    seedCatalog: hostProbeSeedCatalog,
    capabilityJournal: () => readCapabilityJournal(),
    purgePerfCatalog: hostProbePurgePerfCatalog,
    measureListApps: hostProbeMeasureListApps,
    openChatsSurface: hostProbeOpenChatsSurface,
    openVoiceChat: hostProbeOpenVoiceChat,
    ensureChatPageChrome: hostProbeEnsureChatPageChrome,
    measureChatsOpen: hostProbeMeasureChatsOpen,
    measureHomeReturnGrid: hostProbeMeasureHomeReturnGrid,
    measureSettingsEnter: hostProbeMeasureSettingsEnter,
    measureStudioEnter: hostProbeMeasureStudioEnter,
    catalogPerf: hostProbeCatalogPerf,
    measureCatalogNav: hostProbeMeasureCatalogNav,
    measureHostNavJank: hostProbeMeasureHostNavJank,
    parkedRenderCounts: () => readParkedHostRenderCounts(),
    resetParkedRenderCounts: () => {
      resetParkedHostRenderCounts()
      return { ok: true as const }
    },
    mineDevices: (action, body) => {
      const fn = readHostNodeSurface('hostProbeMineDevices')
      if (!fn) return { ok: false as const, error: 'mine devices unavailable' }
      return fn(action, body)
    },
    mineEnv: async (action, body) => {
      const fn = readHostNodeSurface('hostProbeMineEnv')
      if (!fn) return { ok: false as const, error: 'mine env unavailable' }
      return fn(action, body)
    },
    nodeDualMode: hostProbeNodeDualMode,
  }
}

export function installHostProbe(target: ProbeWindow | undefined = window): () => void {
  if (!target) return () => {}
  const api = createHostProbeApi()
  target[WINDOW_KEY] = api
  return () => {
    if (target[WINDOW_KEY] === api) delete target[WINDOW_KEY]
  }
}
