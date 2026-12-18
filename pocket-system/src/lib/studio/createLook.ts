import type { CreatePlan } from './createPlan.ts'

export type CreateLookKind = 'plan' | 'preview'

export type CreateLookButtonState = {
  visible: boolean
  disabled: boolean
  primary: CreateLookKind
  showChevron: boolean
  pressed: boolean
  unread: boolean
}

let look: CreateLookKind = 'preview'
const listeners = new Set<() => void>()

function notify(): void {
  for (const fn of listeners) fn()
}

export function createLook(): CreateLookKind {
  return look
}

export function setCreateLook(next: CreateLookKind): void {
  if (look === next) return
  look = next
  notify()
}

export function subscribeCreateLook(fn: () => void): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function resetCreateLookForTests(): void {
  look = 'preview'
  listeners.clear()
}

/** Switch apps. Call without notify during render; flush listeners after layout. */
export function resetCreateLookOnAppChange(opts?: { notify?: boolean }): void {
  look = 'preview'
  if (opts?.notify) notify()
}

export function resolveCreateLookButton(input: {
  plan?: CreatePlan | null
  hasPreview: boolean
  overlayOpen: boolean
  look: CreateLookKind
}): CreateLookButtonState {
  void input.plan
  if (!input.hasPreview) {
    return {
      visible: false,
      disabled: true,
      primary: 'preview',
      showChevron: false,
      pressed: false,
      unread: false,
    }
  }
  return {
    visible: true,
    disabled: false,
    primary: 'preview',
    showChevron: false,
    pressed: input.overlayOpen,
    unread: false,
  }
}
