import type { ComponentType } from 'react'
import { listContributions } from './contributions.ts'
import type { HostRuntimeInput } from './context.ts'

export type DeviceMenuRouteComponent = {
  route: string
  View: ComponentType
}

/** Applied device.menu rows that supply a view, in contribution order. */
export function deviceMenuRouteComponents(
  input: HostRuntimeInput,
): DeviceMenuRouteComponent[] {
  const routes: DeviceMenuRouteComponent[] = []
  const seen = new Set<string>()
  for (const row of listContributions('device.menu', { input })) {
    const menu = row.deviceMenu
    if (!menu?.route || !menu.View) continue
    if (seen.has(menu.route)) continue
    seen.add(menu.route)
    routes.push({ route: menu.route, View: menu.View })
  }
  return routes
}
