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
  cloudChangePhone,
  cloudResetPassword,
  cloudSendChangePhoneCode,
  cloudSendResetCode,
} from '../../lib/cloud/index.ts'
import type { CloudAccount } from '../../lib/cloud/types.ts'
import { formatUnknownError } from '../../lib/cloud/commercial-core.ts'
import { usePhoneSmsSend } from '../../lib/cloud/usePhoneSmsSend'
import { useT } from '../../lib/i18n/react'

export function maskCnPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  const local =
    digits.startsWith('86') && digits.length === 13 ? digits.slice(2) : digits
  if (local.length !== 11) return phone
  return `${local.slice(0, 3)}****${local.slice(7)}`
}

export function AccountPhoneSecurity({
  identityRow,
  phone,
  smsEnabled,
  onChanged,
  onMessage,
  onError,
}: {
  identityRow: ReactNode
  phone: string
  /** Deployment SMS switch. The server answers reset/change with sms_disabled when off. */
  smsEnabled: boolean
  onChanged: (user: CloudAccount) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [mode, setMode] = useState<'menu' | 'reset' | 'change'>('menu')
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [nextPhone, setNextPhone] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const resetSms = usePhoneSmsSend(async () => {
    await cloudSendResetCode()
  }, onError)
  const changeSms = usePhoneSmsSend(async (value) => {
    await cloudSendChangePhoneCode(value)
  }, onError)

  const close = () => {
    setMode('menu')
    setCode('')
    setPassword('')
    setConfirm('')
    setNextPhone('')
    setLocalError(null)
  }

  const submitReset = async () => {
    if (password.length < 8) {
      setLocalError(t('settings.cloud.account.passwordTooShort'))
      return
    }
    if (password !== confirm) {
      setLocalError(t('settings.cloud.account.passwordMismatch'))
      return
    }
    setLocalError(null)
    setBusy(true)
    try {
      await cloudResetPassword({ code: code.trim(), password })
      onMessage?.(t('settings.cloud.account.resetOk'))
      close()
    } catch (err) {
      onError?.(formatUnknownError(err))
    } finally {
      setBusy(false)
    }
  }

  const submitChange = async () => {
    setLocalError(null)
    setBusy(true)
    try {
      const user = await cloudChangePhone({
        phone: nextPhone.trim(),
        code: code.trim(),
      })
      onChanged(user)
      onMessage?.(t('settings.cloud.account.changeOk'))
      close()
    } catch (err) {
      onError?.(formatUnknownError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {/* Rows are always present once the account has a phone, so tapping
          never lands on a row that arrives late. Forms open below the group. */}
      <SettingsGroup>
        {identityRow}
        <SettingsNavRow
          className="account-phone"
          title={t('settings.cloud.account.currentPhone')}
          detail={maskCnPhone(phone)}
          disabled={busy || !smsEnabled}
          onClick={() => setMode((m) => (m === 'change' ? 'menu' : 'change'))}
        />
        <SettingsNavRow
          title={t('settings.cloud.account.resetPassword')}
          disabled={busy || !smsEnabled}
          onClick={() => setMode((m) => (m === 'reset' ? 'menu' : 'reset'))}
        />
      </SettingsGroup>
      {mode === 'reset' ? (
        <>
          <FormFieldGroup>
            <FormFieldRow
              label={t('chrome.inviteGate.smsLabel')}
              trailing={
                <SmsSendAction
                  label={resetSms.label}
                  sending={resetSms.sendBusy}
                  disabled={busy || resetSms.sendBusy || resetSms.cooldown > 0}
                  onClick={() => {
                    void resetSms.send('account')
                  }}
                />
              }
            >
              <TextInput
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder={t('chrome.inviteGate.smsPlaceholder')}
                value={code}
                disabled={busy}
                onChange={(e) => setCode(e.target.value)}
              />
            </FormFieldRow>
          </FormFieldGroup>
          <SmsSendHint sendError={resetSms.sendError} sendOk={resetSms.sendOk} />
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
                void submitReset()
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
      {mode === 'change' ? (
        <>
          <FormFieldGroup>
            <FormFieldRow label={t('settings.cloud.account.newPhone')}>
              <TextInput
                inputMode="tel"
                autoComplete="tel"
                placeholder={t('chrome.inviteGate.phonePlaceholder')}
                value={nextPhone}
                disabled={busy}
                onChange={(e) => setNextPhone(e.target.value)}
              />
            </FormFieldRow>
            <FormFieldRow
              label={t('chrome.inviteGate.smsLabel')}
              trailing={
                <SmsSendAction
                  label={changeSms.label}
                  sending={changeSms.sendBusy}
                  disabled={
                    busy ||
                    changeSms.sendBusy ||
                    changeSms.cooldown > 0 ||
                    !nextPhone.trim()
                  }
                  onClick={() => {
                    void changeSms.send(nextPhone)
                  }}
                />
              }
            >
              <TextInput
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder={t('chrome.inviteGate.smsPlaceholder')}
                value={code}
                disabled={busy}
                onChange={(e) => setCode(e.target.value)}
              />
            </FormFieldRow>
          </FormFieldGroup>
          <SmsSendHint sendError={changeSms.sendError} sendOk={changeSms.sendOk} />
          <div className="settings-auth-footer">
            <Button
              variant="primary"
              disabled={busy || !nextPhone.trim() || !code.trim()}
              loading={busy}
              onClick={() => {
                void submitChange()
              }}
            >
              {t('settings.cloud.account.changePhone')}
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
