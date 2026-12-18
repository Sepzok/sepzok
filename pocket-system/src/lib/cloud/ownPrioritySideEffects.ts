import { adoptOwnAiIfOfficialUnavailable } from '../llm/officialCatalog.ts'
import { loadSettings, saveSettings } from '../settings.ts'
import { setByokUiEnabled } from './byokUi.ts'

/** Own-first: show bring-your-own AI, and move leftover official bindings onto a saved key. */
export function applyOwnPrioritySideEffects(): void {
  setByokUiEnabled(true)
  const current = loadSettings()
  const next = adoptOwnAiIfOfficialUnavailable(current, {
    officialAvailable: false,
  })
  if (next !== current) saveSettings(next)
}
