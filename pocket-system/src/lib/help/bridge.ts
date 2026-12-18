type HelpOpenModule = {
  openHelpDocs: (view?: import('./catalog.ts').ResolvedHelpView) => void
  setHelpDocsView: (view: import('./catalog.ts').ResolvedHelpView) => void
  closeHelpDocs: () => void
  backHelpDocs: () => boolean
  getHelpDocsState: () => import('./open.ts').HelpDocsState
  subscribeHelpDocs: (fn: () => void) => () => void
  bindHelpSettingsOpener: (
    handler: (page: import('../settingsNav.ts').SettingsPage) => void,
  ) => () => void
  openBoundSettingsPage: (page: import('../settingsNav.ts').SettingsPage) => void
  openHelpLinkedSettings: (
    page: import('../settingsNav.ts').SettingsPage,
    input: {
      settingsOpen: boolean
      openAway: (page: import('../settingsNav.ts').SettingsPage) => void
    },
  ) => void
  resetHelpDocsHostForTests: () => void
}

let openApi: HelpOpenModule | null = null

export function registerHelpDocsOpenApi(api: HelpOpenModule): void {
  openApi = api
}

export function getHelpDocsOpenApi(): HelpOpenModule | null {
  return openApi
}

export function resetHelpDocsBridgeForTests(): void {
  openApi = null
}