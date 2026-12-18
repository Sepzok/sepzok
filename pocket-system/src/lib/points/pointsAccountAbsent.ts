import type { CloudAccount } from '../cloud/types.ts'

export type PointsAccount = {
  quotaRemaining: number
  quotaBonus: { reward: number; purchased: number; nextExpiryAt: number | null }
  planExpiresAt: number | null
}

export function readPointsAccount(_me: CloudAccount): PointsAccount {
  throw new Error('points quota plugin is not installed')
}