import { isBridgeSource } from '../../../src/lib/bridgeChannel.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../../../src/lib/nativeHostBridge.ts'
import { reportProcessError } from '../../../src/lib/diagnostics/reportProcessError.ts'
import { t } from '../../../src/lib/i18n/runtime.ts'
import { isOnDeviceAsrPluginId } from '../../../src/lib/speech/ondevice/ids.ts'
import {
  sanitizeSpeechImeProfile,
  type SpeechImeProfileInput,
} from '../../../src/lib/speech/imeProfile.ts'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export const SPEECH_IME_BUILTIN_ID = ''
export const SPEECH_IME_QWERTY_ID = '__qwerty__'

export type KeyboardAppClaim = {
  appId: string
  title: string
}

export type SpeechImeSnapshot = {
  available: boolean
  enabled: boolean
  current: boolean
  engineInstalled: boolean
  asrPackId: string
  asrReady: boolean
  micGranted: boolean
  presenceLevel: number
  title: string
  holdLabel: string
  readyHint: string
  claimedAppId: string
  currentKeyboardAppId: string
  keyboardApps: KeyboardAppClaim[]
  hasKeyboard: boolean
  inputViewActive: boolean
  secret: boolean
  inputType: number
  keyboardHeightPx: number
  surface: 'none' | 'setup' | 'keyboard'
  secretPad: boolean
  keySound: boolean
  keyHaptics: boolean
}

export type ImeBridgeMethod =
  | 'status'
  | 'field'
  | 'claim'
  | 'unclaim'
  | 'commit'
  | 'deleteBackward'
  | 'surrounding'
  | 'setComposing'
  | 'finishComposing'
  | 'pinyinType'
  | 'pinyinDelete'
  | 'pinyinPick'
  | 'pinyinFinish'
  | 'pinyinClear'
  | 'pinyinState'
  | 'sendKey'
  | 'setHeight'
  | 'openSettings'
  | 'showPicker'
  | 'applyProfile'
  | 'clearProfile'

export interface ImeBridgeRequest {
  source: 'sepzap-ime'
  type: 'request'
  id: number
  method: ImeBridgeMethod
  params?: Record<string, unknown>
}

export function canUseSpeechImeHost(): boolean {
  return hasNativeHostRpc('imeRpc')
}

function requireImeHost(method: string): void {
  if (canUseSpeechImeHost()) return
  const msg = t('errors.ime.notAvailable')
  recordImeHostFailure(method, msg)
  throw new Error(msg)
}

function callImeRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('imeRpc', method, JSON.stringify(body))
  if (raw == null) {
    const msg = t('errors.ime.bridgeUnavailable')
    recordImeHostFailure(method, msg)
    throw new Error(msg)
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    const msg = t('errors.ime.bridgeInvalidJson')
    recordImeHostFailure(method, msg)
    throw new Error(msg)
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    const msg = t('errors.ime.bridgeInvalidEnvelope')
    recordImeHostFailure(method, msg)
    throw new Error(msg)
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  if (!parsed.ok) {
    const msg =
      typeof parsed.body.error === 'string' && parsed.body.error.trim()
        ? parsed.body.error.trim()
        : t('errors.ime.failedHttp', { status: String(parsed.status) })
    const detail =
      typeof parsed.body.detail === 'string' ? parsed.body.detail.trim() : ''
    const code = typeof parsed.body.code === 'string' ? parsed.body.code.trim() : ''
    recordImeHostFailure(method, msg, { detail, code, status: parsed.status })
    throw new Error(msg)
  }
  return parsed
}

function recordImeHostFailure(
  method: string,
  message: string,
  extra: { detail?: string; code?: string; status?: number } = {},
): void {
  const parts = [
    `ime.${method}`,
    extra.code ? `code=${extra.code}` : '',
    extra.status != null ? `HTTP ${extra.status}` : '',
    extra.detail || '',
    message,
  ].filter((part) => part.length > 0)
  try {
    reportProcessError(parts.join(' · '), {
      kind: 'host',
      tags: ['ime', method],
    })
  } catch {
    // Journal must not replace the settings error path.
  }
}

function asSnapshot(
  body: Record<string, unknown>,
  available: boolean,
  currentAppId = '',
): SpeechImeSnapshot {
  const claimedAppId =
    typeof body.claimedAppId === 'string' ? body.claimedAppId.trim() : ''
  const currentKeyboardAppId =
    typeof body.currentKeyboardAppId === 'string'
      ? body.currentKeyboardAppId.trim()
      : claimedAppId
  const keyboardApps: KeyboardAppClaim[] = Array.isArray(body.keyboardApps)
    ? body.keyboardApps
        .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
        .map((item) => ({
          appId:
            typeof item.appId === 'string' ? item.appId.trim() : '',
          title:
            typeof item.title === 'string' ? item.title.trim() : '',
        }))
        .filter((item) => item.appId.length > 0 && item.appId !== SPEECH_IME_QWERTY_ID)
    : []
  const inputViewActive = body.inputViewActive === true
  const hasKeyboard = body.hasKeyboard === true
  let surface: SpeechImeSnapshot['surface'] = 'none'
  if (available) {
    surface =
      inputViewActive && hasKeyboard && (!currentAppId || claimedAppId === currentAppId)
        ? 'keyboard'
        : 'setup'
  }
  return {
    available,
    enabled: body.enabled === true,
    current: body.current === true,
    engineInstalled: body.engineInstalled === true,
    asrPackId: typeof body.asrPackId === 'string' ? body.asrPackId.trim() : '',
    asrReady: body.asrReady === true,
    micGranted: body.micGranted === true,
    presenceLevel:
      typeof body.presenceLevel === 'number' && Number.isFinite(body.presenceLevel)
        ? body.presenceLevel
        : 50,
    title: typeof body.title === 'string' ? body.title.trim() : '',
    holdLabel: typeof body.holdLabel === 'string' ? body.holdLabel.trim() : '',
    readyHint: typeof body.readyHint === 'string' ? body.readyHint.trim() : '',
    claimedAppId,
    currentKeyboardAppId,
    keyboardApps,
    hasKeyboard,
    inputViewActive,
    secret: body.secret === true,
    inputType:
      typeof body.inputType === 'number' && Number.isFinite(body.inputType)
        ? body.inputType
        : 0,
    keyboardHeightPx:
      typeof body.keyboardHeightPx === 'number' && Number.isFinite(body.keyboardHeightPx)
        ? body.keyboardHeightPx
        : 280,
    secretPad: body.secretPad !== false,
    keySound: body.keySound !== false,
    keyHaptics: body.keyHaptics !== false,
    surface,
  }
}

export function unavailableSpeechImeSnapshot(): SpeechImeSnapshot {
  return {
    available: false,
    enabled: false,
    current: false,
    engineInstalled: false,
    asrPackId: '',
    asrReady: false,
    micGranted: false,
    presenceLevel: 50,
    title: '',
    holdLabel: '',
    readyHint: '',
    claimedAppId: '',
    currentKeyboardAppId: '',
    keyboardApps: [],
    hasKeyboard: false,
    inputViewActive: false,
    secret: false,
    inputType: 0,
    keyboardHeightPx: 280,
    secretPad: true,
    keySound: true,
    keyHaptics: true,
    surface: 'none',
  }
}

export function readSpeechImeStatus(currentAppId = ''): SpeechImeSnapshot {
  if (!canUseSpeechImeHost()) return unavailableSpeechImeSnapshot()
  const body = callImeRpc('status').body
  return asSnapshot(body, body.available !== false, currentAppId)
}

export function openSpeechImeSettings(): void {
  requireImeHost('openSettings')
  callImeRpc('openSettings')
}

export function showSpeechImePicker(): void {
  requireImeHost('showPicker')
  callImeRpc('showPicker')
}

export function syncSpeechImePrefs(input: {
  asrPackId?: string
  presenceLevel?: number
  secretPad?: boolean
  keySound?: boolean
  keyHaptics?: boolean
}): SpeechImeSnapshot {
  requireImeHost('syncPrefs')
  const body: Record<string, unknown> = {}
  if (typeof input.asrPackId === 'string') {
    const id = input.asrPackId.trim()
    body.asrPackId = isOnDeviceAsrPluginId(id) ? id : ''
  }
  if (typeof input.presenceLevel === 'number' && Number.isFinite(input.presenceLevel)) {
    body.presenceLevel = input.presenceLevel
  }
  if (typeof input.secretPad === 'boolean') body.secretPad = input.secretPad
  if (typeof input.keySound === 'boolean') body.keySound = input.keySound
  if (typeof input.keyHaptics === 'boolean') body.keyHaptics = input.keyHaptics
  return asSnapshot(callImeRpc('syncPrefs', body).body, true)
}

export function applySpeechImeProfile(
  input: SpeechImeProfileInput,
): SpeechImeSnapshot {
  requireImeHost('applyProfile')
  return asSnapshot(callImeRpc('applyProfile', sanitizeSpeechImeProfile(input)).body, true)
}

export function clearSpeechImeProfile(): SpeechImeSnapshot {
  requireImeHost('clearProfile')
  return asSnapshot(callImeRpc('clearProfile').body, true)
}

export function isImeBridgeRequest(data: unknown): data is ImeBridgeRequest {
  if (!data || typeof data !== 'object') return false
  const d = data as ImeBridgeRequest
  return (
    isBridgeSource(d.source, 'sepzap-ime') &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}

export function claimSpeechImeKeyboard(
  appId: string,
  documentHtml: string,
): SpeechImeSnapshot {
  requireImeHost('claim')
  return asSnapshot(
    callImeRpc('claim', { appId, documentHtml }).body,
    true,
    appId,
  )
}

export function unclaimSpeechImeKeyboard(appId = ''): SpeechImeSnapshot {
  requireImeHost('unclaim')
  return asSnapshot(callImeRpc('unclaim', { appId }).body, true, appId)
}

export function setCurrentSpeechImeKeyboard(appId: string): SpeechImeSnapshot {
  requireImeHost('setCurrent')
  return asSnapshot(callImeRpc('setCurrent', { appId }).body, true, appId)
}

export function readSpeechImeField(): Record<string, unknown> {
  requireImeHost('field')
  return callImeRpc('field').body
}

export function commitSpeechImeText(text: string): Record<string, unknown> {
  requireImeHost('commit')
  return callImeRpc('commit', { text }).body
}

export function deleteSpeechImeBackward(count?: number): Record<string, unknown> {
  requireImeHost('deleteBackward')
  return callImeRpc('deleteBackward', { count: count ?? 1 }).body
}

export function setSpeechImeHeight(px: number): SpeechImeSnapshot {
  requireImeHost('setHeight')
  return asSnapshot(callImeRpc('setHeight', { px }).body, true)
}

export function readSpeechImeSurrounding(input?: {
  before?: number
  after?: number
}): Record<string, unknown> {
  requireImeHost('surrounding')
  return callImeRpc('surrounding', {
    before: input?.before ?? 64,
    after: input?.after ?? 64,
  }).body
}

export function setSpeechImeComposing(text: string, cursor?: number): Record<string, unknown> {
  requireImeHost('setComposing')
  return callImeRpc('setComposing', { text, cursor: cursor ?? 1 }).body
}

export function finishSpeechImeComposing(): Record<string, unknown> {
  requireImeHost('finishComposing')
  return callImeRpc('finishComposing').body
}

export function speechImePinyinType(letter: string): Record<string, unknown> {
  requireImeHost('pinyinType')
  return callImeRpc('pinyinType', { letter }).body
}

export function speechImePinyinDelete(): Record<string, unknown> {
  requireImeHost('pinyinDelete')
  return callImeRpc('pinyinDelete').body
}

export function speechImePinyinPick(index: number): Record<string, unknown> {
  requireImeHost('pinyinPick')
  return callImeRpc('pinyinPick', { index }).body
}

export function speechImePinyinFinish(): Record<string, unknown> {
  requireImeHost('pinyinFinish')
  return callImeRpc('pinyinFinish').body
}

export function speechImePinyinClear(): Record<string, unknown> {
  requireImeHost('pinyinClear')
  return callImeRpc('pinyinClear').body
}

export function speechImePinyinState(): Record<string, unknown> {
  requireImeHost('pinyinState')
  return callImeRpc('pinyinState').body
}

export function sendSpeechImeKey(code: string | number, action?: string): Record<string, unknown> {
  requireImeHost('sendKey')
  return callImeRpc('sendKey', { code, action: action || 'press' }).body
}

export async function handleImeBridgeRequest(
  req: ImeBridgeRequest,
  ctx?: { appId: string; files: Record<string, string>; entry?: string },
): Promise<unknown> {
  switch (req.method) {
    case 'status':
      return readSpeechImeStatus(ctx?.appId || '')
    case 'field':
      return readSpeechImeField()
    case 'claim': {
      if (!ctx?.appId || !ctx.files) {
        const msg = t('errors.ime.claimNeedsApp')
        recordImeHostFailure('claim', msg)
        throw new Error(msg)
      }
      const { buildImeKeyboardDocument } = await import('../../../src/lib/speech/imeClaim.ts')
      const documentHtml = buildImeKeyboardDocument({
        appId: ctx.appId,
        files: ctx.files,
        entry: ctx.entry,
      })
      return claimSpeechImeKeyboard(ctx.appId, documentHtml)
    }
    case 'unclaim':
      return unclaimSpeechImeKeyboard(ctx?.appId || '')
    case 'commit':
      return commitSpeechImeText(
        typeof req.params?.text === 'string' ? req.params.text : '',
      )
    case 'deleteBackward':
      return deleteSpeechImeBackward(
        typeof req.params?.count === 'number' ? req.params.count : 1,
      )
    case 'surrounding':
      return readSpeechImeSurrounding({
        before: typeof req.params?.before === 'number' ? req.params.before : 64,
        after: typeof req.params?.after === 'number' ? req.params.after : 64,
      })
    case 'setComposing':
      return setSpeechImeComposing(
        typeof req.params?.text === 'string' ? req.params.text : '',
        typeof req.params?.cursor === 'number' ? req.params.cursor : 1,
      )
    case 'finishComposing':
      return finishSpeechImeComposing()
    case 'pinyinType':
      return speechImePinyinType(
        typeof req.params?.letter === 'string'
          ? req.params.letter
          : typeof req.params?.text === 'string'
            ? req.params.text
            : '',
      )
    case 'pinyinDelete':
      return speechImePinyinDelete()
    case 'pinyinPick':
      return speechImePinyinPick(
        typeof req.params?.index === 'number' ? req.params.index : 0,
      )
    case 'pinyinFinish':
      return speechImePinyinFinish()
    case 'pinyinClear':
      return speechImePinyinClear()
    case 'pinyinState':
      return speechImePinyinState()
    case 'sendKey':
      return sendSpeechImeKey(
        typeof req.params?.code === 'number' || typeof req.params?.code === 'string'
          ? req.params.code
          : typeof req.params?.keyCode === 'number'
            ? req.params.keyCode
            : '',
        typeof req.params?.action === 'string' ? req.params.action : 'press',
      )
    case 'setHeight':
      return setSpeechImeHeight(
        typeof req.params?.px === 'number' ? req.params.px : 280,
      )
    case 'openSettings':
      openSpeechImeSettings()
      return { opened: true }
    case 'showPicker':
      showSpeechImePicker()
      return { opened: true }
    case 'applyProfile':
      return applySpeechImeProfile(req.params || {})
    case 'clearProfile':
      return clearSpeechImeProfile()
    default:
      const msg = t('errors.ime.unknownMethod', { method: String(req.method) })
      recordImeHostFailure(String(req.method), msg)
      throw new Error(msg)
  }
}
