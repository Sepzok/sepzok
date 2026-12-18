import type { CapabilityRequest, PocketApp } from '../../types.ts'
import { rewriteOfficialConnectionId } from '../capability/officialConnectionIds.ts'
import { declaredRequestedCapabilities } from '../hostCapabilityDeclaration.ts'
import { isHostLocalCapabilityRequest } from '../gateway/grantsCovered.ts'
import { capabilityRequestLabel } from '../studio/capabilityLabels.ts'
import type { MessageParams } from '../i18n/types.ts'
import {
  CORE_ALWAYS,
  NEVER_IN_PLAYER,
  PLAYER_FIT_CAPABILITY,
} from './capabilityFitTable.ts'
import { PLAYER_TEMPLATE_CAPABILITIES } from './playerTemplateCaps.generated.ts'

/** How a requested capability behaves in a packed player APK. */
export type PlayerCapabilityFit = 'local' | 'needs-setup' | 'unavailable'

/** Capability states of the player template, from the generated player archive. */
export function playerTemplateCapabilities(): Readonly<Record<string, string>> {
  return PLAYER_TEMPLATE_CAPABILITIES
}

function hasOwn(map: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, key)
}

/** Pure verdict against a given capability archive (tests pass their own). */
export function classifyWithProfile(
  req: CapabilityRequest,
  capabilities: Readonly<Record<string, string>>,
): PlayerCapabilityFit {
  if (req.provider === 'mcp') return 'unavailable'
  const id = rewriteOfficialConnectionId(req.connectionId?.trim())
  if (!id) return 'unavailable'
  if (NEVER_IN_PLAYER.includes(id)) return 'unavailable'
  if (hasOwn(CORE_ALWAYS, id)) return 'local'
  if (!hasOwn(PLAYER_FIT_CAPABILITY, id)) return 'unavailable'
  const capId = PLAYER_FIT_CAPABILITY[id]
  if (capabilities[capId] !== 'on') return 'unavailable'
  return capId.startsWith('ondevice.') ? 'needs-setup' : 'local'
}

export function classifyPlayerCapabilityRequest(
  req: CapabilityRequest,
): PlayerCapabilityFit {
  return classifyWithProfile(req, playerTemplateCapabilities())
}

export type PlayerCapabilityFitReport = {
  local: CapabilityRequest[]
  needsSetup: CapabilityRequest[]
  unavailable: CapabilityRequest[]
}

export function classifyPlayerCapabilities(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
): PlayerCapabilityFitReport {
  const local: CapabilityRequest[] = []
  const needsSetup: CapabilityRequest[] = []
  const unavailable: CapabilityRequest[] = []
  for (const req of declaredRequestedCapabilities(app)) {
    const fit = classifyPlayerCapabilityRequest(req)
    if (fit === 'local') local.push(req)
    else if (fit === 'needs-setup') needsSetup.push(req)
    else unavailable.push(req)
  }
  return { local, needsSetup, unavailable }
}

export function isOfficialCloudCapabilityRequest(
  req: Pick<CapabilityRequest, 'connectionId' | 'provider'>,
): boolean {
  if (req.provider === 'mcp') return false
  const id = rewriteOfficialConnectionId(req.connectionId?.trim())
  return id === 'sepzok-llm' || id === 'sepzok-web' || id === 'sepzap-cloud'
}

/** Official cloud connections that pick the login player template. */
export function needsOfficialCloudPlayer(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
): boolean {
  return declaredRequestedCapabilities(app).some((req) =>
    isOfficialCloudCapabilityRequest(req),
  )
}

/**
 * Packed apps use the local template. Apps that need an account are refused
 * before this runs.
 */
export function packPlayerTemplateKind(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
  cloudLogin = true,
): 'local' {
  void app
  void cloudLogin
  return 'local'
}

/** Pack confirm lists only capabilities the local template can run. */
export function playerFitWorksRequests(
  report: PlayerCapabilityFitReport,
  cloudLogin = true,
): CapabilityRequest[] {
  void cloudLogin
  return report.local
}

/** Official cloud stays blocked on every edition. */
export function playerFitBlockedRequests(
  report: PlayerCapabilityFitReport,
  cloudLogin = true,
): CapabilityRequest[] {
  void cloudLogin
  return report.unavailable
}

export function formatPlayerFitLabels(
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

/** True when the confirm page has capabilities the local template will not run. */
export function playerFitHasBlockedDisclosure(
  app: Pick<PocketApp, 'requestedCapabilities'> &
    Partial<Pick<PocketApp, 'files'>>,
  cloudLogin = true,
): boolean {
  return playerFitBlockedRequests(classifyPlayerCapabilities(app), cloudLogin).length > 0
}

/** Gateway connections the player may auto-grant. Official cloud is never included. */
export function playerAutoGrantRequests(
  requests: CapabilityRequest[],
): CapabilityRequest[] {
  return requests.filter(
    (req) => classifyPlayerCapabilityRequest(req) === 'local',
  )
}

/** Local connections that still go through the grant sheet (not host-local bridges). */
export function playerGrantableRequests(
  requests: CapabilityRequest[],
): CapabilityRequest[] {
  return playerAutoGrantRequests(requests).filter(
    (req) => !isHostLocalCapabilityRequest(req),
  )
}

export function playerNeedNextStepKey(
  req: Pick<CapabilityRequest, 'connectionId' | 'provider'>,
): string {
  const id = rewriteOfficialConnectionId(req.connectionId?.trim())
  if (id === 'sepzok-llm') return 'errors.player.needChat'
  if (id === 'sepzok-web') return 'errors.player.needSearch'
  if (id === 'sepzok-speech') return 'errors.player.needSpeech'
  if (id === 'sepzok-reply') return 'errors.player.needOnDeviceChat'
  if (id === 'sepzok-image') return 'errors.player.needImage'
  if (id === 'sepzok-ocr') return 'errors.player.needOcr'
  if (id === 'sepzok-detect') return 'errors.player.needDetect'
  if (id === 'sepzok-decision') return 'errors.player.needDecision'
  if (id === 'sepzok-video') return 'errors.player.needVideo'
  if (id === 'sepzap-cloud') return 'errors.player.needOnline'
  if (req.provider === 'mcp') {
    return 'errors.player.needExternal'
  }
  return 'errors.player.needUnavailable'
}
