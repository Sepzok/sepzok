/**
 * Install = bind: when sepzok module is gone from a space, stop that space worker.
 * Public session-data has no product uninstall hooks; desktop polls SaaS list.
 */

import {
  listServices,
  stopServiceBySpace,
} from '../../../dsh-sepzok-saas/src/client/api.ts'

const SEPZOK_MODULE_ID = 'sepzok'
const SAAS_SPACE = 'sepzok:saas'

function resolveDataBase(): string {
  try {
    const raw = String(
      localStorage.getItem('dsh-session-view.dataBase') || '',
    ).trim()
    if (raw) return raw.replace(/\/+$/, '')
  } catch {
    /* ignore */
  }
  return 'http://127.0.0.1:4531'
}

async function spaceHasSepzok(spaceId: string): Promise<boolean> {
  const base = resolveDataBase()
  const res = await fetch(`${base}/v1/modules`, {
    headers: {
      'x-user-id': 'admin',
      'x-user-groups': 'base.group_system,base.group_user',
      'x-space-id': spaceId,
    },
  })
  if (!res.ok) return true
  const body = (await res.json().catch(() => ({}))) as {
    modules?: Array<{ id?: string; state?: string }>
  }
  const rows = Array.isArray(body.modules) ? body.modules : []
  return rows.some(
    (m) => m?.id === SEPZOK_MODULE_ID && m.state === 'installed',
  )
}

/** Stop workers whose space no longer has the sepzok module installed. */
export async function reconcileSpaceNodeWorkers(): Promise<void> {
  let services
  try {
    services = await listServices()
  } catch {
    return
  }
  for (const svc of services) {
    const spaceId = String(svc.spaceId || '').trim()
    if (!spaceId || spaceId === SAAS_SPACE) continue
    let installed = true
    try {
      installed = await spaceHasSepzok(spaceId)
    } catch {
      continue
    }
    if (installed) continue
    try {
      await stopServiceBySpace(spaceId)
    } catch {
      /* host down or already stopped */
    }
  }
}

const INTERVAL_MS = 60_000

/** Start background reconcile; returns disposer. */
export function startModuleNodeLifecycle(): () => void {
  void reconcileSpaceNodeWorkers()
  const id = window.setInterval(() => {
    void reconcileSpaceNodeWorkers()
  }, INTERVAL_MS)
  return () => window.clearInterval(id)
}
