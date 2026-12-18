import {
  ensureHostPermission,
  type HostPermissionStatus,
} from '../../../src/lib/hostPermissions.ts'
import type {
  DiscoverBleEnsureResult,
  DiscoverBleGuide,
  ReplicaStatus,
} from '../../../src/lib/replicaBridge.ts'

export type { DiscoverBleEnsureResult, DiscoverBleGuide }

/**
 * Tap「蓝牙」→ ensure nearby-device BLE permission, then set transport.
 * unsupported (no permission bridge) still sets; denied/prompt do not set.
 */
export async function ensureDiscoverBleTransport(opts: {
  ensurePermission?: (
    group: 'bluetooth',
  ) => Promise<HostPermissionStatus>
  setBle: () => ReplicaStatus | Promise<ReplicaStatus>
}): Promise<DiscoverBleEnsureResult> {
  const ensure = opts.ensurePermission ?? ensureHostPermission
  const perm = await ensure('bluetooth')
  if (perm !== 'unsupported' && perm !== 'granted') {
    return {
      ok: false,
      guide: { kind: 'permission', denied: perm === 'denied' },
    }
  }
  const status = await opts.setBle()
  if (status.bleAdapterEnabled === false) {
    return { ok: true, status, guide: { kind: 'adapter' } }
  }
  return { ok: true, status, guide: null }
}
