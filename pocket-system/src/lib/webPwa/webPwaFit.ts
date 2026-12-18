import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import { capabilityRequestLabel } from '../studio/capabilityLabels.ts'
import type { MessageParams } from '../i18n/types.ts'

/** How a requested capability behaves in a static web PWA export. */
export type WebPwaCapabilityFit = 'web-pwa-ok' | 'unavailable'

/**
 * Static PWA / iOS store Web tier: no host bridges.
 * Any MCP or host connection is unavailable.
 */
export function classifyWebPwaCapabilityRequest(
  req: CapabilityRequest,
): WebPwaCapabilityFit {
  if (req.provider === 'mcp') return 'unavailable'
  const id = rewriteOfficialConnectionId(req.connectionId?.trim())
  if (!id) return 'unavailable'
  // Light-app peers and every official host connection need the Sepzok host.
  return 'unavailable'
}

export type WebPwaCapabilityFitReport = {
  ok: CapabilityRequest[]
  unavailable: CapabilityRequest[]
}

export function classifyWebPwaCapabilities(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
): WebPwaCapabilityFitReport {
  const ok: CapabilityRequest[] = []
  const unavailable: CapabilityRequest[] = []
  for (const req of declaredRequestedCapabilities(app)) {
    const fit = classifyWebPwaCapabilityRequest(req)
    if (fit === 'web-pwa-ok') ok.push(req)
    else unavailable.push(req)
  }
  return { ok, unavailable }
}

/** True when the app may be exported as a static PWA (Web tier). */
export function isWebPwaOk(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
): boolean {
  return classifyWebPwaCapabilities(app).unavailable.length === 0
}

export function formatWebPwaFitLabels(
  requests: CapabilityRequest[],
  t: (key: string, params?: MessageParams) => string,
): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const req of requests) {
    const label = capabilityRequestLabel(req, t)
    if (!label || seen.has(label)) continue
    seen.add(label)
    out.push(label)
  }
  return out
}
