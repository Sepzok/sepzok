/**
 * Scene wire readiness vs host plugin desired set (Phase G).
 */
import type { PocketApp } from '../../types.ts'
import type { HostRuntimeInput } from '../capability/context.ts'
import { computeLightAppBlockingReason } from '../capability/lightAppBlocking.ts'
import type { GatewayGrantConfig } from '../capability/lightAppBlocking.ts'
import { computeDesiredHostPlugins } from '../capability/reconcile.ts'
import { portsCompatible } from './payloads.ts'
import { satisfiesVersionRange } from './semver.ts'
import type { PocketScene, SceneWire } from './types.ts'

export type SceneWireBlockingReason =
  | { kind: 'app_missing'; packageKey: string }
  | { kind: 'version_mismatch'; packageKey: string; required: string; actual: string }
  | { kind: 'ports_incompatible'; from: string; to: string }
  | { kind: 'port_missing'; packageKey: string; portId: string }
  | { kind: 'app_blocked'; appId: string; detail: string }
  | { kind: 'host_space_missing'; space: string }

export type SceneWireStatus = {
  wire: SceneWire
  ready: boolean
  reason?: SceneWireBlockingReason
}

export function findAppByPackageKey(
  apps: PocketApp[],
  packageKey: string,
): PocketApp | undefined {
  return apps.find((a) => a.packageKey === packageKey && !a.archivedAt)
}

function portDecl(
  app: PocketApp | undefined,
  portId: string,
) {
  return app?.ports?.find((p) => p.id === portId)
}

function dependSatisfied(
  scene: PocketScene,
  app: PocketApp | undefined,
  packageKey: string,
): SceneWireBlockingReason | null {
  const dep = scene.depends.find((d) => d.packageKey === packageKey)
  if (!dep) return null
  if (!app?.packageVersion) {
    return {
      kind: 'version_mismatch',
      packageKey,
      required: dep.versionRange,
      actual: 'unknown',
    }
  }
  if (!satisfiesVersionRange(app.packageVersion, dep.versionRange)) {
    return {
      kind: 'version_mismatch',
      packageKey,
      required: dep.versionRange,
      actual: app.packageVersion,
    }
  }
  return null
}

export function evaluateSceneWire(
  wire: SceneWire,
  scene: PocketScene,
  apps: PocketApp[],
  input: HostRuntimeInput,
  gateway?: GatewayGrantConfig | null,
): SceneWireStatus {
  const fromApp = findAppByPackageKey(apps, wire.from.packageKey)
  const toApp = findAppByPackageKey(apps, wire.to.packageKey)
  if (!fromApp) {
    return {
      wire,
      ready: false,
      reason: { kind: 'app_missing', packageKey: wire.from.packageKey },
    }
  }
  if (!toApp) {
    return {
      wire,
      ready: false,
      reason: { kind: 'app_missing', packageKey: wire.to.packageKey },
    }
  }

  const fromVer = dependSatisfied(scene, fromApp, wire.from.packageKey)
  if (fromVer) return { wire, ready: false, reason: fromVer }
  const toVer = dependSatisfied(scene, toApp, wire.to.packageKey)
  if (toVer) return { wire, ready: false, reason: toVer }

  const fromPort = portDecl(fromApp, wire.from.portId)
  const toPort = portDecl(toApp, wire.to.portId)
  if (!fromPort) {
    return {
      wire,
      ready: false,
      reason: {
        kind: 'port_missing',
        packageKey: wire.from.packageKey,
        portId: wire.from.portId,
      },
    }
  }
  if (!toPort) {
    return {
      wire,
      ready: false,
      reason: {
        kind: 'port_missing',
        packageKey: wire.to.packageKey,
        portId: wire.to.portId,
      },
    }
  }
  if (!portsCompatible(fromPort, toPort)) {
    return {
      wire,
      ready: false,
      reason: {
        kind: 'ports_incompatible',
        from: `${wire.from.packageKey}.${wire.from.portId}`,
        to: `${wire.to.packageKey}.${wire.to.portId}`,
      },
    }
  }

  const desired = computeDesiredHostPlugins(input)
  for (const app of [fromApp, toApp]) {
    const block = computeLightAppBlockingReason(app, input, desired, gateway)
    if (block) {
      const detail =
        block.kind === 'missing_grant'
          ? block.connectionId
          : block.kind === 'missing_host_plugin'
            ? block.pluginId
            : block.kind
      return {
        wire,
        ready: false,
        reason: { kind: 'app_blocked', appId: app.id, detail },
      }
    }
  }

  return { wire, ready: true }
}

export function computeSceneDesired(
  scene: PocketScene,
  apps: PocketApp[],
  input: HostRuntimeInput,
  gateway?: GatewayGrantConfig | null,
): {
  wires: SceneWireStatus[]
  readyCount: number
  blockedCount: number
} {
  const wires = scene.wires.map((wire) =>
    evaluateSceneWire(wire, scene, apps, input, gateway),
  )
  const readyCount = wires.filter((w) => w.ready).length
  return {
    wires,
    readyCount,
    blockedCount: wires.length - readyCount,
  }
}

/** Wires touching an app by packageKey (for library detail). */
export function wiresForAppPackage(
  scene: PocketScene | null | undefined,
  packageKey: string | undefined,
): SceneWire[] {
  if (!scene || !packageKey) return []
  return scene.wires.filter(
    (w) => w.from.packageKey === packageKey || w.to.packageKey === packageKey,
  )
}
