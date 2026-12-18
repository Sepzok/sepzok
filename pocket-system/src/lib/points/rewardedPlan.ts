function fail(field: string): never {
  throw new Error(`points plan: invalid ${field}`)
}

function num(o: Record<string, unknown>, key: string): number {
  const v = o[key]
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(key)
  return v
}

function str(o: Record<string, unknown>, key: string): string {
  const v = o[key]
  if (typeof v !== 'string') fail(key)
  return v
}

function obj(v: unknown, key: string): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) fail(key)
  return v as Record<string, unknown>
}

export type RewardedPlan = {
  id: string
  monthlyPoints: number
  hosted: boolean
}

/** Strict parse for plan rows shared by offers and legacy reward status. */
export function parseRewardedPlans(raw: unknown): RewardedPlan[] {
  if (!Array.isArray(raw)) fail('plans')
  return (raw as unknown[]).map((p, i) => {
    const row = obj(p, `plans[${i}]`)
    const hosted = row.hosted
    if (hosted !== undefined && typeof hosted !== 'boolean') fail(`plans[${i}].hosted`)
    return {
      id: str(row, 'id'),
      monthlyPoints: num(row, 'monthlyPoints'),
      hosted: hosted === true,
    }
  })
}