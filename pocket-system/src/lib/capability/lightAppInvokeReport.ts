import { CapabilityHealError } from './ensureReady.ts'
import {
  isLightAppInvokeError,
  type LightAppInvokeError,
} from './lightAppInvokeError.ts'
import { isLightAppConnectionId } from './lightAppInvoke.ts'
import { reportProcessError } from '../diagnostics/reportProcessError.ts'
import type { IssueRecord } from '../diagnostics/issueJournal.ts'
import { offerLightAppInvokeNotice } from './lightAppInvokeNotice.ts'

const SKIP_HEAL = new Set(['grant', 'permission', 'pack_enable', 'honest'])
/**
 * Codes the caller's own code answers. A peer that is not installed is a normal
 * state for an optional connection: no repair notice, no issue record.
 */
const QUIET_CODES: ReadonlySet<string> = new Set([
  'not_granted',
  'no_open',
  'not_installed',
])

export function shouldSurfaceLightAppInvokeNotice(err: unknown): boolean {
  if (err instanceof CapabilityHealError && SKIP_HEAL.has(err.heal)) return false
  if (!isLightAppInvokeError(err)) return false
  return !QUIET_CODES.has(err.code)
}

export function reportLightAppInvokeFailure(
  err: unknown,
  ctx: {
    callerAppId: string
    callerName?: string
    connectionId: string
    routeName: string
  },
): IssueRecord | null {
  if (err instanceof CapabilityHealError && SKIP_HEAL.has(err.heal)) return null
  if (!isLightAppConnectionId(ctx.connectionId)) return null
  if (isLightAppInvokeError(err) && err.code === 'not_installed') return null
  const typed: LightAppInvokeError | null = isLightAppInvokeError(err)
    ? err
    : null
  const code = typed?.code ?? 'not_found'
  const formatted = JSON.stringify({
    code,
    callerAppId: ctx.callerAppId,
    callerName: ctx.callerName || undefined,
    calleeAppId: typed?.calleeAppId,
    calleeName: typed?.calleeName,
    connectionId: ctx.connectionId,
    name: ctx.routeName,
  })
  return reportProcessError(err, {
    kind: 'host',
    appId: ctx.callerAppId,
    appName: ctx.callerName,
    tags: ['light-app-invoke', code, ctx.callerAppId, ctx.connectionId, ctx.routeName].slice(
      0,
      12,
    ),
    formatted,
  })
}

export function surfaceLightAppInvokeFailure(
  err: unknown,
  ctx: {
    callerAppId: string
    callerName?: string
    connectionId: string
    routeName: string
  },
): void {
  reportLightAppInvokeFailure(err, ctx)
  if (!shouldSurfaceLightAppInvokeNotice(err) || !isLightAppInvokeError(err)) {
    return
  }
  offerLightAppInvokeNotice({
    code: err.code,
    callerAppId: ctx.callerAppId,
    callerName: ctx.callerName || '',
    calleeAppId: err.calleeAppId,
    calleeName: err.calleeName,
    actionName: ctx.routeName,
  })
}
