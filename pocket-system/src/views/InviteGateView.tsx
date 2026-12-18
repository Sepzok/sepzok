import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { Notice } from '../components/Notice'
import { AccountCloudAvailabilityNotice } from '../components/AccountCloudAvailabilityNotice'
import { SettingsPendingRow } from '../components/SettingsPendingRow'
import { FormFieldGroup, FormFieldRow } from '../components/FormFieldGroup'
import { TextInput } from '../components/Field'
import { SmsSendAction } from '../components/SmsSendAction'
import { SmsSendHint } from '../components/SmsSendHint'
import { LanguageSwitch } from '../components/LanguageSwitch'
import { BrandLogo } from '../components/BrandLogo'
import { isCloudBuild } from '../lib/cloud'
import { LegalConsentRow } from '../components/LegalConsentRow'
import { ExperienceConsentRow } from '../components/ExperienceConsentRow'
import { LoginConsentDialog } from '../components/LoginConsentDialog'
import { LegalDocViewer } from '../components/LegalDocViewer'
import { useLoginConsentGate } from '../components/useLoginConsentGate'
import { getLastPhone } from '../lib/cloud/prefs'
import {
  INVITE_CODE_MAX_LEN,
  inviteCodeInputAcceptable,
  normalizeInviteCodeInput,
  phoneAuthCanSubmit,
  phoneAuthVisibleFields,
} from '../lib/cloud/phoneAuthFields'
import { FUSION_CARRIER_LOGIN_BUILD } from '../lib/cloud/fusionLogin.ts'
import {
  fusionCarrierPendingSurface,
  isFusionReadySurface,
  isFusionUnavailableSurface,
  type PhoneLoginSurface,
} from '../lib/cloud/usePhoneLoginMethod.ts'
import type { RegistrationSeatNotice } from '../lib/cloud/registrationSeatNotice.ts'
import { usePhoneSmsSend } from '../lib/cloud/usePhoneSmsSend'
import {
  getServiceProfile,
  hasLegalAccepted,
  isExperienceImproveEnabled,
  setExperienceImproveEnabled,
} from '../lib/cloud/serviceProfile.ts'
import { isE2eLoginSurface } from '../lib/e2eQuery.ts'
import type { AccountCloudAvailability } from '../lib/cloud/accountCloudAvailability.ts'
import { type LegalDocId } from '../lib/legal/docs.ts'
import { useT } from '../lib/i18n/react'

interface Props {
  busy?: boolean
  error?: string | null
  requiresInvite?: boolean
  requiresSms?: boolean
  onSubmit: (input: {
    phone: string
    inviteCode?: string
    smsCode?: string
  }) => void | Promise<void>
  onSendCode?: (phone: string) => void | Promise<void>
  onSkip: () => void
  firstRun?: boolean
  legalChecked?: boolean
  onLegalCheckedChange?: (checked: boolean) => void
  phoneLoginSurface?: PhoneLoginSurface
  seatNotice?: RegistrationSeatNotice
  accountCloud: AccountCloudAvailability
  onRetryMethods?: () => void
  onNativeLogin?: (input?: {
    inviteCode?: string
  }) => Promise<'signed-in' | 'fallback' | 'error' | 'cancelled'>
}

export function InviteGateView({
  busy,
  error,
  requiresInvite = true,
  requiresSms = false,
  onSubmit,
  onSendCode,
  onSkip,
  firstRun = false,
  legalChecked = false,
  onLegalCheckedChange,
  phoneLoginSurface = { kind: 'sms' },
  seatNotice = null,
  accountCloud,
  onRetryMethods,
  onNativeLogin,
}: Props) {
  const t = useT()
  const [legalDocId, setLegalDocId] = useState<LegalDocId | null>(null)
  const [phone, setPhone] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [smsCode, setSmsCode] = useState('')
  const [loginOpen, setLoginOpen] = useState(false)
  const [experienceOk, setExperienceOk] = useState(() =>
    isExperienceImproveEnabled(),
  )
  const smsSend = usePhoneSmsSend(onSendCode)
  const consentGate = useLoginConsentGate(legalChecked)
  const legalRequired = Boolean(firstRun && onLegalCheckedChange)

  useEffect(() => {
    const last = getLastPhone()
    if (last) setPhone(last)
  }, [])

  const fields = phoneAuthVisibleFields({ requiresInvite, requiresSms })
  const accountCloudActive =
    isCloudBuild() &&
    getServiceProfile() === 'official' &&
    hasLegalAccepted() &&
    !isE2eLoginSurface()
  const accountCloudStatus = accountCloudActive ? accountCloud.status : 'unknown'
  const accountCloudBlocked =
    accountCloudStatus === 'unavailable' || accountCloudStatus === 'error'
  const accountCloudPending =
    accountCloudStatus === 'unknown' && accountCloudActive
  const fieldsOk = phoneAuthCanSubmit({
    phone,
    inviteCode,
    smsCode,
    requiresInvite,
    requiresSms,
  })
  const methodPending = phoneLoginSurface.kind === 'loading'
  const shownSurface: PhoneLoginSurface = methodPending
    ? FUSION_CARRIER_LOGIN_BUILD
      ? fusionCarrierPendingSurface()
      : { kind: 'sms' }
    : phoneLoginSurface
  const fusionSurface =
    FUSION_CARRIER_LOGIN_BUILD && isFusionReadySurface(shownSurface)
  const fusionInviteOk =
    !requiresInvite || inviteCodeInputAcceptable(inviteCode)
  const fusionFieldsOk =
    fusionSurface && Boolean(onNativeLogin) && fusionInviteOk
  const smsLoginSurface = shownSurface.kind === 'sms'
  // The carrier page cannot take a store-review fixed code, so the one-tap
  // surface also offers our own code form (invite and legal rows stay in the
  // one-tap panel above and share its state).
  const codeLoginSurface =
    smsLoginSurface || (fusionSurface && requiresSms)
  const submitSms = () => {
    void onSubmit({
      phone: phone.trim(),
      inviteCode: inviteCode.trim() || undefined,
      smsCode: smsCode.trim() || undefined,
    })
  }

  const runFusionLogin = () => {
    if (!onNativeLogin) return
    void onNativeLogin({
      inviteCode: inviteCode.trim() || undefined,
    })
  }

  const fusionPanel = fusionSurface ? (
    <div className="settings-stack invite-gate-fields">
      {requiresInvite ? (
        <FormFieldGroup>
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
        </FormFieldGroup>
      ) : null}
      {firstRun && onLegalCheckedChange ? (
        <LegalConsentRow
          checked={legalChecked}
          onCheckedChange={onLegalCheckedChange}
          onOpenDoc={setLegalDocId}
          disabled={busy}
          attention={consentGate.highlighted}
          rowRef={consentGate.rowRef}
        />
      ) : null}
      <button
        type="button"
        className="invite-gate-secondary"
        disabled={busy || methodPending || !fusionFieldsOk}
        data-state={busy ? 'loading' : undefined}
        aria-busy={busy ? true : undefined}
        onClick={() => consentGate.request(runFusionLogin, legalRequired)}
      >
        {busy
          ? t('chrome.inviteGate.redeeming')
          : t('chrome.inviteGate.fusionLogin')}
      </button>
    </div>
  ) : null

  return (
    <div className="page invite-gate-page">
      <section className="hero-panel">
        <div className="hero-head">
          <LanguageSwitch />
        </div>
        <div className="hero-body">
          <div className="settings-auth-logo" aria-hidden="true">
            <BrandLogo />
          </div>
          <h1>
            {firstRun
              ? t('chrome.firstRun.invite.title')
              : t('chrome.inviteGate.title')}
          </h1>
          <p>
            {firstRun
              ? t('chrome.firstRun.invite.body')
              : t('chrome.inviteGate.body')}
          </p>
          {!accountCloudBlocked ? (
            <>
              {seatNotice === 'full' ? (
                <Notice tone="neutral">{t('errors.cloud.usersFull')}</Notice>
              ) : null}
              {seatNotice === 'closed' ? (
                <Notice tone="neutral">{t('errors.cloud.registrationClosed')}</Notice>
              ) : null}
            </>
          ) : null}
          {!accountCloudBlocked && firstRun && onLegalCheckedChange ? (
            <div className="settings-stack invite-gate-fields">
              <ExperienceConsentRow
                checked={experienceOk}
                onCheckedChange={(checked) => {
                  setExperienceImproveEnabled(checked)
                  setExperienceOk(checked)
                }}
                disabled={busy}
              />
            </div>
          ) : null}
          {!accountCloudBlocked && error ? (
            <Notice tone="error">{error}</Notice>
          ) : null}
        </div>
        <div className="hero-foot">
          <div className="settings-actions">
            <Button
              variant="primary"
              disabled={busy}
              onClick={onSkip}
            >
              {firstRun
                ? t('chrome.firstRun.invite.skip')
                : t('chrome.inviteGate.skip')}
            </Button>
          </div>
          <div className="invite-gate-alt">
            {accountCloudBlocked ? (
              <AccountCloudAvailabilityNotice
                status={
                  accountCloudStatus === 'unavailable' ? 'unavailable' : 'error'
                }
                message={accountCloud.message}
                refreshing={accountCloud.refreshing}
                onRefresh={() => {
                  void accountCloud.refresh(true)
                }}
              />
            ) : accountCloudPending ? (
              <SettingsPendingRow />
            ) : (
              <>
            {phoneLoginSurface.kind === 'off' ? (
              <Notice tone="neutral">{t('errors.cloud.phoneLoginOff')}</Notice>
            ) : null}
            {FUSION_CARRIER_LOGIN_BUILD &&
            isFusionUnavailableSurface(phoneLoginSurface) ? (
              <Notice tone="neutral">
                {t('errors.cloud.fusionNeedOfficialApp')}
              </Notice>
            ) : null}
            {phoneLoginSurface.kind === 'methods_error' ? (
              <div className="settings-stack invite-gate-fields">
                <Notice tone="error">{phoneLoginSurface.message}</Notice>
                {onRetryMethods ? (
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busy}
                    onClick={onRetryMethods}
                  >
                    {t('chrome.inviteGate.retry')}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {fusionPanel}
            {codeLoginSurface ? (
              <>
                <p className="invite-gate-alt-rule">
                  <span>{t('chrome.inviteGate.or')}</span>
                </p>
                {!loginOpen ? (
                  <button
                    type="button"
                    className="invite-gate-secondary"
                    disabled={busy}
                    onClick={() => {
                      if (firstRun && onLegalCheckedChange && !legalChecked) {
                        setLoginOpen(true)
                        return
                      }
                      setLoginOpen(true)
                    }}
                  >
                    {fusionSurface
                      ? t('chrome.inviteGate.codeLogin')
                      : t('chrome.inviteGate.redeem')}
                  </button>
                ) : (
              <div className="settings-stack invite-gate-fields">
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
                  {fields.showInvite && !fusionSurface ? (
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
                              consentGate.request(
                                () => void smsSend.send(target),
                                legalRequired,
                              )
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
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && fieldsOk && !busy) {
                            consentGate.request(submitSms, legalRequired)
                          }
                        }}
                      />
                    </FormFieldRow>
                  ) : null}
                </FormFieldGroup>
                <SmsSendHint
                  sendError={smsSend.sendError}
                  sendOk={smsSend.sendOk}
                />
                {firstRun && onLegalCheckedChange && !fusionSurface ? (
                  <LegalConsentRow
                    checked={legalChecked}
                    onCheckedChange={onLegalCheckedChange}
                    onOpenDoc={setLegalDocId}
                    disabled={busy}
                    attention={consentGate.highlighted}
                    rowRef={consentGate.rowRef}
                  />
                ) : null}
                <button
                  type="button"
                  className="invite-gate-secondary"
                  disabled={busy || methodPending || !fieldsOk}
                  data-state={busy ? 'loading' : undefined}
                  aria-busy={busy ? true : undefined}
                  onClick={() => {
                    if (methodPending || !fieldsOk) return
                    consentGate.request(submitSms, legalRequired)
                  }}
                >
                  {busy
                    ? t('chrome.inviteGate.redeeming')
                    : fusionSurface
                      ? t('chrome.inviteGate.codeLogin')
                      : t('chrome.inviteGate.redeem')}
                </button>
              </div>
                )}
              </>
            ) : null}
              </>
            )}
          </div>
        </div>
      </section>
      <LoginConsentDialog
        open={!accountCloudBlocked && consentGate.phase === 'prompt'}
        onCancel={consentGate.cancel}
        onAgree={() =>
          consentGate.agree(() => {
            onLegalCheckedChange?.(true)
          })
        }
        onOpenDoc={setLegalDocId}
      />
      <LegalDocViewer docId={legalDocId} onClose={() => setLegalDocId(null)} />
    </div>
  )
}
