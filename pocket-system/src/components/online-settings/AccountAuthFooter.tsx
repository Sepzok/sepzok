import { Button } from '../Button'
import { useT } from '../../lib/i18n/react'
import {
  isFusionReadySurface,
  isFusionUnavailableSurface,
  type PhoneLoginSurface,
} from '../../lib/cloud/usePhoneLoginMethod.ts'
import { FUSION_CARRIER_LOGIN_BUILD } from '../../lib/cloud/fusionLogin.ts'
import { inviteCodeInputAcceptable } from '../../lib/cloud/phoneAuthFields.ts'
import { isIosShell, isMacShell } from '../../lib/a2hs.ts'
import type { accountPageView } from '../../lib/settings/accountPageView.ts'
import type { AccountLoginFactor, AccountAuthChrome } from '../../lib/settings/accountAuthChrome.ts'
import type { EmailAuthPasswordPane } from '../../lib/settings/passwordAuthReady.ts'

export function AccountAuthFooter({
  busy,
  view,
  profile,
  passwordPane,
  setPasswordPane,
  requiresEmailCode,
  requiresInvite,
  loginFactor,
  accountCloudStatus,
  effectiveAuthMethod,
  phoneLoginSurface,
  methodSurface,
  phoneCanSubmit,
  phoneSubmitRef,
  codeLoginOpen,
  setCodeLoginOpen,
  googleClientId,
  oauthGoogleKnown,
  oauthAppleKnown,
  fusionInviteCode,
  loginRequiresSms,
  authChrome,
  emailRegisterEntry,
  consentGate,
  legalRequired,
  runAuth,
  runFusionLogin,
  runOAuth,
}: {
  busy: boolean
  view: ReturnType<typeof accountPageView>
  profile: ReturnType<typeof import('../../lib/cloud/serviceProfile.ts').getServiceProfile>
  passwordPane: EmailAuthPasswordPane
  setPasswordPane: (pane: EmailAuthPasswordPane) => void
  requiresEmailCode: boolean
  requiresInvite: boolean | null
  loginFactor: AccountLoginFactor | null
  accountCloudStatus: string
  effectiveAuthMethod: 'phone' | 'password'
  phoneLoginSurface: PhoneLoginSurface
  methodSurface: PhoneLoginSurface
  phoneCanSubmit: boolean
  phoneSubmitRef: { current: () => void }
  codeLoginOpen: boolean
  setCodeLoginOpen: (open: boolean | ((open: boolean) => boolean)) => void
  googleClientId: string
  oauthGoogleKnown: boolean | null
  oauthAppleKnown: boolean | null
  fusionInviteCode: string
  loginRequiresSms: boolean | null
  authChrome: AccountAuthChrome
  emailRegisterEntry: boolean | undefined
  consentGate: {
    request: (action: () => void, required: boolean) => void
  }
  legalRequired: boolean
  runAuth: (mode: 'login' | 'register') => Promise<void>
  runFusionLogin: () => Promise<void>
  runOAuth: (provider: 'google' | 'apple') => Promise<void>
}) {
  const t = useT()
  const passwordSubmitDisabled = busy
  const canRegister = profile === 'selfhost' ? authChrome.canRegister : emailRegisterEntry
  const registerDisabled = busy || canRegister !== true
  const fusionLoginActive =
    FUSION_CARRIER_LOGIN_BUILD &&
    isFusionReadySurface(phoneLoginSurface) &&
    effectiveAuthMethod === 'phone'
  const fusionPrimaryDisabled =
    busy ||
    (requiresInvite && !inviteCodeInputAcceptable(fusionInviteCode))
  // The alternative switches the form without submitting it.
  const codeLoginOffer =
    FUSION_CARRIER_LOGIN_BUILD &&
    isFusionReadySurface(methodSurface) &&
    profile !== 'selfhost' &&
    effectiveAuthMethod === 'phone' &&
    view === 'login' &&
    loginRequiresSms === true
  const codeLoginReserve =
    FUSION_CARRIER_LOGIN_BUILD &&
    !codeLoginOffer &&
    effectiveAuthMethod === 'phone' &&
    view === 'login' &&
    loginRequiresSms !== false &&
    (phoneLoginSurface.kind === 'loading' ||
      ((FUSION_CARRIER_LOGIN_BUILD && isFusionReadySurface(phoneLoginSurface)) &&
        loginRequiresSms == null))
  const nativeAppleShell = isIosShell() || isMacShell()
  // 境外 iOS 商店包（App Store 4.8）：Apple 原生 shell 上，Google 登录只在 Apple 登录可用时出现，
  // 两者同屏；Apple 登录未配置时不显示不能用的按钮。
  const appleAvailable = authChrome.allowApple || oauthAppleKnown === true
  const googleShown =
    profile !== 'selfhost' &&
    effectiveAuthMethod === 'password' &&
    (authChrome.allowGoogle || oauthGoogleKnown === true) &&
    (!nativeAppleShell || appleAvailable)
  const googleReserved =
    profile !== 'selfhost' &&
    effectiveAuthMethod === 'password' &&
    !googleShown &&
    oauthGoogleKnown == null &&
    (!nativeAppleShell || oauthAppleKnown == null)
  const appleShown =
    profile !== 'selfhost' &&
    nativeAppleShell &&
    effectiveAuthMethod === 'password' &&
    appleAvailable
  const appleReserved =
    profile !== 'selfhost' &&
    nativeAppleShell &&
    effectiveAuthMethod === 'password' &&
    !appleShown &&
    oauthAppleKnown == null
  return passwordPane === 'forgot' ? null : (
    <div className="settings-auth-footer">
      {passwordPane === 'register' && requiresEmailCode ? (
        <Button
          variant="primary"
          disabled={passwordSubmitDisabled}
          loading={busy}
          onClick={() =>
            consentGate.request(() => {
              void runAuth('register')
            }, legalRequired)
          }
        >
          {t('settings.cloud.account.register')}
        </Button>
      ) : (
        <Button
          variant="primary"
          disabled={
            busy ||
            view !== 'login' ||
            (profile !== 'selfhost' &&
              (accountCloudStatus === 'unavailable' || !loginFactor)) ||
            (profile !== 'selfhost' &&
              effectiveAuthMethod === 'phone' &&
              phoneLoginSurface.kind === 'loading') ||
            (profile !== 'selfhost' &&
              effectiveAuthMethod === 'phone' &&
              ((FUSION_CARRIER_LOGIN_BUILD &&
                isFusionUnavailableSurface(phoneLoginSurface)) ||
                phoneLoginSurface.kind === 'off' ||
                phoneLoginSurface.kind === 'methods_error')) ||
            (profile !== 'selfhost' &&
              effectiveAuthMethod === 'phone' &&
              fusionLoginActive &&
              fusionPrimaryDisabled) ||
            (profile !== 'selfhost' &&
              effectiveAuthMethod === 'phone' &&
              phoneLoginSurface.kind === 'sms' &&
              !phoneCanSubmit)
          }
          loading={busy}
          loadingLabel={
            view === 'login' ? t('chrome.inviteGate.redeeming') : undefined
          }
          onClick={() => {
            consentGate.request(() => {
              if (profile !== 'selfhost' && effectiveAuthMethod === 'phone') {
                if (fusionLoginActive) {
                  void runFusionLogin()
                  return
                }
                if (phoneLoginSurface.kind === 'sms') {
                  phoneSubmitRef.current()
                }
                return
              }
              void runAuth('login')
            }, legalRequired)
          }}
        >
          {fusionLoginActive
            ? t('settings.cloud.account.fusionLogin')
            : t('settings.cloud.account.login')}
        </Button>
      )}
      {codeLoginOffer || codeLoginReserve ? (
        <button
          type="button"
          className={
            codeLoginReserve
              ? 'invite-gate-secondary settings-auth-alternative settings-auth-slot-reserved'
              : 'invite-gate-secondary settings-auth-alternative'
          }
          disabled={busy || codeLoginReserve}
          tabIndex={codeLoginReserve ? -1 : undefined}
          aria-hidden={codeLoginReserve ? true : undefined}
          onClick={() => {
            if (codeLoginReserve) return
            setCodeLoginOpen((open) => !open)
          }}
        >
          {codeLoginOpen
            ? t('settings.cloud.account.fusionLogin')
            : t('settings.cloud.account.codeLogin')}
        </button>
      ) : null}
      <div className="settings-auth-links">
        {passwordPane === 'signIn' && canRegister !== false ? (
          <Button
            className="settings-auth-alternative"
            data-testid="account-register"
            disabled={registerDisabled}
            onClick={() => {
              if (requiresEmailCode) {
                setPasswordPane('register')
                return
              }
              consentGate.request(() => {
                void runAuth('register')
              }, legalRequired)
            }}
          >
            {t('settings.cloud.account.register')}
          </Button>
        ) : null}
        {passwordPane === 'register' && requiresEmailCode ? (
          <button
            type="button"
            className="invite-gate-secondary"
            disabled={busy}
            onClick={() => setPasswordPane('signIn')}
          >
            {t('settings.cloud.account.backToSignIn')}
          </button>
        ) : null}
      </div>
      {googleShown || googleReserved ? (
        <Button
          type="button"
          className={googleReserved ? 'settings-auth-slot-reserved' : undefined}
          disabled={busy || googleReserved || !googleClientId}
          tabIndex={googleReserved ? -1 : undefined}
          aria-hidden={googleReserved ? true : undefined}
          onClick={() => {
            if (googleReserved) return
            consentGate.request(() => {
              void runOAuth('google')
            }, legalRequired)
          }}
        >
          {t('settings.cloud.account.google')}
        </Button>
      ) : null}
      {appleShown || appleReserved ? (
        <Button
          type="button"
          className={appleReserved ? 'settings-auth-slot-reserved' : undefined}
          disabled={busy || appleReserved}
          tabIndex={appleReserved ? -1 : undefined}
          aria-hidden={appleReserved ? true : undefined}
          onClick={() => {
            if (appleReserved) return
            consentGate.request(() => {
              void runOAuth('apple')
            }, legalRequired)
          }}
        >
          {t('settings.cloud.account.apple')}
        </Button>
      ) : null}
    </div>
  )
}
