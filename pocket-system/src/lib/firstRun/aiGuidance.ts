import { officialNetworkAllowed } from '../cloud/officialNetwork.ts'
import { getServiceProfile, resolveServiceApiBase } from '../cloud/serviceProfile.ts'
import { isByokShippingAllowed } from '../cloud/byokUi.ts'
import { getCloudSessionToken } from '../cloud/prefs.ts'
import { canUseOnDeviceLlm } from '../llm/ondevice/infer.ts'

export function offersOfficialLogin() {
  return officialNetworkAllowed() && getServiceProfile() === 'official' && Boolean(resolveServiceApiBase())
}

export function resolveAiGuidance(input: {
  login: boolean
  signedIn: boolean
  byok: boolean
  local: boolean
  pinnedLocal?: boolean
}) {
  if (input.pinnedLocal && input.local) return localGuide
  if (input.login && !input.signedIn) {
    return { page: 'online-account', body: 'studio.login.create', action: 'chrome.channelGuide.loginAction' } as const
  }
  if (input.byok) {
    return { page: 'ai', body: 'chrome.channelGuide.byokHelp', action: 'chrome.channelGuide.byokAction' } as const
  }
  if (input.local) return localGuide
  return { page: 'ai', body: 'studio.connectGate.body', action: 'studio.connectGate.confirm' } as const
}

const localGuide = {
  page: 'ai-ondevice', body: 'chrome.channelGuide.localHelp', action: 'pointsGate.action.downloadLocalModel',
} as const

export function aiGuidance(pinnedLocal = false) {
  return resolveAiGuidance({
    login: offersOfficialLogin(), signedIn: Boolean(getCloudSessionToken()),
    byok: isByokShippingAllowed(), local: canUseOnDeviceLlm(), pinnedLocal,
  })
}
