/**
 * Compliance slots from the active channel: legal pack and capability flags.
 */
import { channelConfig } from '../capability/query.ts'
import { readCommercialComplianceSnapshot } from './commercialComplianceSnapshot.ts'
import type { ComplianceSnapshot } from './complianceTypes.ts'
import { isYouthAdsVerifyOverrideActive } from './youthAdsVerifyOverride.ts'

export type { ComplianceSnapshot } from './complianceTypes.ts'

export function getCompliance(): ComplianceSnapshot {
  const config = channelConfig()
  const commercial = readCommercialComplianceSnapshot()
  return {
    channelId: config.channelId,
    legalPack: config.legalPack,
    ...commercial,
  }
}

export function youthModeEnabled(): boolean {
  if (isYouthAdsVerifyOverrideActive()) return false
  return getCompliance().youthMode
}

export function billingIapEnabled(): boolean {
  return getCompliance().billing.iap
}

export function billingDomesticEnabled(_env?: ImportMetaEnv): boolean {
  return getCompliance().billing.domestic
}

export function pushFcmEnabled(): boolean {
  return getCompliance().push.fcm
}

export function pushDomesticOemEnabled(): boolean {
  return getCompliance().push.domesticOem
}

export function legalPackId(_env?: ImportMetaEnv): string {
  return channelConfig().legalPack
}