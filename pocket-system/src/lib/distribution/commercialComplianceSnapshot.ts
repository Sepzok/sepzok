import type { CommercialComplianceFields } from './complianceTypes.ts'
import { readHostCommercialCompliance } from './commercialComplianceHost.ts'

const OFF: CommercialComplianceFields = {
  youthMode: false,
  accountDelete: false,
  feedbackOfficial: false,
  billing: { iap: false, domestic: false },
  push: { fcm: false, domesticOem: false },
  analyticsRegion: false,
}

/** Open builds use the absent path; channel injection can supply a snapshot for tests. */
export function readCommercialComplianceSnapshot(): CommercialComplianceFields {
  const injected = readHostCommercialCompliance()
  if (!injected) return OFF
  return {
    ...OFF,
    ...injected,
    billing: { ...OFF.billing, ...(injected.billing || {}) },
    push: { ...OFF.push, ...(injected.push || {}) },
  }
}