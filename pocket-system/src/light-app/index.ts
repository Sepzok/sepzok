import { afterCompanionBoot } from '../lib/studio/companionBoot.ts'
import { addStudioPlugin } from '../lib/studio/studioPluginHost.ts'
import { activateLightApp, attachLightApp, deactivateLightApp } from './activate.tsx'

/** Only export. Pages stay inside the package. */
export function registerStudioPlugin(): void {
  addStudioPlugin({
    id: 'light-app',
    attach(host) {
      return attachLightApp(host)
    },
    activate(host) {
      return afterCompanionBoot(() => {
        const name = host.getApp().name?.trim()
        activateLightApp(host, name || '轻应用')
      })
    },
    deactivate() {
      deactivateLightApp()
    },
  })
}
