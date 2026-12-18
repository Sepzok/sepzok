/**
 * Settings visibility for the online connection page.
 * 「我的服务」is retired; the page stays only when BYOK offline is offered.
 */

import { isByokShippingAllowed } from './byokUi.ts'

/** Settings → 线上服务连接. Visible when the offline profile remains. */
export function onlineConnectionSettingsVisible(): boolean {
  return isByokShippingAllowed()
}
