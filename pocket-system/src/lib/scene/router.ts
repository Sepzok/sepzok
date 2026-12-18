import type { PocketApp } from '../../types'
import { hasAnyEnabledLightAppGrant } from '../capability/lightAppGrants'
import { LIGHT_APP_PKG_PREFIX } from '../capability/lightAppInvoke'
import { listApps } from '../db'
import { getActiveSceneId } from './activeScene'
import {
  clearPortSnapshot,
  getPortSnapshot,
  setPendingDelivery,
  setPortSnapshot,
  stageEmitPayload,
  takeStaging,
} from './delivery'
import { fanoutPortUpdate } from './liveFrames.ts'
import { offerPortHostNotice } from './portHostNotice.ts'
import { portsCompatible, validatePortPayload } from './payloads'
import { getScene } from './sceneDb'
import { satisfiesVersionRange } from './semver'
import type {
  PocketScene,
  PortCandidate,
  PortDecl,
  PortEmitResult,
  PortPayload,
  PortSnapshot,
  SceneWire,
} from './types'

export type OpenAppFn = (appId: string) => void

let openAppFn: OpenAppFn | null = null

type RouterTestHooks = {
  apps?: PocketApp[] | null
  scene?: PocketScene | null
}

let testHooks: RouterTestHooks | null = null

/** Host app registers navigation used after deliver. */
export function setPortRouterOpenApp(fn: OpenAppFn | null): void {
  openAppFn = fn
}

export function openPortRouterApp(appId: string): void {
  if (!openAppFn) throw new Error('宿主未注册打开应用回调（setPortRouterOpenApp）')
  openAppFn(appId)
}

export function setPortRouterTestHooks(hooks: RouterTestHooks | null): void {
  testHooks = hooks
}

function findPort(app: PocketApp, portId: string): PortDecl | undefined {
  return app.ports?.find((p) => p.id === portId)
}

export function listAppsWithPackageKey(apps: PocketApp[]): PocketApp[] {
  return apps.filter(
    (a) =>
      a.role !== 'home' &&
      typeof a.packageKey === 'string' &&
      a.packageKey.trim() &&
      a.packageVersion,
  )
}

export function findAppsByPackageKey(
  apps: PocketApp[],
  packageKey: string,
  versionRange = '*',
): PocketApp[] {
  return listAppsWithPackageKey(apps).filter(
    (a) =>
      a.packageKey === packageKey &&
      satisfiesVersionRange(a.packageVersion || '0.0.0', versionRange),
  )
}

export function listCompatibleInputs(
  apps: PocketApp[],
  outputDecl: PortDecl,
): PortCandidate[] {
  const out: PortCandidate[] = []
  for (const app of listAppsWithPackageKey(apps)) {
    for (const port of app.ports || []) {
      if (!portsCompatible(outputDecl, port)) continue
      out.push({
        appId: app.id,
        name: app.name,
        packageKey: app.packageKey!,
        portId: port.id,
        label: port.label || `${app.name} · ${port.id}`,
      })
    }
  }
  return out
}

function matchingWire(
  scene: PocketScene,
  fromPackageKey: string,
  outputPortId: string,
): SceneWire | null {
  const matches = scene.wires.filter(
    (w) =>
      w.from.packageKey === fromPackageKey && w.from.portId === outputPortId,
  )
  if (matches.length > 1) {
    throw new Error(
      `场景「${scene.name}」中 output ${fromPackageKey}/${outputPortId} 有多条 wire（MVP 仅允许一条）`,
    )
  }
  return matches[0] || null
}

export async function loadPortRouterApps(): Promise<PocketApp[]> {
  if (testHooks?.apps) return testHooks.apps
  return listApps()
}

export function peekPortRouterApps(): PocketApp[] | null {
  return testHooks?.apps ?? null
}

export async function resolvePortRouterScene(): Promise<PocketScene | null> {
  if (testHooks && 'scene' in testHooks) return testHooks.scene ?? null
  const id = getActiveSceneId()
  if (!id) return null
  return (await getScene(id)) || null
}

async function loadApps(): Promise<PocketApp[]> {
  return loadPortRouterApps()
}

async function resolveActiveScene(): Promise<PocketScene | null> {
  return resolvePortRouterScene()
}

/**
 * Deliver payload to an input port: validate, queue pending, optionally open.
 */
export async function deliverToInput(opts: {
  targetApp: PocketApp
  portId: string
  payload: PortPayload
  open?: boolean
}): Promise<{ appId: string; portId: string }> {
  const decl = findPort(opts.targetApp, opts.portId)
  if (!decl || decl.direction !== 'input') {
    throw new Error(`应用 ${opts.targetApp.name} 无输入端口 ${opts.portId}`)
  }
  validatePortPayload(decl, opts.payload)
  if (!opts.targetApp.packageKey) {
    throw new Error(`应用 ${opts.targetApp.name} 缺少 packageKey`)
  }
  setPendingDelivery({
    targetAppId: opts.targetApp.id,
    packageKey: opts.targetApp.packageKey,
    portId: opts.portId,
    payload: opts.payload,
  })
  fanoutPortUpdate({
    packageKey: opts.targetApp.packageKey,
    portId: opts.portId,
    payload: opts.payload,
    updatedAt: Date.now(),
  })
  const shouldOpen = opts.open === true
  if (shouldOpen) {
    if (!openAppFn) {
      throw new Error('宿主未注册打开应用回调（setPortRouterOpenApp）')
    }
    openAppFn(opts.targetApp.id)
  } else {
    offerPortHostNotice({
      kind: 'success',
      targetAppId: opts.targetApp.id,
      appName: opts.targetApp.name,
      hostNotice: decl.hostNotice,
      opened: false,
    })
  }
  return { appId: opts.targetApp.id, portId: opts.portId }
}

export type PortEmitOptions = {
  preferredPackageKey?: string
  open?: boolean
}

/**
 * Handle emit from a running app. Auto-deliver only via active scene wire;
 * otherwise return picker candidates (payload staged).
 */
export async function handlePortEmit(
  sourceAppId: string,
  portId: string,
  payload: PortPayload,
  options?: PortEmitOptions,
): Promise<PortEmitResult> {
  const open = options?.open === true
  const preferredPackageKey = options?.preferredPackageKey
  const apps = await loadApps()
  const source = apps.find((a) => a.id === sourceAppId)
  if (!source) throw new Error('找不到发出端口的应用')
  if (!source.packageKey) {
    throw new Error('当前应用未声明 packageKey，无法 emit')
  }
  const outDecl = findPort(source, portId)
  if (!outDecl || outDecl.direction !== 'output') {
    throw new Error(`无输出端口 ${portId}`)
  }
  validatePortPayload(outDecl, payload)

  const scene = await resolveActiveScene()
  if (scene) {
    const wire = matchingWire(scene, source.packageKey, portId)
    if (wire) {
      const targets = findAppsByPackageKey(
        apps,
        wire.to.packageKey,
        scene.depends.find((d) => d.packageKey === wire.to.packageKey)
          ?.versionRange || '*',
      )
      if (!targets.length) {
        throw new Error(
          `场景 wire 目标未安装或版本不符：${wire.to.packageKey}`,
        )
      }
      const target = targets[0]
      const toDecl = findPort(target, wire.to.portId)
      if (!toDecl) {
        throw new Error(
          `目标 ${wire.to.packageKey} 缺少端口 ${wire.to.portId}`,
        )
      }
      if (!portsCompatible(outDecl, toDecl)) {
        throw new Error(
          `wire 类型不兼容：${source.packageKey}/${portId} → ${wire.to.packageKey}/${wire.to.portId}`,
        )
      }
      const r = await deliverToInput({
        targetApp: target,
        portId: wire.to.portId,
        payload,
        open,
      })
      return { kind: 'wired', ...r }
    }
  }

  let candidates = listCompatibleInputs(apps, outDecl)
  if (preferredPackageKey) {
    const preferred = candidates.filter(
      (c) => c.packageKey === preferredPackageKey,
    )
    if (!preferred.length) {
      throw new Error(`没有匹配 ${preferredPackageKey} 的接收端口`)
    }
    candidates = preferred
  }
  if (!candidates.length) {
    throw new Error(`没有兼容的输入端口可接收 ${outDecl.payloadType}`)
  }
  if (candidates.length === 1) {
    const c = candidates[0]
    const target = apps.find((a) => a.id === c.appId)!
    const r = await deliverToInput({
      targetApp: target,
      portId: c.portId,
      payload,
      open,
    })
    return { kind: 'delivered', ...r }
  }

  if (!open) {
    throw new Error('多个接收方时请指定 preferredPackageKey')
  }

  const stagingId = stageEmitPayload(portId, payload, source.packageKey)
  return { kind: 'picker', candidates, deliveryId: stagingId }
}

export async function completePortPicker(
  stagingId: string,
  appId: string,
  portId: string,
): Promise<{ appId: string; portId: string }> {
  const staged = takeStaging(stagingId)
  if (!staged) throw new Error('投递已过期，请重新操作')
  const apps = await loadApps()
  const target = apps.find((a) => a.id === appId)
  if (!target) throw new Error('目标应用不存在')
  return deliverToInput({
    targetApp: target,
    portId,
    payload: staged.payload,
    open: false,
  })
}

/** Route OS share into apps that declare input from:os-share (or legacy acceptShare). */
export function listOsSharePortCandidates(
  apps: PocketApp[],
  mimeType: string,
): PortCandidate[] {
  const out: PortCandidate[] = []
  for (const app of listAppsWithPackageKey(apps)) {
    for (const port of app.ports || []) {
      if (port.direction !== 'input' || port.from !== 'os-share') continue
      if (port.payloadType !== 'sharePayload') continue
      out.push({
        appId: app.id,
        name: app.name,
        packageKey: app.packageKey!,
        portId: port.id,
        label: port.label || `${app.name} · ${port.id}`,
      })
    }
  }
  // Prefer packageKey apps; legacy acceptShare still handled by shareTarget separately
  void mimeType
  return out
}

export async function deliverOsShareToPort(
  appId: string,
  portId: string,
  payload: PortPayload,
): Promise<void> {
  const apps = await loadApps()
  const target = apps.find((a) => a.id === appId)
  if (!target) throw new Error('目标应用不存在')
  await deliverToInput({ targetApp: target, portId, payload, open: true })
}

export async function handlePortPublish(
  sourceAppId: string,
  portId: string,
  payload: PortPayload,
): Promise<{ packageKey: string; portId: string }> {
  const apps = await loadApps()
  const source = apps.find((a) => a.id === sourceAppId)
  if (!source) throw new Error('找不到发布快照的应用')
  if (!source.packageKey) {
    throw new Error('当前应用未声明 packageKey，无法 publish')
  }
  const outDecl = findPort(source, portId)
  if (!outDecl || outDecl.direction !== 'output') {
    throw new Error(`无输出端口 ${portId}`)
  }
  validatePortPayload(outDecl, payload)
  setPortSnapshot({
    packageKey: source.packageKey,
    portId,
    payload,
  })
  fanoutPortUpdate({
    packageKey: source.packageKey,
    portId,
    payload,
    updatedAt: Date.now(),
  })
  return { packageKey: source.packageKey, portId }
}

export async function handlePortUnpublish(
  sourceAppId: string,
  portId: string,
): Promise<{ ok: boolean }> {
  const apps = await loadApps()
  const source = apps.find((a) => a.id === sourceAppId)
  if (!source) throw new Error('找不到取消发布的应用')
  if (!source.packageKey) {
    throw new Error('当前应用未声明 packageKey，无法 unpublish')
  }
  const outDecl = findPort(source, portId)
  if (!outDecl || outDecl.direction !== 'output') {
    throw new Error(`无输出端口 ${portId}`)
  }
  return { ok: clearPortSnapshot(source.packageKey, portId) }
}

export function canPullPortSnapshot(opts: {
  caller: PocketApp
  packageKey: string
  portId: string
  scene: PocketScene | null
}): boolean {
  const callerKey = opts.caller.packageKey?.trim()
  if (
    opts.scene &&
    callerKey &&
    opts.scene.wires.some(
      (w) =>
        w.from.packageKey === opts.packageKey &&
        w.from.portId === opts.portId &&
        w.to.packageKey === callerKey,
    )
  ) {
    return true
  }
  return hasAnyEnabledLightAppGrant(
    `app:${opts.caller.id}`,
    `${LIGHT_APP_PKG_PREFIX}${opts.packageKey}`,
  )
}

export async function handlePortPull(
  callerAppId: string,
  packageKey: string,
  portId: string,
): Promise<{
  packageKey: string
  portId: string
  payload: PortPayload
  updatedAt: number
} | null> {
  const key = packageKey.trim()
  const port = portId.trim()
  if (!key || !port) throw new Error('pull 需要 packageKey 与 portId')
  const apps = await loadApps()
  const caller = apps.find((a) => a.id === callerAppId)
  if (!caller) throw new Error('找不到拉取快照的应用')
  const scene = await resolveActiveScene()
  if (!canPullPortSnapshot({ caller, packageKey: key, portId: port, scene })) {
    throw new Error(`无权读取 ${key}/${port}`)
  }
  const snap: PortSnapshot | null = getPortSnapshot(key, port)
  if (snap) {
    return {
      packageKey: snap.packageKey,
      portId: snap.portId,
      payload: snap.payload,
      updatedAt: snap.updatedAt,
    }
  }
  if (findAppsByPackageKey(apps, key).length) return null
  throw new Error(`未安装 ${key}`)
}
