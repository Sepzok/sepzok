/** Local (SPA IDB) grant — not GatewayGrant. Principal is always host agent. */

export type AppAccessScope = 'summarize_code' | 'invoke'

export interface AppAccessGrant {
  /** Composite key: `agent\x1f{targetAppId}` */
  id: string
  principal: 'agent'
  targetAppId: string
  scopes: AppAccessScope[]
  createdAt: number
  /** Optional absolute expiry (ms). */
  expiresAt?: number
}

export const APP_ACCESS_DENIED = 'app_access_denied'
export const SUMMARIZER_UNAVAILABLE = 'summarizer_unavailable'
export const APP_ACCESS_SELF_REF = 'app_access_self_ref'
export const APP_ACCESS_RATE_LIMIT = 'app_access_rate_limit'
export const APP_ACCESS_NOT_FOUND = 'app_access_not_found'

export function appAccessGrantId(targetAppId: string): string {
  return `agent\x1f${targetAppId}`
}

/** Structured Agent tool error / result envelope. */
export interface AppAccessToolError {
  error:
    | typeof APP_ACCESS_DENIED
    | typeof SUMMARIZER_UNAVAILABLE
    | typeof APP_ACCESS_SELF_REF
    | typeof APP_ACCESS_RATE_LIMIT
    | typeof APP_ACCESS_NOT_FOUND
    | 'summarizer_invalid_output'
    | 'summarizer_failed'
  targetAppId?: string
  targetName?: string
  scope?: AppAccessScope
  message: string
}

export function parseAppAccessToolError(text: string): AppAccessToolError | null {
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    const rec = parsed as Record<string, unknown>
    if (typeof rec.error !== 'string' || typeof rec.message !== 'string') {
      return null
    }
    return parsed as AppAccessToolError
  } catch {
    return null
  }
}

/** Fixed schema for cross-app code summary (no source). */
export interface AppCodeSummary {
  untrusted_third_party_summary: true
  targetAppId: string
  name: string
  purpose: string
  fileRoles: Array<{ path: string; role: string }>
  publicMeta: {
    requestedCapabilities?: unknown
    ports?: unknown
    acceptShare?: unknown
    preferredOrientation?: unknown
  }
  uiFlow: string
  reusablePatterns: string[]
  desensitizationNote: string
}
