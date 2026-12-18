import { isAndroidShell, isIosShell, isMacShell } from './a2hs.ts'
import {
  CLOUD_SESSION_CHANGED_EVENT,
  getCloudRefreshToken,
  getCloudSessionToken,
} from './cloud/prefs.ts'
import {
  nativeEmuDevSessionRpc,
  waitForHostBridgeToken,
} from './durableStore/nativeRpc.ts'
import { accessJwtStillLive, sessionTokensDifferentUser } from './cloud/tokenExpiry.ts'
import { maybeApplyDevLlmKey, maybeApplyNativeDevLlmKey } from './devLlm.ts'
import { isE2eAuthMockActive } from './e2eAuth.ts'

export const DEV_SESSION_PATH = '/__sepzok/dev-session'

export function isLoopbackPageHost(hostname: string): boolean {
  const h = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  return h === '127.0.0.1' || h === 'localhost' || h === '::1'
}

/** JWT access only. Short / mock tokens must not overwrite the shared file. */
export function isDurableDevSessionToken(token: string | null | undefined): boolean {
  const value = String(token || '').trim()
  if (!value) return false
  const parts = value.split('.')
  return parts.length === 3 && parts.every((part) => part.length > 0)
}

/** CN Auth HTTP issues 37-char refresh tokens; 64 dropped the real ticket. */
export const DURABLE_DEV_REFRESH_MIN_LENGTH = 32

export function isDurableDevRefreshToken(token: string | null | undefined): boolean {
  const value = String(token || '').trim()
  if (value.length < DURABLE_DEV_REFRESH_MIN_LENGTH) return false
  const lower = value.toLowerCase()
  return lower !== 'null' && lower !== 'undefined'
}

/** Expired access without a real refresh cannot be revived from the shared file. */
export function canAdoptStoredSession(
  sessionToken: string,
  refreshToken?: string | null,
): boolean {
  if (!isDurableDevSessionToken(sessionToken)) return false
  if (isDurableDevRefreshToken(refreshToken)) return true
  return accessJwtStillLive(sessionToken)
}

function durableRefreshOrNull(token: string | null | undefined): string | null {
  const value = String(token || '').trim()
  return isDurableDevRefreshToken(value) ? value : null
}

export function shouldAdoptDevSession(input: {
  dev: boolean
  hostname: string
  hasDurableSession?: boolean
  e2eMockActive?: boolean
}): boolean {
  return (
    input.dev === true &&
    isLoopbackPageHost(input.hostname) &&
    input.e2eMockActive !== true
  )
}

function emuNativeShellOn(input: {
  androidShell?: boolean
  nativeShell?: boolean
}): boolean {
  return input.nativeShell === true || input.androidShell === true
}

export function shouldAdoptEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
  hasDurableSession?: boolean
  e2eMockActive?: boolean
}): boolean {
  return (
    emuNativeShellOn(input) &&
    input.nativeAvailable === true &&
    input.e2eMockActive !== true
  )
}

export function shouldSaveEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
  sessionToken: string
}): boolean {
  return (
    emuNativeShellOn(input) &&
    input.nativeAvailable === true &&
    isDurableDevSessionToken(input.sessionToken)
  )
}

export function shouldSaveDevSession(input: {
  dev: boolean
  hostname: string
  sessionToken: string
}): boolean {
  return (
    input.dev === true &&
    isLoopbackPageHost(input.hostname) &&
    isDurableDevSessionToken(input.sessionToken)
  )
}

export function shouldClearDevSession(input: {
  dev: boolean
  hostname: string
}): boolean {
  return input.dev === true && isLoopbackPageHost(input.hostname)
}

export function shouldClearEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
}): boolean {
  return emuNativeShellOn(input) && input.nativeAvailable === true
}

export type DevSessionAdopt = (input: {
  sessionToken: string
  refreshToken?: string | null
}) => Promise<{ ok: boolean }>

export async function maybeAdoptDevSession(input: {
  dev: boolean
  hostname: string
  hasDurableSession?: boolean
  memoryToken?: string | null
  e2eMockActive?: boolean
  fetch: typeof fetch
  adopt: DevSessionAdopt
}): Promise<'adopted' | 'skipped' | 'missing'> {
  if (!shouldAdoptDevSession(input)) return 'skipped'
  let data: { sessionToken?: unknown; refreshToken?: unknown }
  try {
    const res = await input.fetch(DEV_SESSION_PATH, {
      method: 'GET',
      credentials: 'same-origin',
    })
    if (!res.ok) return 'missing'
    data = (await res.json()) as { sessionToken?: unknown; refreshToken?: unknown }
  } catch {
    return 'missing'
  }
  const sessionToken =
    typeof data.sessionToken === 'string' ? data.sessionToken.trim() : ''
  const refreshToken = durableRefreshOrNull(
    typeof data.refreshToken === 'string' ? data.refreshToken : null,
  )
  if (!canAdoptStoredSession(sessionToken, refreshToken)) return 'missing'
  const memory = String(input.memoryToken || '').trim()
  if (
    isDurableDevSessionToken(memory) &&
    !sessionTokensDifferentUser(memory, sessionToken)
  ) {
    return 'skipped'
  }
  const result = await input.adopt({ sessionToken, refreshToken })
  return result.ok ? 'adopted' : 'missing'
}

export async function maybeSaveDevSession(input: {
  dev: boolean
  hostname: string
  fetch: typeof fetch
  sessionToken: string
  refreshToken?: string | null
}): Promise<'saved' | 'skipped'> {
  if (!shouldSaveDevSession(input)) return 'skipped'
  const sessionToken = input.sessionToken.trim()
  if (!isDurableDevSessionToken(sessionToken)) return 'skipped'
  try {
    const res = await input.fetch(DEV_SESSION_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionToken,
        refreshToken: durableRefreshOrNull(input.refreshToken),
      }),
    })
    return res.ok ? 'saved' : 'skipped'
  } catch {
    return 'skipped'
  }
}

export async function maybeClearDevSession(input: {
  dev: boolean
  hostname: string
  fetch: typeof fetch
}): Promise<'cleared' | 'skipped'> {
  if (!shouldClearDevSession(input)) return 'skipped'
  try {
    const res = await input.fetch(DEV_SESSION_PATH, {
      method: 'DELETE',
      credentials: 'same-origin',
    })
    return res.ok ? 'cleared' : 'skipped'
  } catch {
    return 'skipped'
  }
}

function pageHost(): string {
  if (typeof location === 'undefined') return ''
  return location.hostname
}

import { hasEmuDevSessionRpc, isEmuNativeSessionEnabled } from './emuSessionSupport.ts'
export { hasEmuDevSessionRpc, isEmuNativeSessionEnabled }

export async function maybeAdoptEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
  hasDurableSession?: boolean
  memoryToken?: string | null
  e2eMockActive?: boolean
  readNative: () => { sessionToken?: string; refreshToken?: string | null } | null
  adopt: DevSessionAdopt
}): Promise<'adopted' | 'skipped' | 'missing'> {
  if (!shouldAdoptEmuNativeSession(input)) return 'skipped'
  let data: { sessionToken?: string; refreshToken?: string | null } | null
  try {
    data = input.readNative()
  } catch {
    return 'missing'
  }
  if (!data) return 'missing'
  const sessionToken =
    typeof data.sessionToken === 'string' ? data.sessionToken.trim() : ''
  const refreshToken = durableRefreshOrNull(
    typeof data.refreshToken === 'string' ? data.refreshToken : null,
  )
  if (!canAdoptStoredSession(sessionToken, refreshToken)) return 'missing'
  const memory = String(input.memoryToken || '').trim()
  if (
    isDurableDevSessionToken(memory) &&
    !sessionTokensDifferentUser(memory, sessionToken)
  ) {
    return 'skipped'
  }
  const result = await input.adopt({ sessionToken, refreshToken })
  return result.ok ? 'adopted' : 'missing'
}

export function maybeSaveEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
  sessionToken: string
  refreshToken?: string | null
  writeNative: (session: {
    sessionToken: string
    refreshToken?: string | null
  }) => boolean
}): 'saved' | 'skipped' {
  if (!shouldSaveEmuNativeSession(input)) return 'skipped'
  const sessionToken = input.sessionToken.trim()
  if (!isDurableDevSessionToken(sessionToken)) return 'skipped'
  try {
    return input.writeNative({
      sessionToken,
      refreshToken: durableRefreshOrNull(input.refreshToken),
    })
      ? 'saved'
      : 'skipped'
  } catch {
    return 'skipped'
  }
}

export function maybeClearEmuNativeSession(input: {
  androidShell?: boolean
  nativeShell?: boolean
  nativeAvailable: boolean
  clearNative: () => boolean
}): 'cleared' | 'skipped' {
  if (!shouldClearEmuNativeSession(input)) return 'skipped'
  try {
    return input.clearNative() ? 'cleared' : 'skipped'
  } catch {
    return 'skipped'
  }
}

function clearEmuNativeSession(): boolean {
  const env = nativeEmuDevSessionRpc('clear')
  return Boolean(env?.ok)
}

/** Logout must finish this before workspace reload, or adopt writes the file back. */
export async function clearSharedDevSession(): Promise<void> {
  if (typeof window === 'undefined') return
  const loopback = import.meta.env.DEV === true
  const hostname = pageHost()
  const jobs: Array<Promise<unknown>> = []
  if (loopback) {
    jobs.push(
      maybeClearDevSession({
        dev: true,
        hostname,
        fetch,
      }),
    )
  }
  if (hasEmuDevSessionRpc()) {
    const nativeAvailable = isEmuNativeSessionEnabled(
      nativeEmuDevSessionRpc('get'),
    )
    maybeClearEmuNativeSession({
      nativeShell: isAndroidShell() || isIosShell() || isMacShell(),
      nativeAvailable,
      clearNative: clearEmuNativeSession,
    })
  }
  await Promise.all(jobs)
}

function readEmuNativeSession(): {
  sessionToken?: string
  refreshToken?: string | null
} | null {
  const env = nativeEmuDevSessionRpc('get')
  if (!env || env.body.error === 'disabled' || env.body.error === 'missing') {
    return null
  }
  const sessionToken =
    typeof env.body.sessionToken === 'string' ? env.body.sessionToken : ''
  const refreshToken =
    typeof env.body.refreshToken === 'string' ? env.body.refreshToken : null
  return { sessionToken, refreshToken }
}

function writeEmuNativeSession(input: {
  sessionToken: string
  refreshToken?: string | null
}): boolean {
  const env = nativeEmuDevSessionRpc('set', {
    sessionToken: input.sessionToken,
    refreshToken: input.refreshToken || null,
  })
  return Boolean(env?.ok)
}

/**
 * Loopback `npm run dev`, plus Android debug emulator, iOS simulator Debug,
 * and macOS Debug via the same off-repo session (`emuDevSessionRpc`).
 */
export function installDevSessionBridge(): () => void {
  if (typeof window === 'undefined') return () => {}
  const loopback = import.meta.env.DEV === true
  const maybeEmu = hasEmuDevSessionRpc()
  if (!loopback && !maybeEmu) return () => {}
  let emuNative = false
  const nativeShell = isAndroidShell() || isIosShell() || isMacShell()

  const io = () => ({
    dev: loopback,
    hostname: pageHost(),
    nativeShell,
    androidShell: nativeShell,
    nativeAvailable: emuNative,
    hasDurableSession:
      isDurableDevSessionToken(getCloudSessionToken()) &&
      isDurableDevRefreshToken(getCloudRefreshToken()),
    e2eMockActive: isE2eAuthMockActive(),
  })

  const persistCurrentDevSession = () => {
    const token = getCloudSessionToken()
    if (!token) {
      // Empty in-memory session must not DELETE the shared file. Logout does.
      return
    }
    const snap = io()
    if (loopback) {
      void maybeSaveDevSession({
        ...snap,
        fetch,
        sessionToken: token,
        refreshToken: getCloudRefreshToken(),
      })
    }
    if (emuNative) {
      maybeSaveEmuNativeSession({
        ...snap,
        sessionToken: token,
        refreshToken: getCloudRefreshToken(),
        writeNative: writeEmuNativeSession,
      })
    }
  }

  void import('./hostProbe.ts').then(async ({ hostProbeAdoptSession, hostProbeRefreshSession }) => {
    if (isE2eAuthMockActive()) return
    if (maybeEmu) {
      try {
        await waitForHostBridgeToken()
      } catch {
        if (!loopback) return
      }
      emuNative = isEmuNativeSessionEnabled(nativeEmuDevSessionRpc('get'))
    }
    if (loopback) {
      await maybeApplyDevLlmKey({
        dev: true,
        hostname: pageHost(),
        fetch,
      })
      await maybeAdoptDevSession({
        ...io(),
        memoryToken: getCloudSessionToken(),
        fetch,
        adopt: hostProbeAdoptSession,
      })
    }
    if (emuNative) {
      await maybeApplyNativeDevLlmKey({
        readNative: () => {
          const env = nativeEmuDevSessionRpc('llm')
          if (!env?.ok || env.body.error) return null
          return {
            apiKey: typeof env.body.apiKey === 'string' ? env.body.apiKey : '',
            baseUrl:
              typeof env.body.baseUrl === 'string' ? env.body.baseUrl : '',
            model:
              typeof env.body.model === 'string' ? env.body.model : undefined,
          }
        },
      })
      await maybeAdoptEmuNativeSession({
        ...io(),
        memoryToken: getCloudSessionToken(),
        readNative: readEmuNativeSession,
        adopt: hostProbeAdoptSession,
      })
    }
    if (loopback || emuNative) {
      await hostProbeRefreshSession()
    }
    if (emuNative) {
      await maybeAdoptEmuNativeSession({
        ...io(),
        memoryToken: getCloudSessionToken(),
        readNative: readEmuNativeSession,
        adopt: hostProbeAdoptSession,
      })
    }
    persistCurrentDevSession()
  })

  const onChange = () => persistCurrentDevSession()
  window.addEventListener(CLOUD_SESSION_CHANGED_EVENT, onChange)
  return () => window.removeEventListener(CLOUD_SESSION_CHANGED_EVENT, onChange)
}
