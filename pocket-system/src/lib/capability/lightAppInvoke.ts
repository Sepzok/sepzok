/**
 * Installed light apps as host capabilities (Studio Agent + companion).
 * Catalog comes from library meta — not RunView `app:{id}` plugins, not MCP.
 * Invoke writes pending. Quick actions then open the app. Ports stay put and
 * let the host offer a view notice. Does not wait for ack.
 * An input port with a `handler` answers instead: the host runs the handler
 * and invoke returns its payload (kind 'result').
 */
import { isHomeApp } from '../homes.ts'
import { isArchived } from '../libraryOrg.ts'
import {
  setPendingQuickAction,
  type PendingQuickAction,
} from '../quickActions.ts'
import {
  sanitizeInvokePayload,
  sanitizeInvokeValue,
} from '../invokePayloadSanitize.ts'
import { setPendingDelivery } from '../scene/delivery.ts'
import { offerPortHostNotice } from '../scene/portHostNotice.ts'
import { validatePortPayload } from '../scene/payloads.ts'
import type { PortDecl, PortPayload } from '../scene/types.ts'
import type { AppQuickAction, PocketApp } from '../../types.ts'
import type { GatewayCapability } from '../gateway/types.ts'
import { LightAppInvokeError } from './lightAppInvokeError.ts'

export const LIGHT_APP_CAPABILITY_TYPE = 'light-app'
export const LIGHT_APP_PKG_PREFIX = 'pkg:'
export const LIGHT_APP_ID_PREFIX = 'light:'
export const LIGHT_APP_PORT_PREFIX = 'port:'

const QUICK_ACTION_INPUT_SCHEMA = {
  type: 'object',
  properties: { text: { type: 'string' } },
  additionalProperties: true,
} as const

export type LightAppInvokeOk =
  | {
      ok: true
      kind: 'opened'
      appId: string
      name: string
    }
  | {
      ok: true
      kind: 'result'
      appId: string
      name: string
      /** What the callee's handler returned, e.g. { type:'data', json }. */
      result: PortPayload
    }
  | {
      ok: true
      kind: 'peer'
      appId: string
      name: string
      state: string
      receipt?: unknown
      envId: string
    }

export type LightAppRouteKind = 'quickAction' | 'port'

export type ResolvedLightAppRoute = {
  app: PocketApp
  connectionId: string
  name: string
  kind: LightAppRouteKind
  action?: AppQuickAction
  port?: PortDecl
}

let listAppsImpl: (() => Promise<PocketApp[]>) | null = null
let getAppImpl: ((id: string) => Promise<PocketApp | null | undefined>) | null =
  null
let openAppImpl: ((appId: string) => void) | null = null

export function setLightAppListApps(
  fn: (() => Promise<PocketApp[]>) | null,
): void {
  listAppsImpl = fn
}

export function setLightAppGetApp(
  fn: ((id: string) => Promise<PocketApp | null | undefined>) | null,
): void {
  getAppImpl = fn
}

export function setLightAppOpenApp(fn: ((appId: string) => void) | null): void {
  openAppImpl = fn
}

/** Open an installed light app through the same sink RunView / companion use. */
export function openInstalledLightApp(appId: string): void {
  const id = String(appId || '').trim()
  if (!id) {
    throw new LightAppInvokeError({
      code: 'bad_id',
      connectionId: '',
      name: '',
      message: '缺少应用 id',
    })
  }
  if (!openAppImpl) {
    throw new LightAppInvokeError({
      code: 'no_open',
      connectionId: `${LIGHT_APP_ID_PREFIX}${id}`,
      name: '',
      message: '宿主未注册打开应用回调',
    })
  }
  openAppImpl(id)
}

export function resetLightAppInvokeForTests(): void {
  listAppsImpl = null
  getAppImpl = null
  openAppImpl = null
}

export function isLightAppConnectionId(id: string): boolean {
  return (
    id.startsWith(LIGHT_APP_PKG_PREFIX) || id.startsWith(LIGHT_APP_ID_PREFIX)
  )
}

export function isLightAppCapabilityRequest(req: {
  connectionId?: string | null
}): boolean {
  return isLightAppConnectionId((req.connectionId || '').trim())
}

export function appRequestsLightAppCapability(
  requests: readonly { connectionId?: string | null }[] | null | undefined,
): boolean {
  return (requests ?? []).some(isLightAppCapabilityRequest)
}

export function lightAppConnectionId(app: Pick<PocketApp, 'id' | 'packageKey'>): string {
  const key = typeof app.packageKey === 'string' ? app.packageKey.trim() : ''
  return key ? `${LIGHT_APP_PKG_PREFIX}${key}` : `${LIGHT_APP_ID_PREFIX}${app.id}`
}

function inputPorts(app: PocketApp): PortDecl[] {
  return (app.ports ?? []).filter((port) => port.direction === 'input')
}

export function isLightAppCapabilitySource(app: PocketApp): boolean {
  if (isArchived(app) || isHomeApp(app)) return false
  return Boolean(app.quickActions?.length || inputPorts(app).length)
}

export function portRouteName(app: PocketApp, portId: string): string {
  const qaIds = new Set((app.quickActions ?? []).map((row) => row.id))
  return qaIds.has(portId) ? `${LIGHT_APP_PORT_PREFIX}${portId}` : portId
}

function schemaForPort(decl: PortDecl): Record<string, unknown> {
  switch (decl.payloadType) {
    case 'text':
      return {
        type: 'object',
        properties: { text: { type: 'string' } },
        required: ['text'],
      }
    case 'url':
      return {
        type: 'object',
        properties: { url: { type: 'string' }, title: { type: 'string' } },
        required: ['url'],
      }
    case 'image':
      return {
        type: 'object',
        properties: {
          dataUrl: { type: 'string' },
          mimeType: { type: 'string' },
        },
        required: ['dataUrl', 'mimeType'],
      }
    case 'sharePayload':
      return {
        type: 'object',
        properties: {
          mimeType: { type: 'string' },
          text: { type: 'string' },
          url: { type: 'string' },
        },
        required: ['mimeType'],
      }
    case 'periodRef':
      return {
        type: 'object',
        properties: {
          periodId: { type: 'string' },
          label: { type: 'string' },
        },
        required: ['periodId'],
      }
    case 'data':
      return {
        type: 'object',
        properties: {
          mimeType: { type: 'string' },
          json: { type: 'object' },
        },
        required: ['json'],
      }
    default:
      return { type: 'object', additionalProperties: true }
  }
}

function pickAppForConnection(
  apps: readonly PocketApp[],
  connectionId: string,
): PocketApp | null {
  const eligible = apps.filter(isLightAppCapabilitySource)
  return matchAppForConnection(eligible, connectionId)
}

/** Library row for this pkg:/light: id, even when it currently has no actions. */
export function matchAppForConnection(
  apps: readonly PocketApp[],
  connectionId: string,
): PocketApp | null {
  let best: PocketApp | null = null
  for (const app of apps) {
    if (isArchived(app) || isHomeApp(app)) continue
    if (lightAppConnectionId(app) !== connectionId) continue
    if (!best || app.updatedAt > best.updatedAt) best = app
  }
  if (best) return best
  if (connectionId.startsWith(LIGHT_APP_ID_PREFIX)) {
    const id = connectionId.slice(LIGHT_APP_ID_PREFIX.length).trim()
    if (!id || id.includes('::')) return null
    return (
      apps.find((row) => row.id === id && !isArchived(row) && !isHomeApp(row)) ??
      null
    )
  }
  return null
}

function routesForApp(app: PocketApp): GatewayCapability[] {
  const connectionId = lightAppConnectionId(app)
  const routes: GatewayCapability[] = []
  for (const qa of app.quickActions ?? []) {
    routes.push({
      connectionId,
      connectionLabel: app.name,
      name: qa.id,
      type: LIGHT_APP_CAPABILITY_TYPE,
      readOnly: false,
      confirmRequired: false,
      description: qa.description || qa.label,
      inputSchema: QUICK_ACTION_INPUT_SCHEMA,
    })
  }
  for (const port of inputPorts(app)) {
    routes.push({
      connectionId,
      connectionLabel: app.name,
      name: portRouteName(app, port.id),
      type: LIGHT_APP_CAPABILITY_TYPE,
      readOnly: false,
      confirmRequired: false,
      description: port.label || port.id,
      inputSchema: schemaForPort(port),
      ...(port.handler ? { returnsResult: true } : {}),
    })
  }
  return routes
}

/** Scan library meta. Apps without quickActions or input ports are omitted. */
export function listLightAppCapabilities(
  apps: readonly PocketApp[],
): GatewayCapability[] {
  const byConnection = new Map<string, PocketApp>()
  for (const app of apps) {
    if (!isLightAppCapabilitySource(app)) continue
    const id = lightAppConnectionId(app)
    const prev = byConnection.get(id)
    if (!prev || app.updatedAt > prev.updatedAt) byConnection.set(id, app)
  }
  const out: GatewayCapability[] = []
  for (const app of byConnection.values()) {
    out.push(...routesForApp(app))
  }
  return out
}

export async function loadLightAppCapabilities(): Promise<GatewayCapability[]> {
  const apps = await loadApps()
  return listLightAppCapabilities(apps)
}

/** The library rows the host sees (tests stub it through setLightAppListApps). */
export function listLightAppLibrary(): Promise<readonly PocketApp[]> {
  return loadApps()
}

async function loadApps(apps?: readonly PocketApp[]): Promise<readonly PocketApp[]> {
  if (apps) return apps
  if (listAppsImpl) return listAppsImpl()
  const { listApps } = await import('../db.ts')
  return listApps()
}

async function loadLightAppByConnectionId(
  connectionId: string,
  listed: readonly PocketApp[],
): Promise<PocketApp | null> {
  if (!isLightAppConnectionId(connectionId)) return null
  const fromListed = matchAppForConnection(listed, connectionId)
  if (fromListed && isLightAppCapabilitySource(fromListed)) return fromListed
  const id =
    fromListed?.id ||
    (connectionId.startsWith(LIGHT_APP_ID_PREFIX)
      ? connectionId.slice(LIGHT_APP_ID_PREFIX.length).trim()
      : '')
  if (!id || id.includes('::')) return fromListed
  if (getAppImpl) {
    const hit = await getAppImpl(id)
    return hit ?? fromListed ?? null
  }
  // Tests that only stub listApps, and omitted the id, must not hit the tree.
  // A listed stub without quickActions/ports is not enough — read the document.
  if (listAppsImpl && !fromListed) return null
  const { getApp } = await import('../db.ts')
  return (await getApp(id)) ?? fromListed ?? null
}

async function diagnoseUnresolvedInvoke(
  apps: readonly PocketApp[],
  connectionId: string,
  name: string,
): Promise<LightAppInvokeError> {
  const extra = await loadLightAppByConnectionId(connectionId, apps)
  const found = extra ?? matchAppForConnection(apps, connectionId)
  if (found) {
    return new LightAppInvokeError({
      code: 'no_route',
      connectionId,
      name,
      calleeAppId: found.id,
      calleeName: found.name,
      message: `未找到轻应用能力：${connectionId}.${name}`,
    })
  }
  return peerNotInstalledError(connectionId, name)
}

function peerNotInstalledError(
  connectionId: string,
  name: string,
): LightAppInvokeError {
  return new LightAppInvokeError({
    code: 'not_installed',
    connectionId,
    name,
    message: `对方应用未安装：${connectionId}`,
  })
}

/**
 * The callee is resolved by connection id from the live library at call time,
 * so install order and later deletion both just change this answer. Call it
 * before any grant prompt: asking to share with an app that is not there is noise.
 */
export function assertLightAppPeerInstalled(
  apps: readonly PocketApp[],
  connectionId: string,
  name: string,
): void {
  if (!matchAppForConnection(apps, connectionId)) {
    throw peerNotInstalledError(connectionId, name)
  }
}

export async function resolveLiveLightAppCapability(
  apps: readonly PocketApp[],
  connectionId: string,
  name: string,
): Promise<ResolvedLightAppRoute | null> {
  const listed = resolveLightAppCapability(apps, connectionId, name)
  if (listed) return listed
  const extra = await loadLightAppByConnectionId(connectionId, apps)
  if (!extra) return null
  return resolveLightAppCapability([extra], connectionId, name)
}

export async function loadLightAppApps(): Promise<readonly PocketApp[]> {
  return loadApps()
}

export function resolveLightAppCapability(
  apps: readonly PocketApp[],
  connectionId: string,
  name: string,
): ResolvedLightAppRoute | null {
  if (!isLightAppConnectionId(connectionId)) return null
  const app = pickAppForConnection(apps, connectionId)
  if (!app) return null
  const raw = name.trim()
  if (!raw) return null
  if (raw.startsWith(LIGHT_APP_PORT_PREFIX)) {
    const portId = raw.slice(LIGHT_APP_PORT_PREFIX.length)
    const port = inputPorts(app).find((row) => row.id === portId)
    if (!port) return null
    return {
      app,
      connectionId,
      name: raw,
      kind: 'port',
      port,
    }
  }
  const action = (app.quickActions ?? []).find((row) => row.id === raw)
  if (action) {
    return {
      app,
      connectionId,
      name: raw,
      kind: 'quickAction',
      action,
    }
  }
  const port = inputPorts(app).find((row) => row.id === raw)
  if (port) {
    return {
      app,
      connectionId,
      name: portRouteName(app, port.id),
      kind: 'port',
      port,
    }
  }
  return null
}

function asObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  return raw as Record<string, unknown>
}

/** Keys on sepzok.capability.invoke's third argument, not the action payload. */
const INVOKE_ENVELOPE_KEYS = new Set(['arguments', 'query', 'body', 'headers'])

/**
 * Light-app consume() wants { text }. Apps copy the gateway envelope
 * `{ arguments: { text } }` / `{ body: { text } }` — unwrap that once.
 */
function unwrapInvokeEnvelope(raw: unknown): Record<string, unknown> {
  const rec = asObject(raw)
  if (typeof rec.text === 'string') return rec
  const nestedArgs = rec.arguments
  if (nestedArgs && typeof nestedArgs === 'object' && !Array.isArray(nestedArgs)) {
    return nestedArgs as Record<string, unknown>
  }
  const nestedBody = rec.body
  if (nestedBody && typeof nestedBody === 'object' && !Array.isArray(nestedBody)) {
    const extra = Object.keys(rec).some((key) => !INVOKE_ENVELOPE_KEYS.has(key))
    if (!extra) return nestedBody as Record<string, unknown>
  }
  return rec
}

function quickActionPendingFromArgs(
  id: string,
  raw: unknown,
): PendingQuickAction {
  const rec = sanitizeInvokePayload(unwrapInvokeEnvelope(raw))
  return Object.keys(rec).length ? { id, arguments: rec } : { id }
}

function argumentsToPortPayload(decl: PortDecl, raw: unknown): PortPayload {
  const rec = sanitizeInvokePayload(unwrapInvokeEnvelope(raw))
  if (rec.type === decl.payloadType) {
    validatePortPayload(decl, rec as unknown as PortPayload)
    return rec as unknown as PortPayload
  }
  if (decl.payloadType === 'text') {
    const text =
      typeof rec.text === 'string'
        ? rec.text
        : typeof raw === 'string'
          ? String(sanitizeInvokeValue(raw) ?? '')
          : Object.keys(rec).length
            ? JSON.stringify(rec)
            : ''
    const payload: PortPayload = { type: 'text', text }
    validatePortPayload(decl, payload)
    return payload
  }
  if (decl.payloadType === 'url') {
    const url = typeof rec.url === 'string' ? rec.url : ''
    const payload: PortPayload = {
      type: 'url',
      url,
      ...(typeof rec.title === 'string' ? { title: rec.title } : {}),
    }
    validatePortPayload(decl, payload)
    return payload
  }
  if (decl.payloadType === 'data') {
    const json =
      rec.json && typeof rec.json === 'object' && !Array.isArray(rec.json)
        ? (rec.json as Record<string, unknown>)
        : rec
    const mimeType =
      typeof rec.mimeType === 'string' && rec.mimeType.trim()
        ? rec.mimeType
        : decl.mimeType || 'application/json'
    const payload: PortPayload = { type: 'data', mimeType, json }
    validatePortPayload(decl, payload)
    return payload
  }
  throw new Error(`端口 ${decl.id} 需要完整 ${decl.payloadType} 载荷`)
}

export async function invokeLightAppCapability(input: {
  apps?: readonly PocketApp[]
  connectionId?: string
  appId?: string
  name: string
  arguments?: unknown
  openApp?: (appId: string) => void
  /** Cross-env route; default local. peer/cloud never fall back to local same package_key. */
  envId?: string
}): Promise<LightAppInvokeOk> {
  const envId = (input.envId || 'local').trim() || 'local'
  if (envId !== 'local') {
    const { invokeInEnvironment } = await import('../environment/invoke.ts')
    const packageKey =
      input.connectionId?.replace(/^pkg:/, '').trim() ||
      input.appId?.trim() ||
      ''
    const result = await invokeInEnvironment({
      envId,
      packageKey,
      actionOrPortId: input.name,
      payload: input.arguments,
      apps: input.apps,
    })
    if ('kind' in result && result.kind === 'peer') {
      return {
        ok: true,
        kind: 'peer',
        appId: packageKey,
        name: input.name,
        state: result.state,
        receipt: result.receipt,
        envId: result.envId,
      }
    }
    return result as LightAppInvokeOk
  }
  const apps = await loadApps(input.apps)
  let connectionId = input.connectionId?.trim() || ''
  if (!connectionId && input.appId) {
    const found = apps.find((row) => row.id === input.appId)
    if (!found) {
      throw new LightAppInvokeError({
        code: 'not_found',
        connectionId: '',
        name: input.name,
        message: `未找到应用：${input.appId}`,
      })
    }
    connectionId = lightAppConnectionId(found)
  }
  if (!isLightAppConnectionId(connectionId)) {
    throw new LightAppInvokeError({
      code: 'bad_id',
      connectionId,
      name: input.name,
      message: '轻应用能力 id 须为 pkg: 或 light:',
    })
  }
  const resolved = await resolveLiveLightAppCapability(
    apps,
    connectionId,
    input.name,
  )
  if (!resolved) {
    throw await diagnoseUnresolvedInvoke(apps, connectionId, input.name)
  }

  if (resolved.kind === 'quickAction' && resolved.action) {
    // Cross-app invoke: leave the caller put; host notice + View opens.
    // Home / library taps still open via App openApp + setPendingQuickAction.
    setPendingQuickAction(
      resolved.app.id,
      quickActionPendingFromArgs(resolved.action.id, input.arguments),
    )
    offerPortHostNotice({
      kind: 'success',
      targetAppId: resolved.app.id,
      appName: resolved.app.name,
    })
    return {
      ok: true,
      kind: 'opened',
      appId: resolved.app.id,
      name: resolved.name,
    }
  }

  if (resolved.kind === 'port' && resolved.port) {
    let payload: PortPayload
    try {
      payload = argumentsToPortPayload(resolved.port, input.arguments)
    } catch (err) {
      throw new LightAppInvokeError({
        code: 'bad_payload',
        connectionId,
        name: input.name,
        calleeAppId: resolved.app.id,
        calleeName: resolved.app.name,
        message: err instanceof Error ? err.message : String(err ?? ''),
      })
    }
    if (resolved.port.handler) {
      // The callee answers: run its handler now and hand the payload back.
      const { answerPortRequest } = await import('../scene/portRequest.ts')
      try {
        const result = await answerPortRequest({
          target: resolved.app,
          decl: resolved.port,
          payload,
          quietSuccess: true,
        })
        return {
          ok: true,
          kind: 'result',
          appId: resolved.app.id,
          name: resolved.name,
          result,
        }
      } catch (err) {
        throw new LightAppInvokeError({
          code: 'no_answer',
          connectionId,
          name: input.name,
          calleeAppId: resolved.app.id,
          calleeName: resolved.app.name,
          message: err instanceof Error ? err.message : String(err ?? ''),
        })
      }
    }
    setPendingDelivery({
      targetAppId: resolved.app.id,
      packageKey: resolved.app.packageKey || '',
      portId: resolved.port.id,
      payload,
    })
    offerPortHostNotice({
      kind: 'success',
      targetAppId: resolved.app.id,
      appName: resolved.app.name,
      hostNotice: resolved.port.hostNotice,
    })
    return {
      ok: true,
      kind: 'opened',
      appId: resolved.app.id,
      name: resolved.name,
    }
  }

  throw await diagnoseUnresolvedInvoke(apps, connectionId, input.name)
}
