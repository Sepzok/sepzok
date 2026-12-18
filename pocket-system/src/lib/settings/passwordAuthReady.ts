/** Client-side gates before email/password login or register. */

export type PasswordAuthReadyMessages = {
  needEmail: string
  needPassword: string
  passwordTooShort: string
  needAge16: string
  needEmailCode: string
}

export type PasswordAuthReadyInput = {
  email: string
  password: string
  emailCode?: string
  mode: 'login' | 'register'
  showAgeGate: boolean
  age16: boolean
  /** Official Supabase email path: OTP required for login and register. */
  requiresEmailCode?: boolean
  messages: PasswordAuthReadyMessages
}

export type EmailAuthPasswordPane = 'signIn' | 'register' | 'forgot'

/**
 * Official email OTP sign-in must not show a password field.
 * Password stays on register (and forgot uses its own panel).
 * Non-OTP email login (selfhost) still shows password on sign-in.
 */
export function emailAuthShowsPasswordField(input: {
  requiresEmailCode: boolean
  pane: EmailAuthPasswordPane
}): boolean {
  if (!input.requiresEmailCode) return true
  return input.pane === 'register'
}

/** First blocking reason, or null when the form may submit. */
export function passwordAuthBlockReason(
  input: PasswordAuthReadyInput,
): string | null {
  if (!input.email.trim()) return input.messages.needEmail
  if (input.requiresEmailCode && !input.emailCode?.trim()) {
    return input.messages.needEmailCode
  }
  const passwordRequired =
    input.mode === 'register' || input.requiresEmailCode !== true
  if (passwordRequired && !input.password) return input.messages.needPassword
  if (input.mode === 'register' && input.password.length < 8) {
    return input.messages.passwordTooShort
  }
  if (input.showAgeGate && !input.age16) return input.messages.needAge16
  return null
}
