/** Join native `error` + `detail` for settings on-device test pages. */

import { capabilityVerdictText } from '../meshBridge.ts'

export function formatOnDeviceTestError(
  error?: string | null,
  detail?: string | null,
  fallback = '',
): string {
  const head = (error || '').trim() || fallback.trim()
  const extra = (detail || '').trim()
  if (!extra || extra === head) return head
  return `${head}\n${extra}`
}

export function parseOnDeviceBridgeError(
  body: { error?: unknown; code?: unknown; detail?: unknown },
  fallback: string,
  defaultCode: string,
): { message: string; code: string; detail?: string } {
  const rawError = typeof body.error === 'string' ? body.error.trim() : ''
  const rawCode = typeof body.code === 'string' ? body.code.trim() : ''
  const message =
    capabilityVerdictText(rawCode) ||
    capabilityVerdictText(rawError) ||
    rawError ||
    fallback.trim()
  const code = rawCode || defaultCode
  const detail =
    typeof body.detail === 'string' && body.detail.trim()
      ? body.detail.trim()
      : undefined
  return { message, code, detail }
}

export function onDeviceTestErrorFromUnknown(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const row = err as { message?: unknown; error?: unknown; detail?: unknown }
    const message =
      typeof row.message === 'string'
        ? row.message
        : typeof row.error === 'string'
          ? row.error
          : ''
    const detail = typeof row.detail === 'string' ? row.detail : ''
    return formatOnDeviceTestError(message, detail, fallback)
  }
  if (typeof err === 'string') return formatOnDeviceTestError(err, '', fallback)
  return fallback
}
