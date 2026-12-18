/**
 * Unsaved settings drafts: one registry, one leave gate.
 *
 * Every leave path in settings (top back, Android system back, opening another
 * settings page, switching a provider, browser back) calls `guardUnsavedLeave`
 * before it changes page. A dirty draft turns the call into a three-way prompt:
 * save then leave, leave and discard, or keep editing.
 */
import { requestHostChoice, type HostDialogChoice } from '../hostDialog.ts'
import { t } from '../i18n/runtime.ts'

export type UnsavedDraft = {
  id: string
  /** True when the draft differs from the saved value. */
  isDirty: () => boolean
  /** Persist the draft. True only after the saved value matches the draft. */
  save: () => boolean
}

const drafts = new Map<string, UnsavedDraft>()
let asking = false
let unloadListening = false

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!findUnsavedDraft()) return
  event.preventDefault()
  event.returnValue = ''
}

/** Listen for page close only while some draft is dirty. Call when dirtiness changes. */
export function notifyUnsavedDraftChanged(): void {
  if (typeof window === 'undefined') return
  const want = findUnsavedDraft() !== null
  if (want && !unloadListening) {
    window.addEventListener('beforeunload', onBeforeUnload)
    unloadListening = true
  } else if (!want && unloadListening) {
    window.removeEventListener('beforeunload', onBeforeUnload)
    unloadListening = false
  }
}

/** Register a draft owner. Returns the unregister function. */
export function registerUnsavedDraft(draft: UnsavedDraft): () => void {
  drafts.set(draft.id, draft)
  notifyUnsavedDraftChanged()
  return () => {
    if (drafts.get(draft.id) === draft) drafts.delete(draft.id)
    notifyUnsavedDraftChanged()
  }
}

export function findUnsavedDraft(): UnsavedDraft | null {
  for (const draft of drafts.values()) {
    if (draft.isDirty()) return draft
  }
  return null
}

async function askLeaveChoice(): Promise<HostDialogChoice> {
  return requestHostChoice({
    title: t('settings.leave.title'),
    body: t('settings.leave.body'),
    confirmLabel: t('settings.leave.save'),
    secondaryLabel: t('settings.leave.discard'),
    cancelLabel: t('settings.leave.stay'),
  })
}

/**
 * Gate one leave action. Returns false when nothing is unsaved (caller leaves
 * immediately). Returns true when the leave is intercepted: the prompt decides
 * whether `proceed` runs. A second leave while the prompt is open is swallowed.
 */
export function guardUnsavedLeave(
  proceed: () => void,
  ask: () => Promise<HostDialogChoice> = askLeaveChoice,
): boolean {
  const draft = findUnsavedDraft()
  if (!draft) return false
  if (asking) return true
  asking = true
  void ask().then(
    (choice) => {
      asking = false
      if (choice === 'confirm') {
        if (draft.save()) proceed()
        return
      }
      if (choice === 'secondary') proceed()
    },
    () => {
      asking = false
    },
  )
  return true
}

/** Test hook. */
export function __resetUnsavedLeaveForTests(): void {
  drafts.clear()
  asking = false
  notifyUnsavedDraftChanged()
}
