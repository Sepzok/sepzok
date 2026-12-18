export type CreateNote = {
  text: string
  at: number
}

export const CREATE_FILL_ITERATE_INSTRUCTION_ZH = '请据此继续修改应用'
export const CREATE_FILL_ITERATE_INSTRUCTION_EN =
  'Continue modifying the app based on what you have'

const CREATE_PLAN_SUBMIT_MARKER = '用户改了这版要有的清单'
const CREATE_PLAN_START_MARKER = '按这份计划开始做'
const CREATE_NOTES_FOLLOW_UP_MARKER = '请按这些意见改'

/** Agent-only prefix for post-first-version composer edits (UI shows plain text). */
export function wrapCreateFillIterateAgentPrompt(
  display: string,
  locale: 'zh-CN' | 'en',
): string {
  const trimmed = display.trim()
  if (!trimmed) return display
  const prefix =
    locale === 'en'
      ? `${CREATE_FILL_ITERATE_INSTRUCTION_EN}, not as a brand-new request. `
      : `${CREATE_FILL_ITERATE_INSTRUCTION_ZH}，不要当作全新需求。`
  return `${prefix}${trimmed}`
}

export function shouldWrapCreateFillIterateAgentPrompt(opts: {
  agentUserPrompt: string
  createPlanConfirmed: boolean
  hasShippedFiles: boolean
  attachGuide: boolean
  skipUserMessage?: boolean
}): boolean {
  if (opts.skipUserMessage || opts.attachGuide) return false
  if (!opts.createPlanConfirmed || !opts.hasShippedFiles) return false
  const text = opts.agentUserPrompt.trim()
  if (!text) return false
  if (text.includes(CREATE_FILL_ITERATE_INSTRUCTION_ZH)) return false
  if (text.includes(CREATE_FILL_ITERATE_INSTRUCTION_EN)) return false
  if (text.includes(CREATE_NOTES_FOLLOW_UP_MARKER)) return false
  if (text.includes(CREATE_PLAN_START_MARKER)) return false
  if (text.includes(CREATE_PLAN_SUBMIT_MARKER)) return false
  return true
}

export function enqueueCreateNote(
  notes: CreateNote[],
  text: string,
): CreateNote[] {
  const next = text.trim()
  if (!next) return notes
  return [...notes, { text: next, at: Date.now() }]
}

export function formatCreateNotesFollowUp(notes: CreateNote[]): string | null {
  const lines = notes.map((row) => row.text.trim()).filter(Boolean)
  if (!lines.length) return null
  return `请按这些意见改：\n${lines.join('\n')}`
}

export function takeCreateNotesFollowUp(notes: CreateNote[]): {
  followUp: string | null
  remaining: CreateNote[]
} {
  return {
    followUp: formatCreateNotesFollowUp(notes),
    remaining: [],
  }
}

/** Composer follow-ups use the shared busy redirect. Never queue a side note. */
export function shouldEnqueueCreateComposerNote(_opts: {
  busy: boolean
  emptyCreate: boolean
  draft: string
  hasLiveAsk: boolean
}): boolean {
  return false
}

/** Drop/focus while a hard-fork ask is up: keep the note, do not start a new run. */
export function shouldHoldCreateNoteFlush(opts: {
  busy: boolean
  awaitingUser: boolean
}): boolean {
  return opts.busy || opts.awaitingUser
}

/**
 * Follow-up after a create round. Skip while a blocking ask is still open
 * (hard-fork not answered yet), a redirect is already queued, or the user
 * pressed stop on this round.
 */
export function shouldFlushCreateNotesAfterRun(opts: {
  hasQueuedRedirect: boolean
  pausedForAsk: boolean
  userStopped?: boolean
}): boolean {
  return !opts.hasQueuedRedirect && !opts.pausedForAsk && !opts.userStopped
}
