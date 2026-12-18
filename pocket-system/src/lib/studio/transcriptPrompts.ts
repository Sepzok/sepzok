import type {
  ChatMessage,
  ChatMessageAction,
  ChatPromptPurpose,
} from '../../types.ts'

export const PROMPT_ACTION_GOT_IT = 'got_it'
export const PROMPT_ACTION_PIN_ADD = 'pin_add'
export const PROMPT_ACTION_PIN_LATER = 'pin_later'
export const PROMPT_ACTION_PACK_APK = 'pack_apk'
export const PROMPT_ACTION_LOGIN = 'login'
export const PROMPT_ACTION_OPEN_IDEA = 'open_idea'

/** Guest / unsigned: sign in before generation. */
export function studioLoginPromptFields(
  body: string,
  loginLabel: string,
): {
  content: string
  kind: 'prompt'
  promptPurpose: 'setup'
  actions: ChatMessageAction[]
} {
  return {
    content: body.trim(),
    kind: 'prompt',
    promptPurpose: 'setup',
    actions: [
      { id: PROMPT_ACTION_LOGIN, label: loginLabel, variant: 'primary' },
    ],
  }
}

export function hasOpenPrompt(
  messages: ChatMessage[],
  purpose: ChatPromptPurpose,
): boolean {
  return messages.some(
    (m) =>
      m.kind === 'prompt' &&
      m.promptPurpose === purpose &&
      !m.actionTaken,
  )
}

/** Latest unanswered prompt that still has buttons. */
export function latestOpenPrompt(messages: ChatMessage[]): ChatMessage | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m.kind === 'prompt' && m.actions?.length && !m.actionTaken) return m
  }
  return null
}

export function latestOpenPromptFor(
  messages: ChatMessage[],
  purpose: ChatPromptPurpose,
): ChatMessage | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (
      m.kind === 'prompt' &&
      m.promptPurpose === purpose &&
      m.actions?.length &&
      !m.actionTaken
    ) {
      return m
    }
  }
  return null
}

export function hasPrompt(
  messages: ChatMessage[],
  purpose: ChatPromptPurpose,
): boolean {
  return messages.some(
    (m) => m.kind === 'prompt' && m.promptPurpose === purpose,
  )
}

export function firstSuccessPinPromptFields(
  body: string,
  addLabel: string,
  laterLabel: string,
): {
  content: string
  kind: 'prompt'
  promptPurpose: 'pin'
  actions: ChatMessageAction[]
} {
  return firstSuccessNextStepPromptFields({
    body,
    addLabel,
    laterLabel,
  })
}

export function firstSuccessNextStepPromptFields(opts: {
  body: string
  addLabel?: string
  packLabel?: string
  laterLabel: string
}): {
  content: string
  kind: 'prompt'
  promptPurpose: 'pin'
  actions: ChatMessageAction[]
} {
  const actions: ChatMessageAction[] = []
  if (opts.addLabel) {
    actions.push({
      id: PROMPT_ACTION_PIN_ADD,
      label: opts.addLabel,
      variant: 'primary',
    })
  }
  if (opts.packLabel) {
    actions.push({
      id: PROMPT_ACTION_PACK_APK,
      label: opts.packLabel,
      variant: opts.addLabel ? 'ghost' : 'primary',
    })
  }
  actions.push({
    id: PROMPT_ACTION_PIN_LATER,
    label: opts.laterLabel,
    variant: 'ghost',
  })
  return {
    content: opts.body.trim(),
    kind: 'prompt',
    promptPurpose: 'pin',
    actions,
  }
}
