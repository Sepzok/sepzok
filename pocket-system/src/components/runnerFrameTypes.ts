export interface HostBridgeHandlers {
  listApps: () => Promise<unknown>
  openApp: (id: string, actionId?: string) => Promise<unknown>
  installPreset: (presetId: string) => Promise<unknown>
  openSettings: () => Promise<unknown>
  openStudio: (target?: string) => Promise<unknown>
  openLibrary: () => Promise<unknown>
  requestAddToHomeScreen: () => Promise<unknown>
  requestPinShortcut: (appId: string) => Promise<unknown>
  getLastAppId: () => Promise<unknown>
}