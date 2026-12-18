/**
 * Runtime online-service profile + experience-improve / legal consent.
 * See plan: 线上服务枢纽（官方优先）.
 */
import { clearExperienceMode } from '../legal/experienceMode.ts'
import { notifyLegalConsentChanged } from '../legal/consentEvents.ts'
import { LEGAL_DOCS_VERSION, legalDocsVersion } from '../legal/docs.ts'
import {
  clearOfficialFeedbackEnabled,
  setOfficialFeedbackEnabled,
} from '../diagnostics/officialFeedback.ts'
import {
  getCloudSessionToken,
  loadCloudUiPrefs,
  saveCloudUiPrefs,
  setStoredDiagnosticConsentToken,
  setStoredSessionDetailsConsentToken,
} from './prefs.ts'
import { persistAndLoadBackendSession } from './backendSessions.ts'
import { byokCapabilityOn } from '../distribution/mode.ts'
import { hostStorageGet, hostStorageSet } from '../hostStorage.ts'

export type ServiceProfile = 'official' | 'selfhost' | 'offline'

export type HostedMineStatus = 'running' | 'sleeping' | 'suspended'

export const HOSTED_MINE_SERVER_ID = 'hosted'

export type SelfhostServer = {
  id: string
  label: string
  apiBase: string
  hostedStatus?: HostedMineStatus
}

const SERVICE_KEY = 'sepzok.cloud.service.v1'
const SELFHOST_ID_RE = /^[a-z0-9][a-z0-9-]{0,31}$/

export type ServiceState = {
  profile: ServiceProfile
  selfhostApiBase: string
  selfhostServers: SelfhostServer[]
  activeSelfhostId: string | null
  legalAcceptedVersion: string | null
  experienceImprove: boolean
  autoUpload: boolean
  /** Share completed or archived session text. Off until the user opts in, and only while Share Diagnostics is on. */
  sessionDetails: boolean
  /**
   * Scope granted with the current copy (full transcript).
   * Missing on pre-full-upload opt-ins — treat as off.
   */
  sessionDetailsScope?: 'full-v1' | null
}

function bakedApiBase(): string | null {
  try {
    const base = (
      import.meta as ImportMeta & { env?: Record<string, unknown> }
    ).env?.VITE_CLOUD_API_BASE
    if (typeof base !== 'string' || !base.trim()) return null
    return base.trim().replace(/\/$/, '')
  } catch {
    return null
  }
}

function isCloudBuildRuntime(): boolean {
  // commercial-core hardcodes true; stub hardcodes false via module swap.
  // Avoid circular import: detect API bake as commercial signal when needed.
  try {
    const stub = (
      import.meta as ImportMeta & { env?: Record<string, unknown> }
    ).env
    // Prefer explicit: if no VITE_CLOUD_API_BASE and no commercial marker, still allow stored profile.
    void stub
  } catch {
    /* ignore */
  }
  return Boolean(bakedApiBase())
}

function defaultProfile(): ServiceProfile {
  if (bakedApiBase()) return 'official'
  // Offline only makes sense with BYOK; editions without it stay on official.
  return byokCapabilityOn() ? 'offline' : 'official'
}

/** Commercial Vite define; OSS / node tests without define keep selfhost. */
function commercialShippingBuild(): boolean {
  try {
    if (typeof __POCKET_CLOUD_BUILD__ === 'boolean') return __POCKET_CLOUD_BUILD__
  } catch {
    /* ignore */
  }
  return false
}

function normalizeProfile(value: unknown): ServiceProfile {
  if (value === 'official') return value
  if (value === 'selfhost') {
    // Commercial packages:「我的服务」retired; peer claim is the product path.
    return commercialShippingBuild() ? 'official' : 'selfhost'
  }
  if (value === 'offline') {
    return byokCapabilityOn() ? 'offline' : 'official'
  }
  return defaultProfile()
}

export const SESSION_DETAILS_SCOPE_FULL_V1 = 'full-v1' as const

function normalizeSessionDetailsScope(
  value: unknown,
): 'full-v1' | null {
  return value === SESSION_DETAILS_SCOPE_FULL_V1
    ? SESSION_DETAILS_SCOPE_FULL_V1
    : null
}

function normalizeApiBase(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/\/$/, '')
}

function normalizeServer(raw: unknown): SelfhostServer | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const row = raw as Record<string, unknown>
  const id = String(row.id || '').trim()
  const apiBase = normalizeApiBase(row.apiBase)
  if (!SELFHOST_ID_RE.test(id) || !apiBase) return null
  const hostedStatus =
    id === HOSTED_MINE_SERVER_ID &&
    (row.hostedStatus === 'running' ||
      row.hostedStatus === 'sleeping' ||
      row.hostedStatus === 'suspended')
      ? row.hostedStatus
      : undefined
  return {
    id,
    label: typeof row.label === 'string' ? row.label.trim().slice(0, 40) : '',
    apiBase,
    hostedStatus,
  }
}

function migrateServers(parsed: Partial<ServiceState>): {
  selfhostServers: SelfhostServer[]
  activeSelfhostId: string | null
  selfhostApiBase: string
} {
  const listed = Array.isArray(parsed.selfhostServers)
    ? parsed.selfhostServers.map(normalizeServer).filter((row): row is SelfhostServer => Boolean(row))
    : []
  const legacy = normalizeApiBase(parsed.selfhostApiBase)
  const selfhostServers =
    listed.length > 0
      ? listed
      : legacy
        ? [{ id: 'default', label: '', apiBase: legacy }]
        : []
  let activeSelfhostId =
    typeof parsed.activeSelfhostId === 'string' && parsed.activeSelfhostId.trim()
      ? parsed.activeSelfhostId.trim()
      : null
  if (activeSelfhostId && !selfhostServers.some((row) => row.id === activeSelfhostId)) {
    activeSelfhostId = null
  }
  if (!activeSelfhostId) activeSelfhostId = selfhostServers[0]?.id || null
  const selfhostApiBase =
    selfhostServers.find((row) => row.id === activeSelfhostId)?.apiBase || legacy || ''
  return { selfhostServers, activeSelfhostId, selfhostApiBase }
}

function emptyExtra(): Pick<
  ServiceState,
  'selfhostServers' | 'activeSelfhostId' | 'selfhostApiBase'
> {
  return { selfhostServers: [], activeSelfhostId: null, selfhostApiBase: '' }
}

export function officialBackendId(): 'cloud-official' {
  return 'cloud-official'
}

export function selfhostBackendId(serverId: string): string {
  return `cloud-selfhost:${serverId}`
}

export function parseSelfhostBackendId(backendId: string): string | null {
  const m = /^cloud-selfhost:([a-z0-9][a-z0-9-]{0,31})$/.exec(backendId.trim())
  return m?.[1] || null
}

export function isCloudBackendId(value: string): boolean {
  return value === 'cloud-official' || parseSelfhostBackendId(value) !== null
}

export function activeCloudBackendIdFromState(state: ServiceState): string | null {
  if (state.profile === 'official') return officialBackendId()
  if (state.profile === 'selfhost' && state.activeSelfhostId) {
    return selfhostBackendId(state.activeSelfhostId)
  }
  return null
}

function makeServerId(label: string, existing: Set<string>): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  let id = slug || 'server'
  let n = 2
  while (existing.has(id) || !SELFHOST_ID_RE.test(id)) {
    id = `${(slug || 'server').slice(0, 20)}-${n}`
    n += 1
  }
  return id
}

/** Load raw service state (no migration side effects beyond defaults). */
export function loadServiceState(): ServiceState {
  try {
    const raw = hostStorageGet(SERVICE_KEY)
    if (!raw) {
      return migrateFromLegacyPrefs()
    }
    const parsed = JSON.parse(raw) as Partial<ServiceState>
    const servers = migrateServers(parsed)
    const profile = normalizeProfile(parsed.profile)
    const state: ServiceState = {
      profile,
      ...servers,
      legalAcceptedVersion:
        typeof parsed.legalAcceptedVersion === 'string' &&
        parsed.legalAcceptedVersion.trim()
          ? parsed.legalAcceptedVersion.trim()
          : null,
      experienceImprove: parsed.experienceImprove === true,
      autoUpload: parsed.autoUpload === true,
      sessionDetails: parsed.sessionDetails === true,
      sessionDetailsScope: normalizeSessionDetailsScope(
        parsed.sessionDetailsScope,
      ),
    }
    // Share Session Content cannot stay on without Share Diagnostics.
    // Old builds defaulted session details on; that must not revive content
    // sharing the next time diagnostics are enabled.
    let rewrite = false
    if (!state.experienceImprove && state.sessionDetails) {
      state.sessionDetails = false
      state.sessionDetailsScope = null
      rewrite = true
    }
    // Edition without BYOK cannot stay on offline — rewrite storage once.
    if (parsed.profile === 'offline' && profile === 'official') {
      rewrite = true
    }
    if (rewrite) saveServiceState(state)
    return state
  } catch {
    return {
      profile: defaultProfile(),
      ...emptyExtra(),
      legalAcceptedVersion: null,
      experienceImprove: false,
      autoUpload: false,
      sessionDetails: false,
      sessionDetailsScope: null,
    }
  }
}

function migrateFromLegacyPrefs(): ServiceState {
  // Legacy cloud UI prefs may still have privacyAccepted from the old single
  // checkbox — never map that to the current four-doc LEGAL_DOCS_VERSION.
  let experienceImprove = false
  try {
    experienceImprove =
      hostStorageGet('sepzok.diagnostics.officialFeedbackEnabled') ===
      '1'
  } catch {
    experienceImprove = false
  }
  const state: ServiceState = {
    profile: defaultProfile(),
    ...emptyExtra(),
    legalAcceptedVersion: null,
    experienceImprove,
    autoUpload: false,
    sessionDetails: false,
    sessionDetailsScope: null,
  }
  saveServiceState(state)
  return state
}

export const SERVICE_PROFILE_CHANGED_EVENT = 'pocket-service-profile'

function peekServiceIdentity(): {
  profile: string
  selfhostApiBase: string
  activeSelfhostId: string
  serverKey: string
} | null {
  try {
    const raw = hostStorageGet(SERVICE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ServiceState>
    const servers = migrateServers(parsed)
    return {
      profile: String(parsed.profile || ''),
      selfhostApiBase: servers.selfhostApiBase,
      activeSelfhostId: servers.activeSelfhostId || '',
      serverKey: servers.selfhostServers
        .map((row) => `${row.id}:${row.apiBase}`)
        .join('|'),
    }
  } catch {
    return null
  }
}

function notifyServiceProfileChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(SERVICE_PROFILE_CHANGED_EVENT))
}

/** Rebuild light-app cloud stamps when official / selfhost / offline changes. */
export function subscribeServiceProfile(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  window.addEventListener(SERVICE_PROFILE_CHANGED_EVENT, listener)
  return () => window.removeEventListener(SERVICE_PROFILE_CHANGED_EVENT, listener)
}

export function saveServiceState(state: ServiceState): void {
  const prev = peekServiceIdentity()
  const servers = migrateServers(state)
  const next: ServiceState = {
    profile: normalizeProfile(state.profile),
    ...servers,
    legalAcceptedVersion: state.legalAcceptedVersion,
    experienceImprove: state.experienceImprove === true,
    autoUpload:
      state.experienceImprove === true && state.autoUpload === true,
    sessionDetails:
      state.experienceImprove === true && state.sessionDetails === true,
    sessionDetailsScope:
      state.experienceImprove === true
        ? normalizeSessionDetailsScope(state.sessionDetailsScope)
        : null,
  }
  hostStorageSet(SERVICE_KEY, JSON.stringify(next))
  if (
    !prev ||
    prev.profile !== next.profile ||
    prev.selfhostApiBase !== next.selfhostApiBase ||
    prev.activeSelfhostId !== (next.activeSelfhostId || '') ||
    prev.serverKey !==
      next.selfhostServers.map((row) => `${row.id}:${row.apiBase}`).join('|')
  ) {
    notifyServiceProfileChanged()
  }
}

export function getServiceProfile(): ServiceProfile {
  return loadServiceState().profile
}

export function getSelfhostApiBase(): string {
  return loadServiceState().selfhostApiBase
}

export function listSelfhostServers(): SelfhostServer[] {
  return loadServiceState().selfhostServers
}

export function getActiveSelfhostId(): string | null {
  return loadServiceState().activeSelfhostId
}

export function getActiveCloudBackendId(): string | null {
  return activeCloudBackendIdFromState(loadServiceState())
}

export function upsertHostedMineServer(input: {
  apiBase: string
  status: HostedMineStatus
}): ServiceState {
  const prev = loadServiceState()
  const apiBase = normalizeApiBase(input.apiBase)
  if (!apiBase) throw new Error('selfhost url required')
  const row: SelfhostServer = {
    id: HOSTED_MINE_SERVER_ID,
    label: '随造云托管',
    apiBase,
    hostedStatus: input.status,
  }
  const selfhostServers = [
    ...prev.selfhostServers.filter((item) => item.id !== HOSTED_MINE_SERVER_ID),
    row,
  ]
  saveServiceState({
    ...prev,
    selfhostServers,
  })
  return loadServiceState()
}

export function addSelfhostServer(input: {
  apiBase: string
  label?: string
}): SelfhostServer {
  const prev = loadServiceState()
  const apiBase = normalizeApiBase(input.apiBase)
  if (!apiBase) {
    throw new Error('selfhost url required')
  }
  const existing = new Set(prev.selfhostServers.map((row) => row.id))
  const id = makeServerId(input.label || '', existing)
  const row: SelfhostServer = {
    id,
    label: (input.label || '').trim().slice(0, 40),
    apiBase,
  }
  const selfhostServers = [...prev.selfhostServers, row]
  saveServiceState({
    ...prev,
    selfhostServers,
    activeSelfhostId: prev.activeSelfhostId || id,
    selfhostApiBase:
      prev.activeSelfhostId
        ? prev.selfhostApiBase
        : apiBase,
  })
  return row
}

export function removeSelfhostServer(id: string): void {
  const prev = loadServiceState()
  const selfhostServers = prev.selfhostServers.filter((row) => row.id !== id)
  const activeSelfhostId =
    prev.activeSelfhostId === id
      ? selfhostServers[0]?.id || null
      : prev.activeSelfhostId
  saveServiceState({
    ...prev,
    selfhostServers,
    activeSelfhostId,
    selfhostApiBase:
      selfhostServers.find((row) => row.id === activeSelfhostId)?.apiBase || '',
  })
}

export function setActiveSelfhostId(id: string): void {
  const prev = loadServiceState()
  const row = prev.selfhostServers.find((item) => item.id === id)
  if (!row) throw new Error('selfhost server not found')
  const prevBackend = activeCloudBackendIdFromState(prev)
  saveServiceState({
    ...prev,
    activeSelfhostId: row.id,
    selfhostApiBase: row.apiBase,
  })
  persistAndLoadBackendSession(
    prevBackend,
    activeCloudBackendIdFromState(loadServiceState()),
  )
}

export function resolveBackendApiBase(backendId: string): string | null {
  if (backendId === 'cloud-official') return bakedApiBase()
  const serverId = parseSelfhostBackendId(backendId)
  if (!serverId) return null
  const row = loadServiceState().selfhostServers.find((item) => item.id === serverId)
  if (row?.id === HOSTED_MINE_SERVER_ID && row.hostedStatus === 'suspended') return null
  return row?.apiBase || null
}

/**
 * Resolved API base for the active profile.
 * official → baked only; selfhost → user URL only; offline → null.
 * Never falls back across profiles.
 */
export function resolveServiceApiBase(): string | null {
  const state = loadServiceState()
  if (state.profile === 'offline') return null
  if (state.profile === 'selfhost') {
    const active = state.selfhostServers.find((row) => row.id === state.activeSelfhostId)
    if (active?.id === HOSTED_MINE_SERVER_ID && active.hostedStatus === 'suspended') {
      return null
    }
    const base = normalizeApiBase(state.selfhostApiBase)
    return base || null
  }
  return bakedApiBase()
}

export function hasLegalAccepted(): boolean {
  return loadServiceState().legalAcceptedVersion === legalDocsVersion()
}

/** Last accepted agreement version, kept after a later decline. */
export function getLegalAcceptedVersion(): string | null {
  return loadServiceState().legalAcceptedVersion
}

export function setLegalAccepted(accepted: boolean): void {
  // Agreeing anywhere ends experience mode, so a later docs-version bump asks
  // again instead of staying quietly skipped.
  if (accepted) clearExperienceMode()
  const prev = loadServiceState()
  saveServiceState({
    ...prev,
    legalAcceptedVersion: accepted ? legalDocsVersion() : null,
  })
  // Keep legacy flag in sync for older code paths during migration.
  const prefs = loadCloudUiPrefs()
  saveCloudUiPrefs({
    ...prefs,
    privacyAccepted: accepted === true,
  })
  notifyLegalConsentChanged()
}

export function isExperienceImproveEnabled(): boolean {
  return loadServiceState().experienceImprove === true
}

export function isAutoUploadEnabled(): boolean {
  const s = loadServiceState()
  return s.experienceImprove === true && s.autoUpload === true
}

export function setExperienceImproveEnabled(enabled: boolean): void {
  const prev = loadServiceState()
  const on = enabled === true
  const sessionDetails = on ? prev.sessionDetails === true : false
  const sessionDetailsScope = on
    ? normalizeSessionDetailsScope(prev.sessionDetailsScope)
    : null
  saveServiceState({
    ...prev,
    experienceImprove: on,
    autoUpload: on ? prev.autoUpload : false,
    sessionDetails,
    sessionDetailsScope,
  })
  try {
    setOfficialFeedbackEnabled(on)
  } catch {
    /* localStorage may throw */
  }
  if (!on) {
    setStoredDiagnosticConsentToken(null)
    setStoredSessionDetailsConsentToken(null)
    clearOfficialFeedbackEnabled()
    void import('./index.ts')
      .then((m) =>
        Promise.all([
          m.cloudRevokeDiagnosticConsent(),
          m.cloudRevokeSessionDetailsConsent(),
        ]),
      )
      .catch(() => {
        /* OSS stub / offline — local tokens already cleared */
      })
  }
}

export function setAutoUploadEnabled(enabled: boolean): void {
  const prev = loadServiceState()
  if (!prev.experienceImprove) {
    saveServiceState({ ...prev, autoUpload: false })
    return
  }
  saveServiceState({ ...prev, autoUpload: enabled === true })
}

export function isSessionDetailsEnabled(): boolean {
  const s = loadServiceState()
  return (
    s.sessionDetails === true &&
    s.sessionDetailsScope === SESSION_DETAILS_SCOPE_FULL_V1
  )
}

/** Legal accept and turning Share Diagnostics on must not flip this on. */
export function setSessionDetailsEnabled(enabled: boolean): void {
  const prev = loadServiceState()
  const on = enabled === true && prev.experienceImprove === true
  saveServiceState({
    ...prev,
    sessionDetails: on,
    sessionDetailsScope: on ? SESSION_DETAILS_SCOPE_FULL_V1 : null,
  })
  if (!on) {
    setStoredSessionDetailsConsentToken(null)
    void import('./index.ts')
      .then((m) => m.cloudRevokeSessionDetailsConsent())
      .catch(() => {
        /* OSS stub / offline — local token already cleared */
      })
  }
}

export type SetServiceProfileOpts = {
  selfhostApiBase?: string
  /** When switching to offline, clear session locally */
  clearSession?: boolean
}

/**
 * Switch profile. Caller should confirm with the user for leaving official.
 * Does not rewrite BYOK AI settings.
 */
export function setServiceProfile(
  profile: ServiceProfile,
  opts: SetServiceProfileOpts = {},
): void {
  const prev = loadServiceState()
  const prevBackend = activeCloudBackendIdFromState(prev)
  const nextProfile = normalizeProfile(profile)
  let selfhostServers = prev.selfhostServers
  let activeSelfhostId = prev.activeSelfhostId
  let selfhostApiBase = prev.selfhostApiBase
  if (typeof opts.selfhostApiBase === 'string') {
    selfhostApiBase = normalizeApiBase(opts.selfhostApiBase)
    if (selfhostApiBase) {
      if (activeSelfhostId) {
        selfhostServers = selfhostServers.map((row) =>
          row.id === activeSelfhostId ? { ...row, apiBase: selfhostApiBase } : row,
        )
      } else {
        selfhostServers = [{ id: 'default', label: '', apiBase: selfhostApiBase }]
        activeSelfhostId = 'default'
      }
    }
  }
  let experienceImprove = prev.experienceImprove
  let autoUpload = prev.autoUpload
  if (nextProfile === 'offline') {
    experienceImprove = false
    autoUpload = false
    clearOfficialFeedbackEnabled()
    const prefs = loadCloudUiPrefs()
    saveCloudUiPrefs({ ...prefs, enabled: false })
  }
  saveServiceState({
    profile: nextProfile,
    selfhostApiBase,
    selfhostServers,
    activeSelfhostId,
    legalAcceptedVersion: prev.legalAcceptedVersion,
    experienceImprove,
    autoUpload,
    sessionDetails: prev.sessionDetails === true,
    sessionDetailsScope: normalizeSessionDetailsScope(prev.sessionDetailsScope),
  })
  const nextBackend = activeCloudBackendIdFromState(loadServiceState())
  persistAndLoadBackendSession(prevBackend, nextBackend, {
    clearActive: nextProfile === 'offline' && opts.clearSession !== false,
  })
  if (nextProfile === 'offline' && opts.clearSession !== false) {
    setStoredDiagnosticConsentToken(null)
    setStoredSessionDetailsConsentToken(null)
  }
}

/** Whether L2 online APIs may run (profile + session enablement). */
export function isOnlineServiceActive(): boolean {
  const profile = getServiceProfile()
  if (profile === 'offline') return false
  if (!resolveServiceApiBase()) return false
  const prefs = loadCloudUiPrefs()
  return prefs.enabled === true
}

/** Can Sepzok official AI provider be invoked? */
export function isOfficialAiProviderAvailable(): boolean {
  if (getServiceProfile() !== 'official') return false
  if (!resolveServiceApiBase()) return false
  if (!getCloudSessionToken()) return false
  const prefs = loadCloudUiPrefs()
  return prefs.enabled === true
}

export function canUploadDiagnosticsToHost(): boolean {
  const profile = getServiceProfile()
  if (profile !== 'official' && profile !== 'selfhost') return false
  return isExperienceImproveEnabled() && Boolean(resolveServiceApiBase())
}

export function canAutoUploadDiagnostics(): boolean {
  return canUploadDiagnosticsToHost() && isAutoUploadEnabled()
}

export { LEGAL_DOCS_VERSION, isCloudBuildRuntime }
