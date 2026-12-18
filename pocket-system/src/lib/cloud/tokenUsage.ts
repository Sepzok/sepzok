/**
 * Report BYOK hop token counts to Ops. No conversation body.
 * Official hops are recorded on the server at settle time.
 */
import { pointsForModelUsage, pointsLaneFromTransport } from '../llm/points.ts'
import { getCloudSessionToken } from './prefs.ts'
import { isOnlineServiceActive } from './serviceProfile.ts'

export function canReportByokTokenUsage(): boolean {
  try {
    return isOnlineServiceActive() && Boolean(getCloudSessionToken())
  } catch {
    return false
  }
}

/** Fire-and-forget. Official / on-device / unsigned: no-op. Never throws. */
export function reportByokTokenUsage(
  transport: string | undefined,
  tokens: number,
  modelId: string,
): void {
  try {
    if (pointsLaneFromTransport(transport) !== 'byok') return
    const n = Math.floor(Number(tokens) || 0)
    if (n <= 0) return
    if (!canReportByokTokenUsage()) return
    const points = pointsForModelUsage(n, modelId)
    const model = String(modelId || '').trim().slice(0, 120)
    void import('./auth.ts')
      .then(({ businessProvider }) =>
        businessProvider().businessApi<{ ok: boolean }>(
          'account',
          '/v1/token-usage/report',
          {
            method: 'POST',
            body: JSON.stringify({
              tokens: n,
              points,
              ...(model ? { model } : {}),
            }),
          },
        ),
      )
      .catch(() => {
        /* telemetry — do not block Studio */
      })
  } catch {
    /* ignore */
  }
}
