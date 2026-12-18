import type { CloudAccount } from '../../../../../src/lib/cloud/types.ts'
import { parseQuotaBonus } from '../../../../../src/lib/cloud/providers/api-client.ts'

/**
 * One account read. Balance and bonus breakdown always come from the same
 * object, so the panel can never show a new balance next to an old breakdown.
 */
export type PointsAccount = {
  quotaRemaining: number
  quotaBonus: { reward: number; purchased: number; nextExpiryAt: number | null }
  planExpiresAt: number | null
}

/** Strict projection of the account view the points panel reads. */
export function readPointsAccount(me: CloudAccount): PointsAccount {
  return {
    quotaRemaining: me.quotaRemaining,
    quotaBonus: parseQuotaBonus(me.quotaBonus),
    planExpiresAt: me.planExpiresAt ?? null,
  }
}
