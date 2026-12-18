/** Host-level help overlay open / settings jump. */

import type { SettingsPage } from '../../../../src/lib/settingsNav.ts'
import { peelHelpView, type ResolvedHelpView } from '../../../../src/lib/help/catalog.ts'

type SettingsOpener = (page: SettingsPage) => void

let settingsOpener: SettingsOpener | null = null

export type HelpDocsState = { open: boolean; view: ResolvedHelpView }

const HELP_CLOSED: HelpDocsState = { open: false, view: { page: 'help' } }
let helpState: HelpDocsState = HELP_CLOSED
const helpListeners = new Set<() => void>()

function setHelpState(next: HelpDocsState): void {
  helpState = next
  for (const fn of helpListeners) fn()
}

export function getHelpDocsState(): HelpDocsState {
  return helpState
}

export function subscribeHelpDocs(fn: () => void): () => void {
  helpListeners.add(fn)
  return () => {
    helpListeners.delete(fn)
  }
}

/** Open usage docs in the help overlay. */
export function openHelpDocs(view?: ResolvedHelpView): void {
  setHelpState({ open: true, view: view ?? { page: 'help' } })
}

export function setHelpDocsView(view: ResolvedHelpView): void {
  setHelpState({ open: true, view })
}

export function closeHelpDocs(): void {
  if (!helpState.open) return
  setHelpState(HELP_CLOSED)
}

/** Peel one level of help; returns false when already at the index. */
export function backHelpDocs(): boolean {
  if (!helpState.open) return false
  const next = peelHelpView(helpState.view)
  if (!next) return false
  setHelpState({ open: true, view: next })
  return true
}

export function bindHelpSettingsOpener(handler: SettingsOpener): () => void {
  settingsOpener = handler
  return () => {
    if (settingsOpener === handler) settingsOpener = null
  }
}

/** Open a settings page through the opener SettingsView bound. */
export function openBoundSettingsPage(page: SettingsPage): void {
  if (!settingsOpener) {
    throw new Error('settings opener is not bound')
  }
  settingsOpener(page)
}

/**
 * Jump from a help article to a settings page.
 * Settings already open → SettingsView opener (must be bound).
 * Otherwise → caller's navigateView path.
 */
export function openHelpLinkedSettings(
  page: SettingsPage,
  input: {
    settingsOpen: boolean
    openAway: (page: SettingsPage) => void
  },
): void {
  if (input.settingsOpen) {
    if (!settingsOpener) {
      throw new Error('help: settings opener missing while settings is open')
    }
    settingsOpener(page)
    return
  }
  input.openAway(page)
}

export function resetHelpDocsHostForTests(): void {
  settingsOpener = null
  helpState = HELP_CLOSED
}
