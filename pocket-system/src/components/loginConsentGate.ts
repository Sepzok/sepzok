/**
 * Single gate for every sign-in that needs the legal checkbox.
 * The login action runs only after acceptance is already persisted.
 */

export class LoginConsentGate {
  accepted: boolean
  phase: 'idle' | 'prompt' = 'idle'
  private pending: (() => void) | null = null

  constructor(accepted: boolean) {
    this.accepted = accepted
  }

  setAccepted(accepted: boolean): void {
    this.accepted = accepted
  }

  /** @returns ran when the action started, prompted when the dialog must open */
  request(action: () => void, required: boolean): 'ran' | 'prompted' {
    if (!required || this.accepted) {
      action()
      return 'ran'
    }
    this.pending = action
    this.phase = 'prompt'
    return 'prompted'
  }

  cancel(): void {
    this.pending = null
    this.phase = 'idle'
  }

  /** Persist acceptance first, then run the pending action exactly once. */
  agree(persist: (accepted: true) => void): void {
    const action = this.pending
    this.pending = null
    this.phase = 'idle'
    if (!action) return
    this.accepted = true
    persist(true)
    action()
  }
}

export function cueLegalConsentRow(
  row: HTMLElement | null,
  reduceMotion: boolean,
  replay = false,
): void {
  if (!row) return
  row.classList.add('is-attention')
  row.scrollIntoView({
    block: 'nearest',
    behavior: reduceMotion ? 'auto' : 'smooth',
  })
  row.querySelector<HTMLElement>('input')?.focus({ preventScroll: true })
  if (reduceMotion || !replay) return
  row.style.animation = 'none'
  row.getBoundingClientRect()
  row.style.animation = ''
}
