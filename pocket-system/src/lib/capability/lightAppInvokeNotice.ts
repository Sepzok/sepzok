import type { LightAppInvokeCode } from './lightAppInvokeError.ts'
import { lightAppInvokeFixAppId } from './lightAppInvokeError.ts'

export type LightAppInvokeNoticeState = {
  code: LightAppInvokeCode
  callerAppId: string
  callerName: string
  calleeAppId?: string
  calleeName?: string
  actionName: string
  fixAppId: string
  revision: number
}

let current: LightAppInvokeNoticeState | null = null
let revision = 0
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

export function subscribeLightAppInvokeNotice(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function getLightAppInvokeNotice(): LightAppInvokeNoticeState | null {
  return current
}

export function getLightAppInvokeNoticeRevision(): number {
  return revision
}

export function dismissLightAppInvokeNotice(): void {
  if (!current) return
  current = null
  revision += 1
  notify()
}

export function offerLightAppInvokeNotice(input: {
  code: LightAppInvokeCode
  callerAppId: string
  callerName: string
  calleeAppId?: string
  calleeName?: string
  actionName: string
}): LightAppInvokeNoticeState | null {
  const fixAppId = lightAppInvokeFixAppId({
    code: input.code,
    callerAppId: input.callerAppId,
    calleeAppId: input.calleeAppId,
  })
  if (!fixAppId) return null
  revision += 1
  current = {
    code: input.code,
    callerAppId: input.callerAppId,
    callerName: input.callerName,
    calleeAppId: input.calleeAppId,
    calleeName: input.calleeName,
    actionName: input.actionName,
    fixAppId,
    revision,
  }
  notify()
  return current
}

export function confirmLightAppInvokeFix(): {
  fixAppId: string
  code: LightAppInvokeCode
  callerName: string
  calleeName?: string
} | null {
  if (!current) return null
  const { fixAppId, code, callerName, calleeName } = current
  dismissLightAppInvokeNotice()
  return { fixAppId, code, callerName, calleeName }
}

export function resetLightAppInvokeNoticeForTests(): void {
  current = null
  revision = 0
  listeners.clear()
}
