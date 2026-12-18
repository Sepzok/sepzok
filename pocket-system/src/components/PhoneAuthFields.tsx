import { useEffect, useState } from 'react'
import { Button } from './Button'
import { TextInput } from './Field'
import { FormFieldGroup, FormFieldRow } from './FormFieldGroup'
import { SmsSendAction } from './SmsSendAction'
import { SmsSendHint } from './SmsSendHint'
import { getLastPhone } from '../lib/cloud/prefs'
import {
  INVITE_CODE_MAX_LEN,
  normalizeInviteCodeInput,
  phoneAuthCanSubmit,
  phoneAuthVisibleFields,
} from '../lib/cloud/phoneAuthFields'
import { usePhoneSmsSend } from '../lib/cloud/usePhoneSmsSend'
import { useT } from '../lib/i18n/react'

export function PhoneAuthFields({
  busy,
  hideSubmit = false,
  submitDisabled = false,
  requiresInvite,
  requiresSms,
  onSubmit,
  onSendCode,
  onSendError,
  onBindSubmit,
  gatedSmsSend,
}: {
  busy?: boolean
  hideSubmit?: boolean
  submitDisabled?: boolean
  requiresInvite: boolean
  requiresSms: boolean
  onSubmit: (input: {
    phone: string
    inviteCode?: string
    smsCode?: string
  }) => void
  onSendCode?: (phone: string) => void | Promise<void>
  onSendError?: (msg: string) => void
  onBindSubmit?: (bind: { canSubmit: boolean; submit: () => void }) => void
  /** When set, the send-code click goes through here first (legal consent gate). */
  gatedSmsSend?: (action: () => void) => void
}) {
  const t = useT()
  const [phone, setPhone] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [smsCode, setSmsCode] = useState('')
  const smsSend = usePhoneSmsSend(onSendCode, onSendError)

  useEffect(() => {
    const last = getLastPhone()
    if (last) setPhone(last)
  }, [])

  const fields = phoneAuthVisibleFields({ requiresInvite, requiresSms })
  const canSubmit = phoneAuthCanSubmit({
    phone,
    inviteCode,
    smsCode,
    requiresInvite,
    requiresSms,
  })

  const submit = () =>
    onSubmit({
      phone: phone.trim(),
      inviteCode: inviteCode.trim() || undefined,
      smsCode: smsCode.trim() || undefined,
    })

  useEffect(() => {
    onBindSubmit?.({ canSubmit, submit })
  }, [canSubmit, phone, inviteCode, smsCode, onBindSubmit, onSubmit])

  return (
    <>
      <FormFieldGroup>
        <FormFieldRow label={t('chrome.inviteGate.phoneLabel')}>
          <TextInput
            inputMode="tel"
            autoComplete="tel"
            placeholder={t('chrome.inviteGate.phonePlaceholder')}
            value={phone}
            disabled={busy}
            onChange={(e) => setPhone(e.target.value)}
          />
        </FormFieldRow>
        {fields.showInvite ? (
          <FormFieldRow label={t('chrome.inviteGate.codeLabel')}>
            <TextInput
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              maxLength={INVITE_CODE_MAX_LEN}
              placeholder={t('chrome.inviteGate.codePlaceholder')}
              value={inviteCode}
              disabled={busy}
              onChange={(e) =>
                setInviteCode(normalizeInviteCodeInput(e.target.value))
              }
            />
          </FormFieldRow>
        ) : null}
        {fields.showSms ? (
          <FormFieldRow
            label={t('chrome.inviteGate.smsLabel')}
            trailing={
              fields.showSendSms ? (
                <SmsSendAction
                  label={smsSend.label}
                  sending={smsSend.sendBusy}
                  disabled={
                    busy ||
                    smsSend.sendBusy ||
                    smsSend.cooldown > 0 ||
                    !phone.trim()
                  }
                  onClick={() => {
                    const target = phone.trim()
                    if (gatedSmsSend) {
                      gatedSmsSend(() => void smsSend.send(target))
                      return
                    }
                    void smsSend.send(target)
                  }}
                />
              ) : undefined
            }
          >
            <TextInput
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={t('chrome.inviteGate.smsPlaceholder')}
              value={smsCode}
              disabled={busy}
              onChange={(e) => setSmsCode(e.target.value)}
            />
          </FormFieldRow>
        ) : null}
      </FormFieldGroup>
      <SmsSendHint sendError={smsSend.sendError} sendOk={smsSend.sendOk} />
      {hideSubmit ? null : (
        <div className="settings-auth-footer">
          <Button
            variant="primary"
            disabled={!canSubmit || submitDisabled}
            loading={busy}
            onClick={submit}
          >
            {t('settings.cloud.account.login')}
          </Button>
        </div>
      )}
    </>
  )
}
