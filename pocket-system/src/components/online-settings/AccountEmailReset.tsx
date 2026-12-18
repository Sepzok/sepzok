import { type ReactNode, useState } from 'react'
import { Button } from '../Button'
import { TextInput } from '../Field'
import { FormFieldGroup, FormFieldRow, PasswordVisibilityToggle } from '../FormFieldGroup'
import { Notice } from '../Notice'
import { SmsSendAction } from '../SmsSendAction'
import { SmsSendHint } from '../SmsSendHint'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsNavRow } from '../SettingsNavRow'
import {
  cloudResetPasswordWithEmailOtp,
  cloudSendEmailResetCode,
} from '../../lib/cloud/index.ts'
import type { CloudAccount } from '../../lib/cloud/types.ts'
import { formatUnknownError } from '../../lib/cloud/commercial-core.ts'
import { usePhoneSmsSend } from '../../lib/cloud/usePhoneSmsSend'
import { useT } from '../../lib/i18n/react'

export function validateEmailResetForm(input: {
  email: string
  code: string
  password: string
  confirm: string
  messages: {
    needEmail: string
    needEmailCode: string
    passwordTooShort: string
    passwordMismatch: string
  }
}): string | null {
  if (!input.email.trim()) return input.messages.needEmail
  if (!input.code.trim()) return input.messages.needEmailCode
  if (input.password.length < 8) return input.messages.passwordTooShort
  if (input.password !== input.confirm) return input.messages.passwordMismatch
  return null
}

/** Signed-out forgot-password panel for intl email (cell GoTrue recovery OTP). */
export function AccountEmailForgotPanel({
  email,
  onEmailChange,
  busy,
  onBusyChange,
  gatedSend,
  onSuccess,
  onBack,
  onError,
}: {
  email: string
  onEmailChange: (value: string) => void
  busy: boolean
  onBusyChange: (busy: boolean) => void
  gatedSend: (action: () => void) => void
  onSuccess: (user: CloudAccount) => void | Promise<void>
  onBack: () => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const resetSend = usePhoneSmsSend(
    (addr) => cloudSendEmailResetCode(addr),
    onError,
  )

  const submit = async () => {
    const blocked = validateEmailResetForm({
      email,
      code,
      password,
      confirm,
      messages: {
        needEmail: t('settings.cloud.account.needEmail'),
        needEmailCode: t('settings.cloud.account.needEmailCode'),
        passwordTooShort: t('settings.cloud.account.passwordTooShort'),
        passwordMismatch: t('settings.cloud.account.passwordMismatch'),
      },
    })
    if (blocked) {
      setLocalError(blocked)
      onError?.(blocked)
      return
    }
    setLocalError(null)
    onBusyChange(true)
    try {
      const user = await cloudResetPasswordWithEmailOtp({
        email: email.trim(),
        code: code.trim(),
        password,
      })
      await onSuccess(user)
    } catch (err) {
      const msg = formatUnknownError(err)
      setLocalError(msg)
      onError?.(msg)
    } finally {
      onBusyChange(false)
    }
  }

  return (
    <>
      <FormFieldGroup hint={t('settings.cloud.account.passwordHint')}>
        <FormFieldRow label={t('settings.cloud.account.email')}>
          <TextInput
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            autoComplete="username"
            placeholder={t('settings.cloud.account.emailPlaceholder')}
            disabled={busy}
          />
        </FormFieldRow>
        <FormFieldRow
          label={t('settings.cloud.account.emailCode')}
          trailing={
            <SmsSendAction
              label={resetSend.label}
              sending={resetSend.sendBusy}
              disabled={
                busy ||
                resetSend.sendBusy ||
                resetSend.cooldown > 0 ||
                !email.trim()
              }
              onClick={() => {
                const target = email.trim()
                gatedSend(() => {
                  void resetSend.send(target)
                })
              }}
            />
          }
        >
          <TextInput
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder={t('settings.cloud.account.emailCodePlaceholder')}
            value={code}
            disabled={busy}
            onChange={(e) => setCode(e.target.value)}
          />
        </FormFieldRow>
        <FormFieldRow
          label={t('settings.cloud.account.newPassword')}
          trailing={
            <PasswordVisibilityToggle
              visible={showPassword}
              disabled={busy}
              onToggle={() => setShowPassword((v) => !v)}
            />
          }
        >
          <TextInput
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={t('settings.cloud.account.passwordPlaceholder')}
            value={password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormFieldRow>
        <FormFieldRow label={t('settings.cloud.account.confirmPassword')}>
          <TextInput
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={t('settings.cloud.account.passwordPlaceholder')}
            value={confirm}
            disabled={busy}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </FormFieldRow>
      </FormFieldGroup>
      <SmsSendHint sendError={resetSend.sendError} sendOk={resetSend.sendOk} />
      {localError ? <Notice tone="error">{localError}</Notice> : null}
      <div className="settings-auth-footer">
        <Button
          variant="primary"
          disabled={busy || !email.trim() || !code.trim() || !password || !confirm}
          loading={busy}
          onClick={() => {
            gatedSend(() => {
              void submit()
            })
          }}
        >
          {t('settings.cloud.account.resetPassword')}
        </Button>
        <button
          type="button"
          className="invite-gate-secondary"
          disabled={busy}
          onClick={onBack}
        >
          {t('settings.cloud.account.backToSignIn')}
        </button>
      </div>
    </>
  )
}

/**
 * Signed-in reset for email-factor accounts (intl). Same recovery OTP path.
 */
export function AccountEmailSecurity({
  identityRow,
  email,
  onChanged,
  onMessage,
  onError,
}: {
  identityRow: ReactNode
  email: string
  onChanged: (user: CloudAccount) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const resetSend = usePhoneSmsSend(
    () => cloudSendEmailResetCode(email),
    onError,
  )

  const close = () => {
    setOpen(false)
    setCode('')
    setPassword('')
    setConfirm('')
    setLocalError(null)
  }

  const submit = async () => {
    const blocked = validateEmailResetForm({
      email,
      code,
      password,
      confirm,
      messages: {
        needEmail: t('settings.cloud.account.needEmail'),
        needEmailCode: t('settings.cloud.account.needEmailCode'),
        passwordTooShort: t('settings.cloud.account.passwordTooShort'),
        passwordMismatch: t('settings.cloud.account.passwordMismatch'),
      },
    })
    if (blocked) {
      setLocalError(blocked)
      return
    }
    setLocalError(null)
    setBusy(true)
    try {
      const user = await cloudResetPasswordWithEmailOtp({
        email: email.trim(),
        code: code.trim(),
        password,
      })
      onChanged(user)
      onMessage?.(t('settings.cloud.account.resetOk'))
      close()
    } catch (err) {
      onError?.(formatUnknownError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SettingsGroup>
        {identityRow}
        <SettingsNavRow
          title={t('settings.cloud.account.resetPassword')}
          disabled={busy || !email.trim()}
          onClick={() => setOpen((v) => !v)}
        />
      </SettingsGroup>
      {open ? (
        <>
          <FormFieldGroup>
            <FormFieldRow
              label={t('settings.cloud.account.emailCode')}
              trailing={
                <SmsSendAction
                  label={resetSend.label}
                  sending={resetSend.sendBusy}
                  disabled={
                    busy || resetSend.sendBusy || resetSend.cooldown > 0
                  }
                  onClick={() => {
                    void resetSend.send(email)
                  }}
                />
              }
            >
              <TextInput
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder={t('settings.cloud.account.emailCodePlaceholder')}
                value={code}
                disabled={busy}
                onChange={(e) => setCode(e.target.value)}
              />
            </FormFieldRow>
          </FormFieldGroup>
          <SmsSendHint
            sendError={resetSend.sendError}
            sendOk={resetSend.sendOk}
          />
          <FormFieldGroup>
            <FormFieldRow
              label={t('settings.cloud.account.newPassword')}
              trailing={
                <PasswordVisibilityToggle
                  visible={showPassword}
                  disabled={busy}
                  onToggle={() => setShowPassword((v) => !v)}
                />
              }
            >
              <TextInput
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={t('settings.cloud.account.passwordPlaceholder')}
                value={password}
                disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
              />
            </FormFieldRow>
            <FormFieldRow label={t('settings.cloud.account.confirmPassword')}>
              <TextInput
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder={t('settings.cloud.account.passwordPlaceholder')}
                value={confirm}
                disabled={busy}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </FormFieldRow>
          </FormFieldGroup>
          <p className="settings-section-preview">
            {t('settings.cloud.account.passwordHint')}
          </p>
          {localError ? <Notice tone="error">{localError}</Notice> : null}
          <div className="settings-auth-footer">
            <Button
              variant="primary"
              disabled={busy || !code.trim() || !password || !confirm}
              loading={busy}
              onClick={() => {
                void submit()
              }}
            >
              {t('settings.cloud.account.resetPassword')}
            </Button>
            <Button disabled={busy} onClick={close}>
              {t('settings.cloud.account.backToAccount')}
            </Button>
          </div>
        </>
      ) : null}
    </>
  )
}
