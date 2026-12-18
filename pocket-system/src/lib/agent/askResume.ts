/** Build the next user turn after answering an ask_user / pendingAsk. */

export type AskPurpose = 'feedback' | 'choice' | 'plan'
export type AskChipId = 'accept' | 'resume' | 'focus_composer'

export type LiveAnswer = {
  question: string
  answer: string
  options?: string[]
}

export type AskChip = {
  id: AskChipId
  label: string
}

export interface PendingAsk {
  question: string
  options?: string[]
  purpose?: AskPurpose
  /** Host accept-chip label at ask time; typed exact match → local accept. */
  acceptLabel?: string
  /** Host continue-edit chip label; typed exact match → focus composer. */
  continueEditLabel?: string
  /** First-create layout preview; accept resumes fill instead of ending. */
  layoutAsk?: boolean
  askedAt?: number
  /** Catalog action ids, same order as options. Chip taps emit these. */
  optionActions?: string[]
}

export type AskAnswerPlan =
  | { action: 'accept_local' }
  | { action: 'focus_composer' }
  | { action: 'resume'; prompt: string }

/**
 * Explicit purpose wins. Options without purpose stay choice.
 * Do not infer feedback from mutated + preview.
 */
export function resolveAskPurpose(input: {
  purpose?: unknown
  mutatedThisRun: boolean
  previewReady: boolean
  hasOptions?: boolean
}): AskPurpose {
  if (
    input.purpose === 'feedback' ||
    input.purpose === 'choice' ||
    input.purpose === 'plan'
  ) {
    return input.purpose
  }
  return 'choice'
}

/** Feedback chips are host-owned; choice chips are the agent's options. */
export function resolveAskChips(
  ask: Pick<PendingAsk, 'purpose' | 'options'>,
  labels: { accept: string; continueEdit: string },
): AskChip[] {
  if (ask.purpose === 'feedback') {
    return [
      { id: 'accept', label: labels.accept },
      { id: 'focus_composer', label: labels.continueEdit },
    ]
  }
  return (ask.options ?? []).map((label) => ({ id: 'resume' as const, label }))
}

/**
 * Chip / free-text answer after ask_user.
 * Accept via accept chip id or typed text equal to acceptLabel.
 * Focus composer via focus_composer chip or typed text equal to continueEditLabel.
 */
export async function planAskAnswer(
  ask: PendingAsk,
  answer: string,
  opts?: {
    chipId?: AskChipId
    layoutAsk?: boolean
  },
): Promise<AskAnswerPlan> {
  if (opts?.chipId === 'accept' && ask.purpose === 'feedback') {
    return { action: 'accept_local' }
  }
  const a = answer.trim()
  if (opts?.chipId === 'resume') {
    return {
      action: 'resume',
      prompt: buildAskResumePrompt(ask, a),
    }
  }
  if (
    ask.purpose === 'feedback' &&
    ask.acceptLabel &&
    a === ask.acceptLabel.trim()
  ) {
    return { action: 'accept_local' }
  }
  if (
    ask.purpose === 'feedback' &&
    ask.continueEditLabel &&
    a === ask.continueEditLabel.trim()
  ) {
    return { action: 'focus_composer' }
  }
  return {
    action: 'resume',
    prompt: buildAskResumePrompt(ask, a),
  }
}

/**
 * Resume prompt for Studio: bind answer to the original question and
 * continue the prior task (not a brand-new request).
 */
export function buildAskResumePrompt(
  _ask: PendingAsk,
  answer: string,
): string {
  return answer.trim()
}

/** Same-run inject: user answered a non-blocking plan ask. */
export function buildLiveAskInjectPrompt(
  _ask: Pick<PendingAsk, 'question' | 'options'>,
  answer: string,
): string {
  return answer.trim()
}

export function formatLiveAnswersUserContent(answers: LiveAnswer[]): string {
  return answers
    .map((row) => row.answer.trim())
    .filter(Boolean)
    .join('\n')
}

/** Same-run inject: user message for answered plan asks, or null. */
export function pulledLiveAnswersUserMessage(
  workspace: { liveAsk: { question: string } | null },
  pullLiveAnswers?: () => LiveAnswer[],
): { role: 'user'; content: string } | null {
  const queuedAnswers = pullLiveAnswers?.() ?? []
  if (!queuedAnswers.length) return null
  if (
    workspace.liveAsk &&
    queuedAnswers.some((row) => row.question === workspace.liveAsk?.question)
  ) {
    workspace.liveAsk = null
  }
  return {
    role: 'user',
    content: formatLiveAnswersUserContent(queuedAnswers),
  }
}

/** unanswered plan ask → pendingAsk after cap / incomplete (not after finish / blocking ask). */
export function shouldPromoteUnansweredLiveAsk(input: {
  finishedViaFinish: boolean
  awaitingUser: boolean
  endReason: 'finished' | 'awaiting_user' | 'effort_cap' | 'incomplete'
}): boolean {
  if (input.finishedViaFinish || input.awaitingUser) return false
  if (input.endReason === 'finished' || input.endReason === 'awaiting_user') {
    return false
  }
  return input.endReason === 'effort_cap' || input.endReason === 'incomplete'
}
