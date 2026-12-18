import { useState } from 'react'
import { useTestFlightBalance } from './useTestFlightBalance.ts'
import { appleStoreBuild } from '../../lib/billing/testFlightBalance.ts'
import { Button } from '../Button'
import { Notice } from '../Notice'
import { Field, TextInput } from '../Field'
import { Modal } from '../Modal'
import { QuotaTopUpSheet } from '../QuotaTopUpSheet'
import { LegalConsentRow } from '../LegalConsentRow'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsGroup } from '../SettingsGroup'
import { SettingsNavRow } from '../SettingsNavRow'
import { settingsRootIcon } from '../SettingsRootIcon'
import { SettingsPendingRow } from '../SettingsPendingRow'
import { useT } from '../../lib/i18n/react'
import { AccountPhoneSecurity } from './AccountPhoneForms'
import { AccountEmailSecurity } from './AccountEmailReset'
import { TrialSubscribeRow } from './TrialSubscribeRow.tsx'
import { readLastOfficialCreateSpend } from '../../lib/studio/createQuotaRisk.ts'
import { domesticPayAvailable } from '../../lib/billing/domesticPay.ts'
import { openExternalBillingPortal } from '../../lib/billing/externalCheckout.ts'
import { inAppStoreSubscribeVisible, openSubscribe } from '../../lib/billing/subscribeEntry.ts'
import { trialChargeReminderDue } from '../../lib/billing/trialChargeReminder.ts'
import { openExternalUrl, openExternalUrlErrorMessage } from '../../lib/openExternalUrl.ts'
import { recordAndKeepMessage } from '../../lib/diagnostics/userFacingError.ts'
import {
  cloudDeleteAccount,
  cloudLogout,
  cloudPatchMe,
  formatUnknownError,
  setCloudEnabled,
  type CloudAccount,
} from '../../lib/cloud/index.ts'
import { setLegalAccepted } from '../../lib/cloud/serviceProfile.ts'
import { applyWorkspaceAfterLogout } from '../../lib/workspace/switch.ts'
import {
  cnMobileDigits,
  formatAccountLabel,
  maskCnMobile,
} from '../../lib/cloud/accountLabel.ts'
import { getServiceProfile } from '../../lib/cloud/serviceProfile.ts'
import { formatPointCount } from '../../lib/formatPointCount.ts'
import { formatQuotaResetDate } from '../../lib/formatTokenCount.ts'
import type { AccountLoginFactor } from '../../lib/settings/accountAuthChrome.ts'
import type { LegalDocId } from '../../lib/legal/docs.ts'

export function AccountSignedInPanel({
  profile,
  account,
  setAccount,
  setHasToken,
  legalOk,
  setLegalOk,
  busy,
  setBusy,
  loginFactor,
  smsEnabled,
  openedWithoutAccount,
  meProbeGen,
  meSettled,
  setMeSettled,
  billingHealthReady,
  externalCheckoutChannel,
  externalCheckoutLive,
  reloadCloudMe,
  retryBootstrap,
  displayName,
  setDisplayName,
  onOpenLegalDoc,
  onMessage,
  onError,
}: {
  profile: ReturnType<typeof getServiceProfile>
  account: CloudAccount | null
  setAccount: (account: CloudAccount | null) => void
  setHasToken: (hasToken: boolean) => void
  legalOk: boolean
  setLegalOk: (legalOk: boolean) => void
  busy: boolean
  setBusy: (busy: boolean) => void
  loginFactor: AccountLoginFactor | null
  smsEnabled: boolean
  openedWithoutAccount: { current: boolean }
  meProbeGen: { current: number }
  meSettled: boolean
  setMeSettled: (settled: boolean) => void
  billingHealthReady: boolean
  externalCheckoutChannel: boolean
  externalCheckoutLive: boolean
  reloadCloudMe: () => Promise<void>
  retryBootstrap: () => void
  displayName: string
  setDisplayName: (displayName: string) => void
  onOpenLegalDoc: (id: LegalDocId) => void
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
}) {
  const t = useT()
  const [nameOpen, setNameOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pointsOpen, setPointsOpen] = useState(false)

  const saveDisplayName = () => {
    void (async () => {
      setBusy(true)
      try {
        const next = await cloudPatchMe({ displayName: displayName.trim() })
        setAccount(next)
        setDisplayName(next.displayName ?? '')
        setNameOpen(false)
        onMessage?.(t('settings.cloud.account.saveNameOk'))
      } catch (err) {
        onError?.(formatUnknownError(err))
      } finally {
        setBusy(false)
      }
    })()
  }

  const planLabel = account?.plan
    ? account.plan.charAt(0).toUpperCase() + account.plan.slice(1)
    : ''
  const { view, retry } = useTestFlightBalance(
    profile === 'official' && legalOk && account ? account.id : null,
  )
  const sandbox = view.kind === 'sandbox' ? view.balance : null
  const subscription = sandbox
    ? sandbox.plan.charAt(0).toUpperCase() + sandbox.plan.slice(1)
    : view.kind === 'official' ? planLabel : '—'
  const testNote = sandbox ? [
    t('settings.cloud.account.testCredits', {
      remaining: formatPointCount(sandbox.quotaRemaining),
    }),
    sandbox.planExpiresAt !== null
      ? t('settings.cloud.account.testUntil', { date: formatQuotaResetDate(sandbox.planExpiresAt) })
      : null,
  ].filter(Boolean).join(' · ') : null
  const phoneDigits = account ? cnMobileDigits(account.phone) : null
  // The security row already carries the masked phone. Without a nickname,
  // avoid showing the same phone twice or presenting it as an editable name.
  const headerTitle =
    account?.phone && loginFactor !== 'email' && !account.displayName?.trim()
      ? t('settings.cloud.account.nameUnset')
      : (account && formatAccountLabel(account)) || t('settings.cloud.account.signedIn')
  const headerPhone =
    loginFactor === 'email' && phoneDigits && maskCnMobile(phoneDigits) !== headerTitle
      ? maskCnMobile(phoneDigits)
      : ''
  const identityRow = (
    <button
      type="button"
      className="settings-nav-row account-identity"
      disabled={busy || !account}
      onClick={() => {
        if (!account) return
        setDisplayName(account.displayName ?? '')
        setNameOpen(true)
      }}
    >
      {settingsRootIcon('online-account')}
      <span className="settings-nav-text">
        <span className="settings-section-title">{headerTitle}</span>
        {headerPhone ? <span className="settings-nav-preview">{headerPhone}</span> : null}
      </span>
      <span className="settings-nav-trailing">
        <span className="settings-nav-detail">{t('settings.cloud.account.displayName')}</span>
        <span className="settings-section-chevron settings-nav-chevron" aria-hidden="true" />
      </span>
    </button>
  )
  return (
    <div className="settings-stack account-panel">
      {profile !== 'selfhost' && !legalOk ? (
        <>
          <Notice
            layout="callout"
            tone="ok"
            title={t('settings.online.legal.reconsentTitle')}
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setLegalAccepted(true)
                  setLegalOk(true)
                }}
              >
                {t('settings.online.legal.reconsentConfirm')}
              </Button>
            }
          >
            <p>{t('settings.online.legal.reconsentBody')}</p>
          </Notice>
          <LegalConsentRow
            checked={legalOk}
            onCheckedChange={(checked) => {
              setLegalAccepted(checked)
              setLegalOk(checked)
            }}
            onOpenDoc={onOpenLegalDoc}
          />
        </>
      ) : null}
      {account ? (
        account.phone && loginFactor !== 'email' ? (
          <AccountPhoneSecurity
            identityRow={identityRow}
            phone={account.phone}
            smsEnabled={smsEnabled}
            onChanged={setAccount}
            onMessage={onMessage}
            onError={onError}
          />
        ) : loginFactor === 'email' && account.email.trim() ? (
          <AccountEmailSecurity
            identityRow={identityRow}
            email={account.email}
            onChanged={setAccount}
            onMessage={onMessage}
            onError={onError}
          />
        ) : openedWithoutAccount.current && loginFactor === 'email' ? (
          <SettingsGroup>
            {identityRow}
            <SettingsNavRow
              title={t('settings.cloud.account.resetPassword')}
              detail={t('settings.cloud.account.nameUnset')}
              disabled
              onClick={() => {}}
            />
          </SettingsGroup>
        ) : openedWithoutAccount.current && loginFactor != null ? (
          <SettingsGroup>
            {identityRow}
            <SettingsNavRow
              className="account-phone"
              title={t('settings.cloud.account.currentPhone')}
              detail={t('settings.cloud.account.nameUnset')}
              disabled
              onClick={() => {}}
            />
            <SettingsNavRow
              title={t('settings.cloud.account.resetPassword')}
              disabled
              onClick={() => {}}
            />
          </SettingsGroup>
        ) : (
          <SettingsGroup>{identityRow}</SettingsGroup>
        )
      ) : loginFactor === 'email' ? (
        <SettingsGroup>
          {identityRow}
          <SettingsPendingRow />
        </SettingsGroup>
      ) : loginFactor != null ? (
        <SettingsGroup>
          {identityRow}
          <SettingsPendingRow className="account-phone" />
          <SettingsPendingRow />
        </SettingsGroup>
      ) : (
        <SettingsGroup>{identityRow}</SettingsGroup>
      )}
      <SettingsGroup
        footer={
          <span
            className="settings-stable-footer"
            style={appleStoreBuild ? { minHeight: 'max(44px, 2.8em)' } : undefined}
          >
            {testNote ?? (view.kind === 'error' ? (
              <button type="button" className="invite-gate-secondary" onClick={retry}>
                {t('settings.cloud.account.testUnavailable')}
              </button>
            ) : view.kind === 'loading' ? '…' : account
              ? externalCheckoutChannel &&
                account.plan &&
                account.plan !== 'free' &&
                trialChargeReminderDue(account.trialEndsAt, Date.now())
                ? t('settings.cloud.account.trialChargeSoon', {
                    plan: planLabel,
                    date: formatQuotaResetDate(
                      typeof account.trialEndsAt === 'number'
                        ? account.trialEndsAt
                        : undefined,
                    ),
                  })
                : account.quotaPeriodEnd === 0
                  ? t('settings.cloud.account.quotaOnce')
                  : t(
                    account.plan && account.plan !== 'free'
                      ? 'settings.cloud.account.quotaNotePaid'
                      : 'settings.cloud.account.quotaNote',
                    {
                      limit: formatPointCount(account.quotaLimit),
                      reset: formatQuotaResetDate(account.quotaPeriodEnd),
                    },
                  )
              : '\u00a0')}
          </span>
        }
      >
        <SettingsNavRow
          className="account-balance"
          title={
            account
              ? t(view.kind === 'official'
                  ? 'settings.cloud.account.pointsLeft'
                  : 'settings.cloud.account.liveBalance', {
                  remaining: formatPointCount(account.quotaRemaining),
                })
              : '—'
          }
          detail={t(import.meta.env?.VITE_CHANNEL_ID === 'android-intl-store' && !inAppStoreSubscribeVisible()
            ? 'settings.online.preferCloud.officialQuota'
            : 'settings.cloud.account.pointsClaim')}
          disabled={busy || !account}
          onClick={() => {
            if (account) setPointsOpen(true)
          }}
        />
        {externalCheckoutChannel ? (
          account ? (
            <>
              <div className="settings-group-item account-trial">
                <TrialSubscribeRow
                  accountId={account.id}
                  busy={busy}
                  setBusy={setBusy}
                  billingHealthReady={billingHealthReady}
                  externalCheckoutLive={externalCheckoutLive}
                  planLabel={planLabel}
                  onError={onError}
                  onMessage={onMessage}
                  reloadCloudMe={reloadCloudMe}
                />
              </div>
              <SettingsNavRow
                title={t('settings.cloud.account.portal')}
                disabled={busy || !billingHealthReady || !externalCheckoutLive}
                onClick={() => {
                  void (async () => {
                    try {
                      const portal = await openExternalBillingPortal()
                      if ('error' in portal) {
                        onError?.(formatUnknownError(portal.error))
                        return
                      }
                      const openErr = openExternalUrlErrorMessage(openExternalUrl(portal.url))
                      if (openErr) onError?.(openErr)
                    } catch (err) {
                      onError?.(formatUnknownError(err))
                    }
                  })()
                }}
              />
            </>
          ) : (
            <>
              <SettingsPendingRow className="account-trial" />
              <SettingsPendingRow />
            </>
          )
        ) : null}
        {domesticPayAvailable() ? (
          account ? (
            <SettingsNavRow
              title={t('settings.cloud.account.domesticSubscribe')}
              detail={planLabel || undefined}
              disabled={busy || !billingHealthReady}
              onClick={() => {
                void openSubscribe().then((out) => {
                  if (out.kind === 'failed') {
                    onError?.(
                      recordAndKeepMessage(
                        out.error,
                        t('settings.cloud.account.domesticSubscribeFail'),
                      ),
                    )
                  }
                })
              }}
            />
          ) : (
            <SettingsPendingRow />
          )
        ) : null}
        {inAppStoreSubscribeVisible() ? (
          account ? (
            <SettingsNavRow
              title={t(sandbox
                ? 'settings.cloud.account.testSubscription'
                : 'settings.cloud.account.inAppSubscribe')}
              detail={subscription || undefined}
              disabled={busy || !billingHealthReady}
              onClick={() => {
                void openSubscribe().then((out) => {
                  if (out.kind === 'failed') {
                    onError?.(
                      recordAndKeepMessage(
                        out.error,
                        t('settings.cloud.account.inAppPurchaseFail'),
                      ),
                    )
                  }
                })
              }}
            />
          ) : (
            <SettingsPendingRow />
          )
        ) : null}
        {pointsOpen ? (
          <QuotaTopUpSheet
            appId={null}
            lastSpend={readLastOfficialCreateSpend()}
            onGoSettings={() => {
              setPointsOpen(false)
              meProbeGen.current += 1
              void (async () => {
                try {
                  await cloudLogout()
                } catch {
                  /* local clear still runs inside cloudLogout providers */
                }
                setCloudEnabled(false)
                setAccount(null)
                setHasToken(false)
                setMeSettled(true)
                await applyWorkspaceAfterLogout()
              })()
            }}
            onClose={() => setPointsOpen(false)}
          />
        ) : null}
      </SettingsGroup>
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.cloud.account.logout')}
          disabled={busy}
          onClick={() => {
            meProbeGen.current += 1
            void (async () => {
              try {
                await cloudLogout()
                setCloudEnabled(false)
                setAccount(null)
                setHasToken(false)
                setLegalOk(false)
                onMessage?.(t('settings.cloud.account.logoutOk'))
                await applyWorkspaceAfterLogout()
              } catch (err) {
                onError?.(formatUnknownError(err))
              }
            })()
          }}
        />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsActionRow
          title={t('settings.cloud.account.delete')}
          danger
          disabled={busy || !account}
          onClick={() => {
            if (account) setConfirmDelete(true)
          }}
        />
      </SettingsGroup>
      {!account ? (
        <SettingsGroup>
          <SettingsActionRow
            title={t('settings.common.refresh')}
            disabled={busy || !meSettled}
            onClick={retryBootstrap}
          />
        </SettingsGroup>
      ) : null}
      {nameOpen ? (
        <Modal
          title={t('settings.cloud.account.displayName')}
          confirmLabel={t('settings.cloud.account.saveName')}
          busy={busy}
          onCancel={() => setNameOpen(false)}
          onConfirm={saveDisplayName}
        >
          <Field label={t('settings.cloud.account.displayName')}>
            <TextInput
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              autoComplete="nickname"
              maxLength={20}
            />
          </Field>
        </Modal>
      ) : null}
      {confirmDelete ? (
        <Modal
          title={t('settings.cloud.account.delete')}
          danger
          busy={busy}
          confirmLabel={t('settings.cloud.account.delete')}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            void (async () => {
              setBusy(true)
              try {
                await cloudDeleteAccount()
                setCloudEnabled(false)
                setAccount(null)
                setLegalOk(false)
                setConfirmDelete(false)
                onMessage?.(t('settings.cloud.account.deleteOk'))
                await applyWorkspaceAfterLogout()
              } catch (err) {
                onError?.(formatUnknownError(err))
              } finally {
                setBusy(false)
              }
            })()
          }}
        >
          <p>{t('settings.cloud.account.deleteConfirm')}</p>
        </Modal>
      ) : null}
    </div>
  )
}
