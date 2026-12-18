import { assertNoDefaultCloudDiagnosticUrl } from '../cloud/index.ts'
import { t } from '../i18n/runtime.ts'
import { hostStorageGet, hostStorageRemove, hostStorageSet } from '../hostStorage.ts'

const STORAGE_KEY = 'sepzok.diagnostics.webhookUrl'

export type WebhookUrlValidation =
  | { ok: true; url: string; insecureHttp: boolean }
  | { ok: false; error: string }

/** Empty string means disabled (valid). Non-empty must be http(s) absolute URL. */
export function validateWebhookUrl(raw: string): WebhookUrlValidation {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { ok: true, url: '', insecureHttp: false }
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { ok: false, error: t('errors.diagnostics.webhookUrlInvalid') }
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: t('errors.diagnostics.webhookProtocol') }
  }
  if (!parsed.hostname) {
    return { ok: false, error: t('errors.diagnostics.webhookMissingHost') }
  }
  return {
    ok: true,
    url: parsed.toString(),
    insecureHttp: parsed.protocol === 'http:',
  }
}

export function loadWebhookUrl(): string {
  try {
    if (typeof localStorage === 'undefined') return ''
    const raw = hostStorageGet(STORAGE_KEY)
    return typeof raw === 'string' ? raw : ''
  } catch {
    return ''
  }
}

export function saveWebhookUrl(raw: string): string {
  const v = validateWebhookUrl(raw)
  if (v.ok === false) {
    throw new Error(v.error)
  }
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.diagnostics.localStorageSaveWebhook'))
  }
  if (!v.url) {
    hostStorageRemove(STORAGE_KEY)
    return ''
  }
  // Local build: block reserved Sepzok-operated diagnostic hosts (L2).
  assertNoDefaultCloudDiagnosticUrl(v.url)
  hostStorageSet(STORAGE_KEY, v.url)
  return v.url
}

export function clearWebhookUrl(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error(t('errors.diagnostics.localStorageClearWebhook'))
  }
  hostStorageRemove(STORAGE_KEY)
}

export function isWebhookConfigured(): boolean {
  const v = validateWebhookUrl(loadWebhookUrl())
  return v.ok && Boolean(v.url)
}
