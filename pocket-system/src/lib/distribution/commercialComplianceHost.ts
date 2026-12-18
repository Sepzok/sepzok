import type { CommercialComplianceFields } from './complianceTypes.ts'

const SHIPPING_KEY = '__sepzokShipping'

function hostRecord(): Record<string, unknown> | null {
  const g = globalThis as typeof globalThis & { window?: Record<string, unknown> }
  const w = g.window
  const raw = w && typeof w === 'object' ? w[SHIPPING_KEY] : g[SHIPPING_KEY]
  if (typeof raw === 'string' && raw.trim()) return { profileId: raw.trim() }
  if (raw && typeof raw === 'object') return raw as Record<string, unknown>
  return null
}

/** Host or harness may inject a semantic compliance snapshot without naming capability ids. */
export function readHostCommercialCompliance(): Partial<CommercialComplianceFields> | null {
  const host = hostRecord()
  const raw = host?.commercialCompliance
  if (!raw || typeof raw !== 'object') return null
  return raw as Partial<CommercialComplianceFields>
}