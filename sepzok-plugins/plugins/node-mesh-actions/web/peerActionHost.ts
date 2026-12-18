/**
 * Receive peer /v1/replica/action into the local quickAction / port mailbox.
 * Native injects window.__sepzokPeerAction(packageKey, action, payload).
 */
import { listApps } from '../../../src/lib/db.ts'
import { setPendingQuickAction } from '../../../src/lib/quickActions.ts'
import { setPendingDelivery } from '../../../src/lib/scene/delivery.ts'
import { offerPortHostNotice } from '../../../src/lib/scene/portHostNotice.ts'
import type { PortPayload } from '../../../src/lib/scene/types.ts'

declare global {
  interface Window {
    __sepzokPeerAction?: (
      packageKey: string,
      action: string,
      payload?: unknown,
    ) => void
  }
}

export function installPeerActionHost(): () => void {
  if (typeof window === 'undefined') return () => {}
  const prev = window.__sepzokPeerAction
  const handler = (packageKey: string, action: string, payload?: unknown) => {
    void handlePeerAction(packageKey, action, payload)
  }
  window.__sepzokPeerAction = handler
  return () => {
    if (window.__sepzokPeerAction === handler) {
      window.__sepzokPeerAction = prev
    }
  }
}

async function handlePeerAction(
  packageKey: string,
  action: string,
  payload?: unknown,
): Promise<void> {
  const pk = String(packageKey || '').trim()
  const act = String(action || '').trim()
  if (!pk || !act) return
  const apps = await listApps()
  const app = apps.find(
    (a) => (a.packageKey || '').trim() === pk || a.id === pk,
  )
  if (!app) return
  const qa = (app.quickActions ?? []).find((q) => q.id === act)
  if (qa) {
    const args =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : undefined
    setPendingQuickAction(
      app.id,
      args ? { id: act, arguments: args } : { id: act },
    )
    offerPortHostNotice({
      kind: 'success',
      targetAppId: app.id,
      appName: app.name,
    })
    return
  }
  const port = (app.ports ?? []).find(
    (p) => p.direction === 'input' && p.id === act,
  )
  if (!port) return
  const body =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : { type: 'text', text: String(payload ?? '') }
  const portPayload = (
    body.type ? body : { type: 'text', text: JSON.stringify(body) }
  ) as PortPayload
  setPendingDelivery({
    targetAppId: app.id,
    packageKey: pk,
    portId: port.id,
    payload: portPayload,
  })
  offerPortHostNotice({
    kind: 'success',
    targetAppId: app.id,
    appName: app.name,
  })
}
