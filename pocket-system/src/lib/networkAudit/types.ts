export type NetworkAuditSource = 'host' | 'app' | 'native'
export type NetworkAuditOutcome = 'ok' | 'blocked' | 'error'
export type NetworkAuditKind =
  | 'fetch'
  | 'xhr'
  | 'ws'
  | 'eventsource'
  | 'beacon'
  | 'resource'
  | 'http'

export type NetworkAuditEntry = {
  id: string
  ts: number
  method: string
  url: string
  source: NetworkAuditSource
  appId?: string
  outcome: NetworkAuditOutcome
  status?: number
  error?: string
  kind?: NetworkAuditKind
}

export const NETWORK_AUDIT_STORAGE_KEY = 'sepzok.networkAudit.v1'
export const NETWORK_AUDIT_MAX_ENTRIES = 400
export const NETWORK_BLOCKED_CODE = 'POCKET_NETWORK_BLOCKED'
