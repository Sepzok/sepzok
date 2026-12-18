import { t } from '../i18n/runtime.ts'
import { hasNativeHostRpc, invokeNativeHostRpc } from '../nativeHostBridge.ts'

interface RpcEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & { error?: string }
}

export type AppLogDump = {
  available: boolean
  text: string
  truncated: boolean
  lineCount: number
}

export function canUseAppLogHost(): boolean {
  return hasNativeHostRpc('appLogRpc')
}

function callAppLogRpc(
  method: string,
  body: Record<string, unknown> = {},
): RpcEnvelope {
  const raw = invokeNativeHostRpc('appLogRpc', method, JSON.stringify(body))
  if (raw == null) {
    throw new Error(t('errors.appLog.bridgeUnavailable'))
  }
  let parsed: RpcEnvelope
  try {
    parsed = JSON.parse(raw) as RpcEnvelope
  } catch {
    throw new Error(t('errors.appLog.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.appLog.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') parsed.body = {}
  if (!parsed.ok) {
    throw new Error(
      parsed.body.error || t('errors.appLog.failedHttp', { status: String(parsed.status) }),
    )
  }
  return parsed
}

export function dumpAppLog(): AppLogDump {
  if (!canUseAppLogHost()) throw new Error(t('errors.appLog.notAvailable'))
  const body = callAppLogRpc('dump').body
  return {
    available: body.available !== false,
    text: typeof body.text === 'string' ? body.text : '',
    truncated: body.truncated === true,
    lineCount:
      typeof body.lineCount === 'number' && Number.isFinite(body.lineCount)
        ? body.lineCount
        : 0,
  }
}
