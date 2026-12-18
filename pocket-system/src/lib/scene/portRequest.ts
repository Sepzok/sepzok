import type { PocketApp } from '../../types.ts'
import { hasLightAppGrant } from '../capability/lightAppGrants.ts'
import {
  LIGHT_APP_PKG_PREFIX,
  portRouteName,
} from '../capability/lightAppInvoke.ts'
import { getApp } from '../db.ts'
import { newId } from '../id.ts'
import { runHandlerSandbox } from './handlerSandbox.ts'
import {
  bindLivePortHandler,
  findLiveFrameByPackageKey,
  getLiveFrame,
} from './liveFrames.ts'
import {
  HANDLER_SOURCE_MAX_BYTES,
  assertPortPayloadSize,
  validatePortPayload,
} from './payloads.ts'
import { offerPortHostNotice } from './portHostNotice.ts'
import {
  findAppsByPackageKey,
  loadPortRouterApps,
  peekPortRouterApps,
  resolvePortRouterScene,
} from './router.ts'
import type { PortDecl, PortPayload } from './types.ts'

export const PORT_REQUEST_TIMEOUT_MS = 8000
export const PORT_REQUEST_TIMEOUT_MAX_MS = 30_000

type PendingLive = {
  appId: string
  resolve: (payload: PortPayload) => void
  reject: (err: Error) => void
  timer: ReturnType<typeof setTimeout>
}

const pendingLive = new Map<string, PendingLive>()

function clampTimeout(ms: unknown): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return PORT_REQUEST_TIMEOUT_MS
  if (ms < 1) return 1
  if (ms > PORT_REQUEST_TIMEOUT_MAX_MS) return PORT_REQUEST_TIMEOUT_MAX_MS
  return Math.floor(ms)
}

function findPort(app: PocketApp, portId: string): PortDecl | undefined {
  return app.ports?.find((p) => p.id === portId)
}

async function loadTargetApp(app: PocketApp): Promise<PocketApp> {
  if (peekPortRouterApps()) return app
  return (await getApp(app.id)) || app
}

/** Grant names this input port's capability, the same name invoke checks. A scene wire to this port also allows the call. */
async function canRequestTarget(opts: {
  caller: PocketApp
  apps: PocketApp[]
  packageKey: string
  portId: string
}): Promise<boolean> {
  const target = findAppsByPackageKey(opts.apps, opts.packageKey)[0]
  const routeName = target ? portRouteName(target, opts.portId) : opts.portId
  if (
    hasLightAppGrant(
      `app:${opts.caller.id}`,
      `${LIGHT_APP_PKG_PREFIX}${opts.packageKey}`,
      routeName,
    )
  ) {
    return true
  }
  const scene = await resolvePortRouterScene()
  const callerKey = opts.caller.packageKey?.trim()
  if (!scene || !callerKey) return false
  return scene.wires.some(
    (w) =>
      w.from.packageKey === callerKey &&
      w.to.packageKey === opts.packageKey &&
      w.to.portId === opts.portId,
  )
}

function noticeFor(
  target: PocketApp,
  decl: PortDecl,
  kind: 'success' | 'error',
  opened = false,
): void {
  offerPortHostNotice({
    kind,
    targetAppId: target.id,
    appName: target.name,
    hostNotice: decl.hostNotice,
    opened: kind === 'success' ? opened : false,
  })
}

export function bindPortHandle(appId: string, portId: string): { ok: boolean } {
  const id = portId.trim()
  if (!id) throw new Error('缺少 portId')
  bindLivePortHandler(appId, id)
  return { ok: true }
}

export function respondPortRequest(
  appId: string,
  correlationId: string,
  result?: unknown,
  error?: string,
): { ok: boolean } {
  const pending = pendingLive.get(correlationId)
  if (!pending || pending.appId !== appId) return { ok: false }
  pendingLive.delete(correlationId)
  clearTimeout(pending.timer)
  if (error) {
    pending.reject(new Error(error))
    return { ok: true }
  }
  try {
    if (!result || typeof result !== 'object') {
      throw new Error('未返回载荷')
    }
    const payload = result as PortPayload
    assertPortPayloadSize(payload)
    pending.resolve(payload)
  } catch (err) {
    pending.reject(err instanceof Error ? err : new Error(String(err)))
  }
  return { ok: true }
}

export function rejectPendingLiveRequests(appId: string, reason: string): void {
  for (const [id, pending] of pendingLive) {
    if (pending.appId !== appId) continue
    pendingLive.delete(id)
    clearTimeout(pending.timer)
    pending.reject(new Error(reason))
  }
}

async function runLiveRequest(opts: {
  frameAppId: string
  portId: string
  payload: PortPayload
  timeoutMs: number
}): Promise<PortPayload> {
  const frame = getLiveFrame(opts.frameAppId)
  if (!frame || !frame.handledPorts.has(opts.portId)) {
    throw new Error('未处理')
  }
  const correlationId = newId('preq')
  return new Promise<PortPayload>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingLive.delete(correlationId)
      reject(new Error('处理超时'))
    }, opts.timeoutMs)
    pendingLive.set(correlationId, {
      appId: opts.frameAppId,
      resolve,
      reject,
      timer,
    })
    try {
      frame.postEvent({
        event: 'port-request',
        correlationId,
        portId: opts.portId,
        payload: opts.payload,
      })
    } catch (err) {
      pendingLive.delete(correlationId)
      clearTimeout(timer)
      reject(err instanceof Error ? err : new Error(String(err)))
    }
  })
}

export async function handlePortRequest(
  callerAppId: string,
  input: {
    packageKey?: unknown
    portId?: unknown
    payload?: unknown
    timeoutMs?: unknown
  },
): Promise<PortPayload> {
  const packageKey = String(input.packageKey || '').trim()
  const portId = String(input.portId || '').trim()
  if (!packageKey || !portId) throw new Error('request 需要 packageKey 与 portId')
  if (!input.payload || typeof input.payload !== 'object') {
    throw new Error('需要 payload 对象')
  }
  const payload = input.payload as PortPayload
  assertPortPayloadSize(payload)
  const timeoutMs = clampTimeout(input.timeoutMs)

  const apps = await loadPortRouterApps()
  const caller = apps.find((a) => a.id === callerAppId)
  if (!caller) throw new Error('找不到发出请求的应用')
  if (!(await canRequestTarget({ caller, apps, packageKey, portId }))) {
    throw new Error(`无权调用 ${packageKey}/${portId}`)
  }
  const targets = findAppsByPackageKey(apps, packageKey)
  if (!targets.length) throw new Error(`未安装 ${packageKey}`)
  const target = targets[0]
  const decl = findPort(target, portId)
  if (!decl || decl.direction !== 'input') {
    throw new Error(`应用 ${target.name} 无输入端口 ${portId}`)
  }
  validatePortPayload(decl, payload)

  return answerPortRequest({ target, decl, payload, timeoutMs })
}

/**
 * Run the target's answer for one input port: the open app's live handle first,
 * else its classic handlePort script in the hidden sandbox. Shared by
 * ports.request and capability.invoke so both return the same payload.
 */
export async function answerPortRequest(opts: {
  target: PocketApp
  decl: PortDecl
  payload: PortPayload
  timeoutMs?: number
  /** The caller shows the answer itself, so no host "view" chrome on success. */
  quietSuccess?: boolean
}): Promise<PortPayload> {
  const { target, decl, payload } = opts
  const successNotice = (opened: boolean) => {
    if (!opts.quietSuccess) noticeFor(target, decl, 'success', opened)
  }
  const portId = decl.id
  const timeoutMs = clampTimeout(opts.timeoutMs)
  const packageKey = target.packageKey?.trim() || ''
  const live =
    getLiveFrame(target.id) ??
    (packageKey ? findLiveFrameByPackageKey(packageKey) : null)
  try {
    if (live?.handledPorts.has(portId)) {
      const result = await runLiveRequest({
        frameAppId: live.appId,
        portId,
        payload,
        timeoutMs,
      })
      validatePortPayload(decl, result)
      successNotice(true)
      return result
    }
    const full = await loadTargetApp(target)
    const handlerPath = decl.handler
    const source = handlerPath ? full.files?.[handlerPath] : ''
    if (!handlerPath || typeof source !== 'string' || !source.trim()) {
      throw new Error('未处理')
    }
    const bytes = new TextEncoder().encode(source).length
    if (bytes > HANDLER_SOURCE_MAX_BYTES) {
      throw new Error(
        `处理脚本过大（${bytes} 字节，上限 ${HANDLER_SOURCE_MAX_BYTES}）`,
      )
    }
    const result = await runHandlerSandbox({
      appId: target.id,
      handlerSource: source,
      payload,
      timeoutMs,
    })
    validatePortPayload(decl, result)
    successNotice(Boolean(live))
    return result
  } catch (err) {
    noticeFor(target, decl, 'error')
    throw err
  }
}

export function resetPortRequestForTests(): void {
  for (const pending of pendingLive.values()) clearTimeout(pending.timer)
  pendingLive.clear()
}
