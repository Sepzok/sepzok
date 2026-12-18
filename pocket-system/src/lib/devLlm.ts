import {
  createByokProvider,
  DEFAULT_BYOK_PROVIDER_ID,
} from './llm/aiProviders.ts'
import { loadSettings, saveSettings } from './settings.ts'
import type { ApiSettings } from '../types'

function isLoopbackHost(hostname: string): boolean {
  const host = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
  return host === '127.0.0.1' || host === 'localhost' || host === '::1'
}

export const DEV_LLM_PATH = '/__sepzok/dev-llm'

export type DevLlmPayload = {
  apiKey?: string
  baseUrl?: string
  model?: string
}

/**
 * Write the loopback DeepSeek key onto the own-AI provider.
 * Same key is a no-op. A different saved key is replaced.
 * Returns null when nothing should be written.
 */
export function settingsWithDevLlm(
  settings: ApiSettings,
  llm: DevLlmPayload,
): ApiSettings | null {
  const apiKey = String(llm.apiKey || '').trim()
  const baseUrl = String(llm.baseUrl || '').replace(/\/$/, '').trim()
  if (!apiKey || !baseUrl) return null
  const providers = settings.providers.map((p) => ({ ...p }))
  const idx = providers.findIndex((p) => p.id === DEFAULT_BYOK_PROVIDER_ID)
  if (idx < 0) {
    providers.push(createByokProvider({ apiKey, baseUrl }))
    return { ...settings, providers }
  }
  const current = providers[idx]!
  if (current.kind !== 'chat_completions') return null
  if (current.apiKey?.trim() === apiKey && (current.baseUrl?.trim() || baseUrl) === baseUrl) {
    return null
  }
  providers[idx] = {
    ...current,
    apiKey,
    baseUrl: current.baseUrl?.trim() || baseUrl,
  }
  return { ...settings, providers }
}

export async function maybeApplyDevLlmKey(input: {
  dev: boolean
  hostname: string
  fetch: typeof fetch
  readSettings?: () => ApiSettings
  writeSettings?: (settings: ApiSettings) => void
}): Promise<'applied' | 'skipped' | 'missing'> {
  if (input.dev !== true || !isLoopbackHost(input.hostname)) return 'skipped'
  let payload: DevLlmPayload
  try {
    const res = await input.fetch(DEV_LLM_PATH, {
      method: 'GET',
      credentials: 'same-origin',
    })
    if (!res.ok) return 'missing'
    payload = (await res.json()) as DevLlmPayload
  } catch {
    return 'missing'
  }
  const read = input.readSettings || loadSettings
  const write = input.writeSettings || saveSettings
  const next = settingsWithDevLlm(read(), payload)
  if (!next) return 'skipped'
  write(next)
  return 'applied'
}

/**
 * Android / macOS Debug: native `emuDevSessionRpc('llm')` body.
 * Release / disabled RPC → skipped (caller should not invoke when disabled).
 */
export async function maybeApplyNativeDevLlmKey(input: {
  readNative: () => DevLlmPayload | null
  readSettings?: () => ApiSettings
  writeSettings?: (settings: ApiSettings) => void
}): Promise<'applied' | 'skipped' | 'missing'> {
  let payload: DevLlmPayload | null
  try {
    payload = input.readNative()
  } catch {
    return 'missing'
  }
  if (!payload) return 'missing'
  const read = input.readSettings || loadSettings
  const write = input.writeSettings || saveSettings
  const next = settingsWithDevLlm(read(), payload)
  if (!next) return 'skipped'
  write(next)
  return 'applied'
}
