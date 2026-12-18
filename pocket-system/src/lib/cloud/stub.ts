import type { PayTicket } from './payTicket.ts'
/**
 * Boundary for Sepzok-operated online (L2) features.
 * See docs/LOCAL_VS_CLOUD.md.
 *
 * OSS stub implementation. Commercial Vite builds redirect imports of this
 * file to ./commercial/index.ts (see vite.config.ts plugin).
 */

import type {
  CloudAccount,
  CloudFeature,
  CloudUiPrefs,
  OfficialAppMeta,
  UserMode,
} from './types.ts'
import { t } from '../i18n/runtime.ts'
import {
  loadCloudUiPrefs as loadStoredCloudUiPrefs,
  saveCloudUiPrefs as saveStoredCloudUiPrefs,
} from './prefs.ts'

export type {
  AiTransport,
  CloudAccount,
  CloudFeature,
  CloudUiPrefs,
  OfficialAppKind,
  OfficialAppMeta,
  UserAppBackupMeta,
  UserMode,
} from './types.ts'

export class CloudNotConfiguredError extends Error {
  readonly feature: CloudFeature | string

  constructor(feature: CloudFeature | string) {
    super(
      t('errors.cloud.notConfiguredOss', { feature }),
    )
    this.name = 'CloudNotConfiguredError'
    this.feature = feature
  }
}

export class CloudApiError extends Error {
  readonly status?: number
  readonly code?: string

  constructor(message: string, status?: number, code?: string) {
    super(message)
    this.name = 'CloudApiError'
    this.status = status
    this.code = code
  }
}

/** OSS stub: same contract as commercial-core.formatUnknownError. */
export function formatUnknownError(
  err: unknown,
  fallback = '未知错误',
): string {
  if (err == null) return fallback
  if (typeof err === 'string') {
    const s = err.trim()
    return s && s !== '[object Object]' ? s : fallback
  }
  if (err instanceof Error) {
    const m = String(err.message || '').trim()
    if (m && m !== '[object Object]') return m
  }
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>
    for (const key of ['message', 'error_description', 'msg', 'error', 'code']) {
      const v = o[key]
      if (typeof v === 'string') {
        const s = v.trim()
        if (s && s !== '[object Object]') {
          if (key === 'code' && typeof o.message === 'object') {
            const nested = formatUnknownError(o.message, '')
            if (nested) return `${s}: ${nested}`
          }
          return s
        }
      } else if (v && typeof v === 'object') {
        const nested = formatUnknownError(v, '')
        if (nested) return nested
      }
    }
    try {
      const json = JSON.stringify(err)
      if (json && json !== '{}' && json !== 'null') {
        return json.length > 280 ? `${json.slice(0, 280)}…` : json
      }
    } catch {
      /* ignore */
    }
  }
  const s = String(err)
  return s && s !== '[object Object]' ? s : fallback
}

/** Always false in the open local build. */
export function isCloudBuild(): boolean {
  return false
}

/** Always false in the open local build. */
export function isCloudEnabled(): boolean {
  return false
}

/** OSS: no Sepzok API base. */
export function getCloudApiBase(): string | null {
  return null
}

export function getBakedCloudApiBase(): string | null {
  return null
}

export async function cloudRequest(
  feature: CloudFeature | string,
  _path: string,
  _init?: RequestInit & { auth?: boolean; apiBase?: string; backendId?: string },
): Promise<never> {
  requireCloud(feature)
}

/** OSS: no session. */
export function getCloudSessionToken(): string | null {
  return null
}

export function loadCachedCloudAccount(): CloudAccount | null {
  return null
}

export function subscribeCloudSession(_listener: () => void): () => void {
  return () => {}
}

export function subscribeServiceProfile(_listener: () => void): () => void {
  return () => {}
}

export function loadCloudUiPrefs(): CloudUiPrefs {
  // OSS: online always off; userMode kept for prefs migration to BYOK opt-in.
  const stored = loadStoredCloudUiPrefs()
  return {
    enabled: false,
    privacyAccepted: false,
    userMode: stored.userMode === 'geek' ? 'geek' : 'standard',
  }
}

export function setCloudEnabled(_enabled: boolean): void {
  throw new CloudNotConfiguredError('account')
}

export function getUserMode(): UserMode {
  return loadCloudUiPrefs().userMode === 'geek' ? 'geek' : 'standard'
}

export function setUserMode(mode: UserMode): void {
  const prev = loadStoredCloudUiPrefs()
  saveStoredCloudUiPrefs({
    enabled: prev.enabled === true,
    privacyAccepted: prev.privacyAccepted === true,
    userMode: mode === 'geek' ? 'geek' : 'standard',
  })
}

export function hasPrivacyAccepted(): boolean {
  return false
}

export function setPrivacyAccepted(_accepted: boolean): void {
  throw new CloudNotConfiguredError('account')
}

/** Call at the entry of any L2-only path. Always throws in local builds. */
export function requireCloud(feature: CloudFeature | string): never {
  throw new CloudNotConfiguredError(feature)
}

export function assertNoDefaultCloudDiagnosticUrl(url: string): void {
  const trimmed = url.trim().toLowerCase()
  if (!trimmed) return
  if (
    /(?:^|\.)pocket\.(?:app|dev|io|cloud)(?:\/|:|$)/i.test(trimmed) ||
    /pocket-diagnostics\./i.test(trimmed)
  ) {
    requireCloud('diagnostic_intake')
  }
}

export async function cloudGetHealth(): Promise<{
  ok: boolean
  paymentProvider: string
  billingAccess?: 'open' | 'closed'
  billingMode?: string
  authMode?: string
  region?: string
}> {
  requireCloud('account')
}

/** Fail-closed when public auth config cannot be loaded (parity with commercial auth). */
export function accountCloudUnavailableWhenPublicAuthConfigFetchFails(): {
  accountCloudAvailable: false
  accountCloudMessage: undefined
} {
  return {
    accountCloudAvailable: false,
    accountCloudMessage: undefined,
  }
}

export async function cloudGetPublicAuthConfig(_options?: {
  fresh?: boolean
}): Promise<{
  publicRegister: boolean
  registrationOpen: boolean
  maxUsers?: number
  accountCloudAvailable: boolean
  accountCloudMessage?: string
  authMode?: string
  region?: string
  llmModel?: string
  llmAllowedModels?: string[]
  inviteRedeem?: boolean
  loginFactor?: 'invite' | 'invite_sms' | 'sms' | 'email'
  requiresInvite?: boolean
  requiresSms?: boolean
  oauthProviders?: Array<'google' | 'apple'>
  googleClientId?: string
}> {
  requireCloud('account')
}

export async function cloudAcceptInvite(
  _token: string,
  _password: string,
): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudRedeemInvite(_code: string): Promise<{
  user: CloudAccount
}> {
  requireCloud('account')
}

export async function cloudRegister(
  _email: string,
  _password: string,
): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudLogin(
  _email: string,
  _password: string,
): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudLoginWithGoogle(_input: {
  clientId: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudLoginWithApple(_input: {
  attestAge16: boolean
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudFinishOAuthRedirect(): Promise<CloudAccount | null> {
  requireCloud('account')
}

export async function cloudPhoneLogin(input: {
  phone: string
  inviteCode?: string
  smsCode?: string
}): Promise<{ user: CloudAccount }> {
  if (import.meta.env.DEV) {
    const mocked = (await import('../e2eAuth.ts')).tryE2eMockPhoneLogin(input)
    if (mocked) return mocked
  }
  requireCloud('account')
}

export async function cloudSendPhoneCode(phone: string): Promise<void> {
  if (import.meta.env.DEV) {
    const { tryE2eMockSendPhoneCode } = await import('../e2eAuth.ts')
    if (tryE2eMockSendPhoneCode(phone)) return
  }
  requireCloud('account')
}

export async function cloudSendEmailCode(
  _email: string,
  _options?: { allowCreate?: boolean },
): Promise<void> {
  requireCloud('account')
}

export async function cloudLoginWithEmailOtp(_input: {
  email: string
  code: string
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudRegisterWithEmailOtp(_input: {
  email: string
  password: string
  code: string
  attestAge16: boolean
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudSendEmailResetCode(_email: string): Promise<void> {
  requireCloud('account')
}

export async function cloudResetPasswordWithEmailOtp(_input: {
  email: string
  code: string
  password: string
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudSendResetCode(): Promise<void> {
  requireCloud('account')
}

export async function cloudResetPassword(_input: {
  code: string
  password: string
}): Promise<void> {
  requireCloud('account')
}

export async function cloudSendChangePhoneCode(_phone: string): Promise<void> {
  requireCloud('account')
}

export async function cloudChangePhone(_input: {
  phone: string
  code: string
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function cloudLogout(): Promise<void> {
  requireCloud('account')
}

export async function cloudDeleteAccount(): Promise<void> {
  requireCloud('account')
}

export async function cloudGetMe(): Promise<CloudAccount | null> {
  requireCloud('account')
}

export async function cloudPatchMe(_input: {
  displayName: string
}): Promise<CloudAccount> {
  requireCloud('account')
}

export async function fetchSpeechCatalog(): Promise<
  import('../speech/voiceComposer.ts').SpeechCatalogView | null
> {
  requireCloud('speech')
}

export async function cloudSpeechAsr(_body: {
  audioBase64: string
  format?: string
  sampleRate?: number
}): Promise<{ text: string; utterances: unknown[]; asrResourceId?: string }> {
  void _body
  requireCloud('speech')
}

export async function cloudSpeechTts(_body: {
  text: string
  speaker?: string
  emotion?: string
  emotionScale?: number
  style?: string
  speed?: number
  format?: string
}): Promise<{
  audioBase64: string
  mimeType: string
  speaker?: string
  ttsResourceId?: string
}> {
  void _body
  requireCloud('speech')
}

export async function cloudPutLlmPreferences(_body: {
  preferredConfigSetId?: string | null
  customizeEnabled?: boolean
  customBindings?: Record<
    string,
    Record<string, { providerId: string; modelId: string } | null>
  > | null
}): Promise<CloudAccount> {
  void _body
  requireCloud('account')
}

export async function cloudCreatePayTicket(): Promise<PayTicket> {
  requireCloud('account')
}

export async function cloudChatCompletions(options: {
  usageSource?: import('../llm/usageSource.ts').UsageSource
  body: Record<string, unknown>
  signal?: AbortSignal
  onThinking?: (cumulative: string) => void
  onContent?: (cumulative: string) => void
}): Promise<{ status: number; text: string }> {
  void options
  requireCloud('llm_proxy')
}

export async function cloudGrantDiagnosticConsent(): Promise<{
  consentToken: string
}> {
  requireCloud('diagnostic_intake')
}

export async function cloudRevokeDiagnosticConsent(): Promise<void> {
  requireCloud('diagnostic_intake')
}

export async function cloudGrantSessionDetailsConsent(): Promise<{
  sessionDetailsConsentToken: string
}> {
  requireCloud('account')
}

export async function cloudRevokeSessionDetailsConsent(): Promise<void> {
  requireCloud('account')
}

export function hasDiagnosticConsent(): boolean {
  return false
}

export function hasSessionDetailsConsent(): boolean {
  return false
}

export function reportSessionStat(_payload: unknown): void {
  void _payload
}

export function reportAppSessionStat(_app: unknown, _status: string): void {
  void _app
  void _status
}

export async function cloudSubmitDiagnostic(
  _pack: unknown,
): Promise<{ id?: string }> {
  requireCloud('diagnostic_intake')
}

export async function cloudSubmitGenerationReport(_input: {
  appId?: string
  appName?: string
  reason?: string
}): Promise<{ id?: string }> {
  requireCloud('diagnostic_intake')
}

export type CloudFeedbackThreadEntry = {
  id: string
  at: number
  role: 'user' | 'ops'
  kind: 'followup' | 'reply'
  message: string
  tech?: string
}

export type CloudFeedbackRepair = {
  available: boolean
  appId: string
  appName: string
  at: number
}

export type CloudFeedbackView = {
  id: string
  receivedAt: number
  threadUpdatedAt: number
  threadLocked: boolean
  workStatus?: 'queued' | 'in_progress' | 'done'
  followupRemaining: number
  category: string
  source: string
  title?: string
  message: string
  thread: CloudFeedbackThreadEntry[]
  repair?: CloudFeedbackRepair | null
}

export type ReplyReactionSurface = 'voice' | 'studio' | 'project'

export async function cloudSubmitReplyReaction(_input: {
  surface: ReplyReactionSurface
}): Promise<void> {
  requireCloud('diagnostic_intake')
}

export async function cloudListMyFeedback(): Promise<CloudFeedbackView[]> {
  requireCloud('diagnostic_intake')
}

export async function cloudFollowUpFeedback(
  _id: string,
  _message: string,
): Promise<CloudFeedbackView> {
  requireCloud('diagnostic_intake')
}

export async function cloudGetRepairPackage(_id: string): Promise<{
  package: unknown
  appId: string
  appName: string
}> {
  requireCloud('diagnostic_intake')
}

export async function cloudDeleteDiagnosticUpload(_input: {
  cloudId: string
  channel?: string
  sessionId?: string
}): Promise<void> {
  requireCloud('diagnostic_intake')
}

export async function cloudDeleteAllDiagnosticUploads(): Promise<{
  deleted?: number
}> {
  requireCloud('diagnostic_intake')
}

export async function listOfficialApps(): Promise<OfficialAppMeta[]> {
  requireCloud('official_apps')
}

export async function downloadOfficialAppPackage(
  _id: string,
): Promise<{ raw: string; sha256: string }> {
  requireCloud('official_apps')
}

export async function downloadAgentConstraintPack(): Promise<{
  raw: string
  sha256: string
}> {
  requireCloud('agent_constraints')
}

export async function downloadAssetKitCatalog(): Promise<{
  raw: string
  sha256: string
}> {
  requireCloud('asset_kits')
}

export async function downloadAssetKitModule(_id: string): Promise<{
  body: string
  sha256: string
}> {
  requireCloud('asset_kits')
}

export async function listArtMedia(): Promise<
  import('./types.ts').ArtMediaMeta[]
> {
  requireCloud('art_media')
}

export async function downloadArtMediaBlob(_id: string): Promise<{
  body: Uint8Array
  sha256: string
  mime: string
}> {
  requireCloud('art_media')
}

export async function cloudListBackupSnapshots(): Promise<{
  snapshots: import('./backups.ts').BackupSnapshotSummary[]
  byteLimit: number
}> {
  requireCloud('app_backup')
}

export async function cloudGetBackupLibrary(): Promise<
  import('./backups.ts').BackupLibraryView
> {
  requireCloud('app_backup')
}

export async function cloudGetBackupSnapshot(_id: string): Promise<{
  snapshot: {
    id: string
    createdAt: number
    items: import('./backups.ts').BackupSnapshotItem[]
  }
}> {
  requireCloud('app_backup')
}

export async function cloudCreateBackupSnapshot(_objectIds: string[]): Promise<{
  snapshot: import('./backups.ts').BackupSnapshotSummary
}> {
  requireCloud('app_backup')
}

export async function cloudUploadBackupObject(_input: {
  kind: 'app' | 'host'
  appId: string
  name: string
  body: Uint8Array
}): Promise<{ id: string }> {
  requireCloud('app_backup')
}

export async function cloudDownloadBackupObject(_id: string): Promise<ArrayBuffer> {
  requireCloud('app_backup')
}

export async function cloudDeleteBackupSnapshot(_id: string): Promise<void> {
  requireCloud('app_backup')
}

/** Deferred features — always throw with clear feature id. */
export function supportsSelfRegister(): boolean {
  return false
}

export function supportsInviteAccept(): boolean {
  return false
}

export function supportsInviteRedeem(): boolean {
  return false
}

export { getCloudRegion } from './cloudRegion.ts'

export function getCloudProvider(): 'cloudbase' | 'supabase' | 'selfhosted' {
  requireCloud('account')
}

export async function cloudSyncNotImplemented(): Promise<never> {
  requireCloud('sync')
}

export async function cloudAppStoreNotImplemented(): Promise<never> {
  requireCloud('app_store')
}
