import { getAppStorageSnapshot } from '../../../../src/lib/db.ts'
import { toPackage } from '../../../../src/lib/exportImport.ts'
import type { PocketApp, PocketPackage } from '../../../../src/types'

/** Extra bytes for displayStorage stay inside package cap. */
export const DISPLAY_STORAGE_MAX_BYTES = 512 * 1024
export const DISPLAY_STORAGE_MAX_KEYS = 200
export const DISPLAY_STORAGE_MAX_VALUE_CHARS = 64 * 1024

const BLOCKED_KEY =
  /token|secret|password|passwd|passphrase|apikey|api[_-]?key|authorization|bearer|credential|refresh|private[_-]?key|access[_-]?key|session/i

const JWT_VALUE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
const SK_VALUE = /^sk-[A-Za-z0-9]{20,}$/
const PEM_VALUE = /-----BEGIN [A-Z ]*PRIVATE KEY-----/

export function isBlockedDisplayStorageKey(key: string): boolean {
  return BLOCKED_KEY.test(String(key || ''))
}

export function isBlockedDisplayStorageValue(value: string): boolean {
  const text = String(value || '')
  if (JWT_VALUE.test(text.trim())) return true
  if (SK_VALUE.test(text.trim())) return true
  if (PEM_VALUE.test(text)) return true
  return false
}

export function readDisplayStorage(pkg: unknown): Record<string, string> {
  if (!pkg || typeof pkg !== 'object') return {}
  const raw = (pkg as { displayStorage?: unknown }).displayStorage
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') out[key] = value
  }
  return out
}

export function sanitizeDisplayStorage(
  input: Record<string, string> | null | undefined,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!input) return out
  const keys = Object.keys(input).sort()
  let bytes = 0
  let kept = 0
  for (const key of keys) {
    if (kept >= DISPLAY_STORAGE_MAX_KEYS) break
    if (!key || key.length > 200) continue
    if (isBlockedDisplayStorageKey(key)) continue
    const value = String(input[key] ?? '')
    if (value.length > DISPLAY_STORAGE_MAX_VALUE_CHARS) continue
    if (isBlockedDisplayStorageValue(value)) continue
    const next = bytes + key.length + value.length
    if (next > DISPLAY_STORAGE_MAX_BYTES) continue
    out[key] = value
    bytes = next
    kept += 1
  }
  return out
}

export function toDisplayPackage(
  base: PocketPackage,
  storage: Record<string, string> | null | undefined,
): PocketPackage & { displayStorage: Record<string, string> } {
  return {
    ...base,
    app: { ...base.app, messages: [], createPrompt: undefined, appSpec: undefined },
    displayStorage: sanitizeDisplayStorage(storage),
  }
}

export async function buildDisplayPackageText(app: PocketApp): Promise<string> {
  return JSON.stringify(
    toDisplayPackage(toPackage(app), await getAppStorageSnapshot(app.id)),
  )
}
