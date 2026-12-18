/** Help overlay control — implementation is registered by the help-docs plugin. */

import type { SettingsPage } from '../settingsNav.ts'
import type { ResolvedHelpView } from './catalog.ts'
import { getHelpDocsOpenApi } from './bridge.ts'
import { isHelpDocsPluginActive } from './active.ts'

type SettingsOpener = (page: SettingsPage) => void

export type HelpDocsState = { open: boolean; view: ResolvedHelpView }

function requireOpenApi() {
  const api = getHelpDocsOpenApi()
  if (!api) {
    throw new Error('帮助文档插件未注册')
  }
  return api
}

export function getHelpDocsState(): HelpDocsState {
  if (!isHelpDocsPluginActive()) {
    return { open: false, view: { page: 'help' } }
  }
  return requireOpenApi().getHelpDocsState()
}

export function subscribeHelpDocs(fn: () => void): () => void {
  if (!isHelpDocsPluginActive()) return () => {}
  return requireOpenApi().subscribeHelpDocs(fn)
}

export function openHelpDocs(view?: ResolvedHelpView): void {
  if (!isHelpDocsPluginActive()) return
  requireOpenApi().openHelpDocs(view)
}

export function setHelpDocsView(view: ResolvedHelpView): void {
  if (!isHelpDocsPluginActive()) return
  requireOpenApi().setHelpDocsView(view)
}

export function closeHelpDocs(): void {
  if (!isHelpDocsPluginActive()) return
  requireOpenApi().closeHelpDocs()
}

export function backHelpDocs(): boolean {
  if (!isHelpDocsPluginActive()) return false
  return requireOpenApi().backHelpDocs()
}

export function bindHelpSettingsOpener(handler: SettingsOpener): () => void {
  if (!isHelpDocsPluginActive()) {
    return () => {}
  }
  return requireOpenApi().bindHelpSettingsOpener(handler)
}

export function openBoundSettingsPage(page: SettingsPage): void {
  requireOpenApi().openBoundSettingsPage(page)
}

export function openHelpLinkedSettings(
  page: SettingsPage,
  input: {
    settingsOpen: boolean
    openAway: (page: SettingsPage) => void
  },
): void {
  if (!isHelpDocsPluginActive()) {
    input.openAway(page)
    return
  }
  requireOpenApi().openHelpLinkedSettings(page, input)
}

export function resetHelpDocsHostForTests(): void {
  getHelpDocsOpenApi()?.resetHelpDocsHostForTests()
}