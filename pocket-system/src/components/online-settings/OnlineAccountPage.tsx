import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Button } from '../Button'
import { Notice } from '../Notice'
import { TextInput } from '../Field'
import {
  FormFieldGroup,
  FormFieldRow,
  PasswordVisibilityToggle,
} from '../FormFieldGroup'
import { SmsSendAction } from '../SmsSendAction'
import { SmsSendHint } from '../SmsSendHint'
import { LegalDocViewer } from '../LegalDocViewer'
import { LegalConsentRow } from '../LegalConsentRow'
import { ExperienceConsentRow } from '../ExperienceConsentRow'
import { LoginConsentDialog } from '../LoginConsentDialog'
import { useLoginConsentGate } from '../useLoginConsentGate'
import { AccountCloudAvailabilityNotice } from '../AccountCloudAvailabilityNotice'
import { BrandLogo } from '../BrandLogo'
import { isPlayerBuild } from '../../lib/player/mode.ts'
import { PhoneAuthFields } from '../PhoneAuthFields'
import { AccountEmailForgotPanel } from './AccountEmailReset'
import { AccountSignedInPanel } from './AccountSignedInPanel'
import { AccountAuthFooter } from './AccountAuthFooter'
import { onBillingReturn } from '../../lib/billing/billingReturn.ts'
import { externalCheckoutAccountRowsVisible } from '../../lib/billing/externalCheckout.ts'
import { SettingsActionRow } from '../SettingsActionRow'
import { SettingsPendingRow } from '../SettingsPendingRow'
import { useT } from '../../lib/i18n/react'
import {
  emailAuthShowsPasswordField,
  passwordAuthBlockReason,
  type EmailAuthPasswordPane,
} from '../../lib/settings/passwordAuthReady.ts'
import { usePhoneSmsSend } from '../../lib/cloud/usePhoneSmsSend'
import {
  cloudGetHealth,
  cloudGetMe,
  cloudGetPublicAuthConfig,
  cloudGrantDiagnosticConsent,
  cloudLogin,
  cloudLoginWithApple,
  cloudLoginWithEmailOtp,
  cloudLoginWithGoogle,
  cloudPhoneLogin,
  cloudRegister,
  cloudRegisterWithEmailOtp,
  cloudSendEmailCode,
  cloudSendPhoneCode,
  accountCloudUnavailableWhenPublicAuthConfigFetchFails,
  formatUnknownError,
  getCloudProvider,
  getCloudSessionToken,
  isCloudBuild,
  loadCachedCloudAccount,
  setCloudEnabled,
  subscribeCloudSession,
  type CloudAccount,
} from '../../lib/cloud/index.ts'
import { setCloudSessionToken } from '../../lib/cloud/prefs.ts'
import { useAccountCloudAvailability } from '../../lib/cloud/accountCloudAvailability.ts'
import { fusionAuthAvailable, loginWithFusion, FUSION_CARRIER_LOGIN_BUILD, fusionPhoneMethod, isFusionPhoneMethod } from '../../lib/cloud/fusionLogin.ts'
import {
  commitSessionNavigationAfterLogin,
  shouldClearLoginBusyAfterAttempt,
} from '../../lib/cloud/nativeLoginBusy.ts'
import {
  usePhoneLoginMethod,
  fusionCarrierPendingSurface,
  isFusionReadySurface,
  isFusionUnavailableSurface,
  type PhoneLoginSurface,
} from '../../lib/cloud/usePhoneLoginMethod.ts'
import {
  INVITE_CODE_MAX_LEN,
  inviteCodeInputAcceptable,
  normalizeInviteCodeInput,
} from '../../lib/cloud/phoneAuthFields.ts'
import { isIosShell, isMacShell } from '../../lib/a2hs.ts'
import { isE2eLoginSurface } from '../../lib/e2eQuery.ts'
import {
  getSelfhostApiBase,
  getServiceProfile,
  hasLegalAccepted,
  isExperienceImproveEnabled,
  setExperienceImproveEnabled,
  setLegalAccepted,
} from '../../lib/cloud/serviceProfile.ts'
import { applyAfterCloudSession } from '../../lib/firstRun/afterLogin.ts'
import {
  applyAfterLoginDestination,
  takeLoginReturn,
} from '../../lib/firstRun/loginReturn.ts'
import { applyWorkspaceAfterAccount } from '../../lib/workspace/switch.ts'
import {
  fetchMineLanPairFlag,
  mineLoginMode,
} from '../../lib/cloud/mineLanPair.ts'
import { MineLanPairPanel } from './MineLanPairPanel.tsx'
import { legalPackId } from '../../lib/distribution/compliance.ts'
import {
  accountBodySlot,
  accountLoginFormFromConfig,
  freezeAccountLoginForm,
  type AccountLoginForm,
  accountPageView,
  EXTERNAL_CHECKOUT_SLOT_PROBE,
  readAccountSlotSnapshot,
  syncAccountLoginFactor,
  writeAccountSlotSnapshot,
} from '../../lib/settings/accountPageView.ts'
import { resolveAccountAuthChrome } from '../../lib/settings/accountAuthChrome.ts'
import { reportLoginDebug, beginLoginDebugAttempt } from '../../lib/cloud/loginDebug.ts'
import type { LegalDocId } from '../../lib/legal/docs.ts'
import type { ApiSettings } from '../../types'
import type { SettingsPage } from '../../lib/settingsNav'

type OnlineAccountPageProps = {
  onMessage?: (msg: string) => void
  onError?: (msg: string) => void
  onSettingsSaved?: (settings: ApiSettings) => void
}

export function OnlineAccountPage({
  onMessage,
  onError,
  onSettingsSaved,
}: OnlineAccountPageProps & {
  onNavigate: (page: SettingsPage, opts?: { legalDocId?: LegalDocId }) => void
}) {
  const [docId, setDocId] = useState<LegalDocId | null>(null)

  // Keep the form and any pending login mounted while the reader handles Back.
  return (
    <>
      <AccountContent
        onMessage={onMessage}
        onError={onError}
        onSettingsSaved={onSettingsSaved}
        openLegalDoc={setDocId}
      />
      <LegalDocViewer docId={docId} onClose={() => setDocId(null)} />
    </>
  )
}

function AccountContent({
  openLegalDoc,
  onMessage,
  onError,
  onSettingsSaved,
}: OnlineAccountPageProps & { openLegalDoc: (id: LegalDocId) => void }) {
  const t = useT()
  const profile = getServiceProfile()
  const [slotSnap] = useState(readAccountSlotSnapshot)
  const selfhostFrozen = useRef(slotSnap.selfhostLogin != null)
  const [account, setAccount] = useState<CloudAccount | null>(() =>
    loadCachedCloudAccount(),
  )
  const [hasToken, setHasToken] = useState(() => Boolean(getCloudSessionToken()))
  const accountRegionEnabled =
    isCloudBuild() && profile === 'official' && !account && !hasToken &&
    !isE2eLoginSurface() && hasLegalAccepted()
  const accountCloud = useAccountCloudAvailability(accountRegionEnabled)
  const accountCloudStatus = accountRegionEnabled ? accountCloud.status : 'unknown'
  const {
    message: accountCloudMessage,
    checkedAt: accountCloudCheckedAt,
    refreshing: accountCloudRefreshing,
    refresh: refreshAccountCloud,
  } = accountCloud
  const [meSettled, setMeSettled] = useState(
    () => !getCloudSessionToken() || Boolean(loadCachedCloudAccount()),
  )
  // Bumped on sign-out so a /v1/me that returns afterwards cannot restore the session.
  const meProbeGen = useRef(0)
  // Token without a cached account already reserved the security rows.
  // A profile with no phone or email keeps that height so logout does not jump.
  const openedWithoutAccount = useRef(
    !loadCachedCloudAccount() && Boolean(getCloudSessionToken()),
  )
  const [meEpoch, setMeEpoch] = useState(0)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailCode, setEmailCode] = useState('')
  const [age16, setAge16] = useState(false)
  const [ageAttention, setAgeAttention] = useState(false)
  const ageRowRef = useRef<HTMLDivElement | null>(null)
  const ageInputId = useId()
  const canRegisterForEmailOtpRef = useRef(false)
  const emailSend = usePhoneSmsSend(
    (addr) =>
      cloudSendEmailCode(addr, {
        allowCreate: canRegisterForEmailOtpRef.current,
      }),
    (msg) => onError?.(msg),
  )
  const [showPassword, setShowPassword] = useState(false)
  /** Sign-in vs register vs email forgot; forgot never blocks the login pane. */
  const [passwordPane, setPasswordPane] =
    useState<EmailAuthPasswordPane>('signIn')
  const authStage = useRef<HTMLDivElement>(null)
  const previousPane = useRef(passwordPane)
  useLayoutEffect(() => {
    const from = previousPane.current
    previousPane.current = passwordPane
    if (from === passwordPane || !authStage.current) return
    if (passwordPane === 'signIn') {
      authStage.current.querySelector<HTMLButtonElement>(
        from === 'register' ? '.settings-auth-links .settings-auth-alternative' : '.settings-auth-forgot',
      )?.focus()
      return
    }
    const fields = authStage.current.querySelectorAll<HTMLInputElement>('.settings-auth-form input')
    const next = Array.from(fields).find((field) => !field.value && !field.disabled)
    next?.focus()
  }, [passwordPane])
  // Official intl: provider id is still "supabase" but auth is cell GoTrue.
  const requiresEmailCode =
    profile !== 'selfhost' && getCloudProvider() === 'supabase'
  const [displayName, setDisplayName] = useState(
    () => loadCachedCloudAccount()?.displayName ?? '',
  )
  const [busy, setBusy] = useState(false)
  const [fusionNotice, setFusionNotice] = useState<string | null>(null)
  // Keep visible fields stable during background refreshes. A region notice
  // replaces the form, so its next successful check can choose new fields.
  const regionForm = accountCloud.loginForm
  const [frozenForm, setFrozenForm] = useState<AccountLoginForm | null>(
    () => regionForm ?? (slotSnap.loginFactor != null ? slotSnap : null),
  )
  const loginForm = frozenForm ?? regionForm ?? slotSnap
  const loginFactor = syncAccountLoginFactor(loginForm, legalPackId())
  const { requiresInvite, requiresSms: loginRequiresSms, publicRegister, seatNotice } = loginForm
  const [factorSettled, setFactorSettled] = useState(
    () => slotSnap.loginFactor != null,
  )
  useEffect(() => {
    setFrozenForm((current) => freezeAccountLoginForm(current, accountCloudStatus, regionForm))
  }, [accountCloudStatus, regionForm])
  // Deployment SMS switch. Only drives enabled/disabled on the phone rows;
  // the row count comes from the account, so this never inserts or removes rows.
  const [smsEnabled, setSmsEnabled] = useState(() => slotSnap.requiresSms === true)
  // Login form never starts checked, even on a device that accepted before.
  // The authenticated view keeps the persisted value for reconsent.
  const [legalOk, setLegalOk] = useState(() =>
    Boolean(loadCachedCloudAccount()) || Boolean(getCloudSessionToken())
      ? hasLegalAccepted()
      : false,
  )
  const consentGate = useLoginConsentGate(legalOk)
  const legalRequired = profile !== 'selfhost'
  const [experienceOk, setExperienceOk] = useState(() =>
    isExperienceImproveEnabled(),
  )
  const [phoneCanSubmit, setPhoneCanSubmit] = useState(false)
  const phoneSubmitRef = useRef<() => void>(() => {})
  const applyCloudMe = useCallback((me: CloudAccount | null) => {
    if (me) {
      setAccount(me)
      setDisplayName(me.displayName ?? '')
    } else if (!getCloudSessionToken()) {
      setAccount(null)
    }
  }, [])
  const reloadCloudMe = useCallback(async () => {
    if (!isCloudBuild() || profile === 'offline') return
    if (profile !== 'selfhost' && !legalOk) return
    if (!getCloudSessionToken()) return
    try {
      const me = await cloudGetMe()
      applyCloudMe(me)
    } catch (err) {
      onError?.(formatUnknownError(err))
    }
  }, [applyCloudMe, onError, profile, legalOk])
  const bindPhoneSubmit = useCallback(
    (bind: { canSubmit: boolean; submit: () => void }) => {
      phoneSubmitRef.current = bind.submit
      setPhoneCanSubmit(bind.canSubmit)
    },
    [],
  )
  const [billingHealthReady, setBillingHealthReady] = useState(false)
  const [fusionProbeSettled, setFusionProbeSettled] = useState(false)
  const [oauthProviders, setOauthProviders] = useState<Array<'google' | 'apple'>>([])
  const [googleClientId, setGoogleClientId] = useState('')
  const [oauthGoogleKnown, setOauthGoogleKnown] = useState<boolean | null>(
    () => slotSnap.oauthGoogle,
  )
  const [oauthAppleKnown, setOauthAppleKnown] = useState<boolean | null>(
    () => slotSnap.oauthApple,
  )
  const [fusionReady, setFusionReady] = useState(false)
  const { surface: methodSurface, phoneAuthMethod, retryMethods } =
    usePhoneLoginMethod(fusionReady, legalOk || profile === 'selfhost')
  // The carrier page cannot take a store-review fixed code, so the one-tap
  // surface offers our own code form; opening it swaps the surface to 'sms'.
  const [codeLoginOpen, setCodeLoginOpen] = useState(false)
  const phoneLoginSurface: PhoneLoginSurface =
    FUSION_CARRIER_LOGIN_BUILD &&
    isFusionReadySurface(methodSurface) &&
    codeLoginOpen
      ? { kind: 'sms' }
      : methodSurface
  const phoneBodySurface: PhoneLoginSurface =
    phoneLoginSurface.kind === 'loading'
      ? FUSION_CARRIER_LOGIN_BUILD
        ? fusionCarrierPendingSurface()
        : { kind: 'sms' }
      : phoneLoginSurface
  const [fusionInviteCode, setFusionInviteCode] = useState('')
  const { cancel: cancelPendingLogin } = consentGate
  useEffect(() => {
    if (accountCloudStatus !== 'error' && accountCloudStatus !== 'unavailable') return
    // A retry may change the factor or close registration. Do not resume a
    // previous password reset, registration, or action awaiting consent.
    cancelPendingLogin()
    setPasswordPane('signIn')
    setPassword('')
    setShowPassword(false)
    setEmailCode('')
    setAge16(false)
    setAgeAttention(false)
    setCodeLoginOpen(false)
    setFusionInviteCode('')
    setFusionNotice(null)
    setPhoneCanSubmit(false)
    phoneSubmitRef.current = () => {}
  }, [accountCloudStatus, cancelPendingLogin])
  const authChrome = resolveAccountAuthChrome({
    loginFactor,
    publicRegister: publicRegister === true,
    registrationOpen:
      seatNotice === 'full' || seatNotice === 'closed' ? false : undefined,
    requiresInvite: requiresInvite === true,
    requiresSms: loginRequiresSms === true,
    oauthProviders,
    googleClientId,
    nativeApple: isIosShell() || isMacShell(),
  })
  canRegisterForEmailOtpRef.current = authChrome.canRegister
  const emailRegisterEntry =
    profile !== 'selfhost' &&
    authChrome.allowPassword &&
    publicRegister !== false &&
    seatNotice !== 'full' &&
    seatNotice !== 'closed'
  // Before the first config, keep the action in place without offering a closed registration.
  const registrationPending = emailRegisterEntry && publicRegister == null && !factorSettled
  const showAgeConsent =
    authChrome.showAgeGate ||
    (passwordPane === 'register' && emailRegisterEntry)
  const [paymentProvider, setPaymentProvider] = useState('')
  const [billingAccess, setBillingAccess] = useState<'open' | 'closed'>('closed')
  const externalCheckoutChannel = externalCheckoutAccountRowsVisible(
    EXTERNAL_CHECKOUT_SLOT_PROBE,
  )
  const externalCheckoutLive = externalCheckoutAccountRowsVisible({
    paymentProvider,
    billingAccess,
  })
  const [selfhostLogin, setSelfhostLogin] = useState<
    'pending' | 'pair' | 'password' | 'error'
  >(() => {
    if (profile !== 'selfhost') return 'pending'
    if (!getSelfhostApiBase()) return 'error'
    return slotSnap.selfhostLogin ?? 'pending'
  })
  const [selfhostLoginEpoch, setSelfhostLoginEpoch] = useState(0)

  useEffect(() => subscribeCloudSession(() => {
    const token = Boolean(getCloudSessionToken())
    setHasToken(token)
    const cached = loadCachedCloudAccount()
    if (cached) setAccount(cached)
    else if (!token) setAccount(null)
  }), [])

  useEffect(() => {
    if (!hasToken) return undefined
    return onBillingReturn(() => {
      void reloadCloudMe()
    })
  }, [hasToken, reloadCloudMe])

  useEffect(() => {
    let cancelled = false
    const probe = () => {
      if (cancelled) return true
      if (!FUSION_CARRIER_LOGIN_BUILD || !fusionAuthAvailable()) {
        setFusionReady(false)
        return false
      }
      setFusionReady(true)
      setFusionProbeSettled(true)
      return true
    }
    // Bridge can appear after first paint; one-shot mount left 登录 stuck disabled.
    if (probe()) return () => {
      cancelled = true
    }
    const timers = [100, 300, 800, 2000].map((ms) =>
      window.setTimeout(() => {
        if (probe()) timers.forEach((id) => window.clearTimeout(id))
      }, ms),
    )
    const settle = window.setTimeout(() => {
      if (!cancelled) setFusionProbeSettled(true)
    }, 2000)
    return () => {
      cancelled = true
      window.clearTimeout(settle)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [])

  useEffect(() => {
    if (!isCloudBuild() || profile === 'offline') {
      setMeSettled(true)
      setFactorSettled(true)
      setBillingHealthReady(true)
      return
    }
    let cancelled = false
    const cached = loadCachedCloudAccount()
    if (cached) {
      setAccount(cached)
      setDisplayName(cached.displayName ?? '')
    }
    setHasToken(Boolean(getCloudSessionToken()))
    if (!cached && !getCloudSessionToken()) {
      setMeSettled(true)
    }
    // GET /v1/me is the session identity read: it runs whenever a token
    // exists, including before legal reconsent. Public-config / health stay
    // deferred. A slow health probe must not drop a resolved account.
    type MeProbe = { account: CloudAccount | null; wipeDeadTicket: boolean }
    const gen = meProbeGen.current
    const meProbePromise: Promise<MeProbe> = getCloudSessionToken()
      ? cloudGetMe()
          .then((account) => ({
            account,
            wipeDeadTicket:
              account == null && Boolean(getCloudSessionToken()),
          }))
          .catch(
            (): MeProbe => ({
              account: null,
              wipeDeadTicket: false,
            }),
          )
      : Promise.resolve({ account: null, wipeDeadTicket: false })
    // Cap unblocks refresh. Sign-out is already available; a late /v1/me
    // still applies unless sign-out has moved the generation.
    const meSettleTimer = window.setTimeout(() => {
      if (!cancelled && meProbeGen.current === gen) setMeSettled(true)
    }, 8_000)
    void meProbePromise
      .then((meProbe) => {
        if (cancelled || meProbeGen.current !== gen) return
        applyCloudMe(meProbe.account)
        if (meProbe.wipeDeadTicket) {
          setCloudSessionToken(null, 'account_bootstrap_me_null')
          setHasToken(false)
        }
      })
      .finally(() => {
        if (!cancelled && meProbeGen.current === gen) setMeSettled(true)
      })
    void (async () => {
      try {
        // Anonymous bootstrap probes (public-config / health) wait for accepted
        // legal terms. The login checkbox still gates the sign-in action itself;
        // a previous acceptance is enough to resolve the login surface.
        const deferAnonymous =
          profile !== 'selfhost' && !hasLegalAccepted()
        const failClosedPublicAuth = {
          publicRegister: false,
          registrationOpen: true,
          ...accountCloudUnavailableWhenPublicAuthConfigFetchFails(),
        } as Awaited<ReturnType<typeof cloudGetPublicAuthConfig>>
        const [authCfg, health] = await Promise.race([
          Promise.all([
            deferAnonymous
              ? Promise.resolve(failClosedPublicAuth)
              : cloudGetPublicAuthConfig().catch(() => failClosedPublicAuth),
            deferAnonymous
              ? Promise.resolve({
                  ok: false,
                  paymentProvider: '',
                  billingAccess: 'closed' as const,
                })
              : cloudGetHealth().catch(() => ({
                  ok: false,
                  paymentProvider: '',
                  billingAccess: 'closed' as const,
                })),
          ]),
          new Promise<never>((_resolve, reject) => {
            window.setTimeout(
              () => reject(new Error('account-bootstrap-timeout')),
              8_000,
            )
          }),
        ])
        if (cancelled) return
        if (deferAnonymous) {
          // Cached snapshot already drives the form; real config arrives
          // when the effect reruns after the checkbox is accepted.
          setPaymentProvider('')
          setBillingAccess('closed')
          setOauthProviders([])
          setGoogleClientId('')
          return
        }
        setPaymentProvider(
          typeof health.paymentProvider === 'string' ? health.paymentProvider : '',
        )
        setBillingAccess(health.billingAccess === 'open' ? 'open' : 'closed')
        const form = accountLoginFormFromConfig(authCfg)
        if (!form) {
          setSmsEnabled(false)
          return
        }
        const factor = form.loginFactor
        const nextOauthProviders =
          factor === 'email' && Array.isArray(authCfg.oauthProviders)
            ? authCfg.oauthProviders.filter(
                (id): id is 'google' | 'apple' => id === 'google' || id === 'apple',
              )
            : []
        const nextGoogleClientId =
          factor === 'email' && typeof authCfg.googleClientId === 'string'
            ? authCfg.googleClientId
            : ''
        const nextOauthGoogle =
          nextOauthProviders.includes('google') && Boolean(nextGoogleClientId.trim())
        const nextOauthApple =
          nextOauthProviders.includes('apple') &&
          (isIosShell() || isMacShell())
        writeAccountSlotSnapshot({
          ...form,
          oauthGoogle: nextOauthGoogle,
          oauthApple: nextOauthApple,
        })
        setSmsEnabled(form.requiresSms === true)
        if (!accountRegionEnabled) setFrozenForm((current) => current ?? form)
        setOauthGoogleKnown(nextOauthGoogle)
        setOauthAppleKnown(nextOauthApple)
        setOauthProviders(nextOauthProviders)
        setGoogleClientId(nextGoogleClientId)
      } catch {
        /* keep cached account */
      } finally {
        if (!cancelled) {
          setFactorSettled(true)
          setBillingHealthReady(true)
        }
      }
    })()
    return () => {
      cancelled = true
      window.clearTimeout(meSettleTimer)
    }
  }, [applyCloudMe, profile, meEpoch, legalOk, accountCloudCheckedAt, accountRegionEnabled])

  useEffect(() => {
    if (profile !== 'selfhost') return
    const base = getSelfhostApiBase()
    if (!base) {
      if (!selfhostFrozen.current) {
        setSelfhostLogin('error')
        selfhostFrozen.current = true
      }
      return
    }
    let cancelled = false
    fetchMineLanPairFlag(base)
      .then((flag) => {
        if (cancelled) return
        const mode = mineLoginMode(flag) === 'pair' ? 'pair' : 'password'
        writeAccountSlotSnapshot({ selfhostLogin: mode })
        if (!selfhostFrozen.current) {
          setSelfhostLogin(mode)
          selfhostFrozen.current = true
        }
      })
      .catch(() => {
        if (cancelled || selfhostFrozen.current) return
        setSelfhostLogin('error')
        selfhostFrozen.current = true
      })
    return () => {
      cancelled = true
    }
  }, [profile, selfhostLoginEpoch])

  const finishLanLogin = async (user: CloudAccount) => {
    setBusy(true)
    let sessionNavigationStarted = false
    try {
      setAccount(user)
      onMessage?.(t('settings.cloud.account.loginOk'))
      await applyWorkspaceAfterAccount(user, { skipReload: true })
      onSettingsSaved?.(await applyAfterCloudSession())
      applyAfterLoginDestination(takeLoginReturn())
      sessionNavigationStarted = commitSessionNavigationAfterLogin()
    } catch (err) {
      onError?.(formatUnknownError(err, t('errors.cloud.loginFailed')))
    } finally {
      if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
        setBusy(false)
      }
    }
  }

  const passwordAuthMessages = {
    needEmail: t('settings.cloud.account.needEmail'),
    needPassword: t('settings.cloud.account.needPassword'),
    passwordTooShort: t('settings.cloud.account.passwordTooShort'),
    needAge16: t('settings.cloud.account.needAge16'),
    needEmailCode: t('settings.cloud.account.needEmailCode'),
  }

  const remindAgeGate = () => {
    setAgeAttention(true)
    onError?.(t('settings.cloud.account.needAge16'))
    ageRowRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    })
  }

  const runAuth = async (mode: 'login' | 'register') => {
    if (profile === 'offline') {
      onError?.(t('settings.online.err.offline'))
      return
    }
    if (profile === 'selfhost' && !getSelfhostApiBase()) {
      onError?.(t('settings.online.selfhost.needUrl'))
      return
    }
    const blocked = passwordAuthBlockReason({
      email,
      password,
      emailCode,
      mode,
      showAgeGate: showAgeConsent,
      age16,
      requiresEmailCode,
      messages: passwordAuthMessages,
    })
    if (blocked) {
      if (blocked === passwordAuthMessages.needAge16) {
        remindAgeGate()
      } else {
        setAgeAttention(false)
        onError?.(blocked)
      }
      return
    }
    setAgeAttention(false)
    setBusy(true)
    beginLoginDebugAttempt()
    let sessionNavigationStarted = false
    try {
      setCloudEnabled(true)
      const user =
        mode === 'register'
          ? requiresEmailCode
            ? await cloudRegisterWithEmailOtp({
                email: email.trim(),
                password,
                code: emailCode.trim(),
                attestAge16: authChrome.showAgeGate && age16,
              })
            : await cloudRegister(email.trim(), password)
          : requiresEmailCode
            ? await cloudLoginWithEmailOtp({
                email: email.trim(),
                code: emailCode.trim(),
              })
            : await cloudLogin(email.trim(), password)
      setAccount(user)
      onMessage?.(t('settings.cloud.account.loginOk'))
      await applyWorkspaceAfterAccount(user, { skipReload: true })
      onSettingsSaved?.(await applyAfterCloudSession())
      if (profile !== 'selfhost' && isExperienceImproveEnabled()) {
        try {
          await cloudGrantDiagnosticConsent()
        } catch {
          /* optional */
        }
      }
      applyAfterLoginDestination(takeLoginReturn())
      sessionNavigationStarted = commitSessionNavigationAfterLogin()
    } catch (err) {
      reportLoginDebug({
        phase: 'ui',
        code: 'login_failed',
        message: formatUnknownError(err),
      })
      if (!getCloudSessionToken()) {
        try {
          setCloudEnabled(false)
        } catch {
          /* ignore */
        }
      }
      onError?.(formatUnknownError(err, t('errors.cloud.loginFailed')))
    } finally {
      if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
        setBusy(false)
      }
    }
  }

  const runPhoneAuth = async (input: {
    phone: string
    inviteCode?: string
    smsCode?: string
  }) => {
    setBusy(true)
    beginLoginDebugAttempt()
    let sessionNavigationStarted = false
    try {
      setCloudEnabled(true)
      const result = await cloudPhoneLogin(input)
      setAccount(result.user)
      onMessage?.(t('settings.cloud.account.loginOk'))
      await applyWorkspaceAfterAccount(result.user, { skipReload: true })
      onSettingsSaved?.(await applyAfterCloudSession())
      applyAfterLoginDestination(takeLoginReturn())
      sessionNavigationStarted = commitSessionNavigationAfterLogin()
    } catch (err) {
      if (!getCloudSessionToken()) {
        try {
          setCloudEnabled(false)
        } catch {
          /* ignore */
        }
      }
      onError?.(formatUnknownError(err, t('errors.cloud.loginFailed')))
    } finally {
      if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
        setBusy(false)
      }
    }
  }

  const finishSignedIn = async (user: CloudAccount) => {
    setCloudEnabled(true)
    setAccount(user)
    onMessage?.(t('settings.cloud.account.loginOk'))
    await applyWorkspaceAfterAccount(user, { skipReload: true })
    onSettingsSaved?.(await applyAfterCloudSession())
    applyAfterLoginDestination(takeLoginReturn())
    return commitSessionNavigationAfterLogin()
  }

  const runOAuth = async (provider: 'google' | 'apple') => {
    if (authChrome.showAgeGate && !age16) {
      remindAgeGate()
      return
    }
    setAgeAttention(false)
    setBusy(true)
    let sessionNavigationStarted = false
    try {
      const attestAge16 = authChrome.showAgeGate && age16
      const user =
        provider === 'apple'
          ? await cloudLoginWithApple({ attestAge16 })
          : await cloudLoginWithGoogle({
              clientId: googleClientId,
              attestAge16,
            })
      sessionNavigationStarted = await finishSignedIn(user)
    } catch (err) {
      if (!getCloudSessionToken()) {
        try {
          setCloudEnabled(false)
        } catch {
          /* ignore */
        }
      }
      onError?.(formatUnknownError(err, t('errors.cloud.loginFailed')))
    } finally {
      if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
        setBusy(false)
      }
    }
  }

  const runFusionLogin = async () => {
    if (
      FUSION_CARRIER_LOGIN_BUILD &&
      isFusionReadySurface(phoneLoginSurface) &&
      requiresInvite &&
      !inviteCodeInputAcceptable(fusionInviteCode)
    ) {
      return
    }
    setBusy(true)
    setFusionNotice(null)
    let sessionNavigationStarted = false
    try {
      const outcome = await loginWithFusion({
        inviteCode: requiresInvite ? fusionInviteCode.trim() : undefined,
        phoneAppMethod: FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(phoneAuthMethod)
          ? fusionPhoneMethod()
          : undefined,
      })
      if (outcome.status === 'fallback') {
        if (FUSION_CARRIER_LOGIN_BUILD && isFusionPhoneMethod(phoneAuthMethod)) {
          const message = t('errors.cloud.phoneLoginOff')
          setFusionNotice(message)
          onError?.(message)
        }
        return
      }
      if (outcome.status === 'cancelled') {
        const message = t('errors.cloud.fusionCancelled')
        setFusionNotice(message)
        onError?.(message)
        return
      }
      if (outcome.status === 'error') {
        const message = outcome.message || t('errors.cloud.loginFailed')
        setFusionNotice(message)
        onError?.(message)
        return
      }
      setCloudEnabled(true)
      setAccount(outcome.user)
      onMessage?.(t('settings.cloud.account.loginOk'))
      await applyWorkspaceAfterAccount(outcome.user, { skipReload: true })
      onSettingsSaved?.(await applyAfterCloudSession())
      applyAfterLoginDestination(takeLoginReturn())
      sessionNavigationStarted = commitSessionNavigationAfterLogin()
    } catch (err) {
      const message = formatUnknownError(err, t('errors.cloud.loginFailed'))
      setFusionNotice(message)
      onError?.(message)
    } finally {
      if (shouldClearLoginBusyAfterAttempt(sessionNavigationStarted)) {
        setBusy(false)
      }
    }
  }

  if (!isCloudBuild() || profile === 'offline') {
    return (
      <div className="settings-stack">
        <Notice>{t('settings.online.err.offline')}</Notice>
      </div>
    )
  }

  const retryBootstrap = () => {
    setFrozenForm(null)
    selfhostFrozen.current = false
    setMeSettled(false)
    setFactorSettled(false)
    setMeEpoch((n) => n + 1)
  }

  // A token is already this account page. Profile fields fill the same rows.
  if (account || hasToken) {
    return (
      <AccountSignedInPanel
        profile={profile}
        account={account}
        setAccount={setAccount}
        setHasToken={setHasToken}
        legalOk={legalOk}
        setLegalOk={setLegalOk}
        busy={busy}
        setBusy={setBusy}
        loginFactor={loginFactor}
        smsEnabled={smsEnabled}
        openedWithoutAccount={openedWithoutAccount}
        meProbeGen={meProbeGen}
        meSettled={meSettled}
        setMeSettled={setMeSettled}
        billingHealthReady={billingHealthReady}
        externalCheckoutChannel={externalCheckoutChannel}
        externalCheckoutLive={externalCheckoutLive}
        reloadCloudMe={reloadCloudMe}
        retryBootstrap={retryBootstrap}
        displayName={displayName}
        setDisplayName={setDisplayName}
        onOpenLegalDoc={openLegalDoc}
        onMessage={onMessage}
        onError={onError}
      />
    )
  }

  const view = accountPageView({ account, hasToken, settled: meSettled })
  const regionChecking = accountRegionEnabled && accountCloudStatus === 'unknown'
  const bodySlot = accountBodySlot({
    view,
    accountCloud: accountCloudStatus,
    loginFactor,
    factorSettled,
    regionChecking,
  })
  const regionWaiting = bodySlot === 'pending' && regionChecking
  const regionBlocked = bodySlot === 'notice' || bodySlot === 'check-failed'
  const regionGated = regionBlocked || regionWaiting
  const retryRow = (
    <SettingsActionRow
      title={t('settings.common.refresh')}
      disabled={busy}
      onClick={retryBootstrap}
    />
  )

  const showEmailPasswordField = emailAuthShowsPasswordField({
    requiresEmailCode,
    pane: passwordPane,
  })
  const passwordHint =
    profile === 'selfhost'
      ? t('settings.online.selfhost.loginHint')
      : showEmailPasswordField
        ? t('settings.cloud.account.passwordHint')
        : undefined
  const effectiveAuthMethod: 'phone' | 'password' =
    profile === 'selfhost' || authChrome.allowPassword ? 'password' : 'phone'
  const passwordForm = (
    <>
      <FormFieldGroup hint={passwordHint}>
        <FormFieldRow label={t('settings.cloud.account.email')}>
          <TextInput
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            placeholder={t('settings.cloud.account.emailPlaceholder')}
          />
        </FormFieldRow>
        {requiresEmailCode ? (
          <FormFieldRow
            label={t('settings.cloud.account.emailCode')}
            trailing={
              <SmsSendAction
                label={emailSend.label}
                sending={emailSend.sendBusy}
                disabled={
                  busy ||
                  emailSend.sendBusy ||
                  emailSend.cooldown > 0 ||
                  !email.trim()
                }
                onClick={() => {
                  const target = email.trim()
                  consentGate.request(() => {
                    void emailSend.send(target)
                  }, legalRequired)
                }}
              />
            }
          >
            <TextInput
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={t('settings.cloud.account.emailCodePlaceholder')}
              value={emailCode}
              disabled={busy}
              onChange={(e) => setEmailCode(e.target.value)}
            />
          </FormFieldRow>
        ) : null}
        {showEmailPasswordField ? (
          <FormFieldRow
            label={t('settings.cloud.account.password')}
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={
                passwordPane === 'register' ? 'new-password' : 'current-password'
              }
              placeholder={t('settings.cloud.account.passwordPlaceholder')}
            />
          </FormFieldRow>
        ) : null}
      </FormFieldGroup>
      {requiresEmailCode ? (
        <div className="settings-auth-email-help">
          <SmsSendHint
            sendError={emailSend.sendError}
            sendOk={emailSend.sendOk}
          />
          {passwordPane === 'signIn' && effectiveAuthMethod === 'password' ? (
            <button
              type="button"
              className="invite-gate-secondary settings-auth-forgot"
              disabled={busy}
              onClick={() => setPasswordPane('forgot')}
            >
              {t('settings.cloud.account.forgotPassword')}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  )
  const finishEmailAuthSession = async (user: CloudAccount, okKey: string) => {
    setAccount(user)
    onMessage?.(t(okKey))
    await applyWorkspaceAfterAccount(user, { skipReload: true })
    onSettingsSaved?.(await applyAfterCloudSession())
    if (profile !== 'selfhost' && isExperienceImproveEnabled()) {
      try {
        await cloudGrantDiagnosticConsent()
      } catch {
        /* optional */
      }
    }
    applyAfterLoginDestination(takeLoginReturn())
    return commitSessionNavigationAfterLogin()
  }

  return (
    <div
      className="settings-auth-stage"
      ref={authStage}
      data-email-auth={
        profile !== 'selfhost' && effectiveAuthMethod === 'password' &&
        passwordPane !== 'forgot' && !regionGated ? true : undefined
      }
    >
      <div className="settings-stack settings-auth-column">
        {isPlayerBuild() ? null : (
          <div className="settings-auth-brand">
            <div className="settings-auth-logo" aria-hidden="true">
              <BrandLogo />
            </div>
            <p className="settings-auth-brand-name">{t('chrome.brand.mark')}</p>
          </div>
        )}
        {profile === 'selfhost' ? (
          <div className="settings-auth-selfhost-slot">
            {view === 'loading' || (view !== 'retry' && selfhostLogin === 'pending') ? (
              <SettingsPendingRow />
            ) : view === 'retry' ? (
              retryRow
            ) : selfhostLogin === 'pair' ? (
              <MineLanPairPanel
                apiBase={getSelfhostApiBase() || ''}
                onAccepted={(user) => void finishLanLogin(user)}
              />
            ) : selfhostLogin === 'password' ? (
              <>
                <div className="settings-auth-form">{passwordForm}</div>
                <AccountAuthFooter
                  busy={busy}
                  view={view}
                  profile={profile}
                  passwordPane={passwordPane}
                  setPasswordPane={setPasswordPane}
                  requiresEmailCode={requiresEmailCode}
                  requiresInvite={requiresInvite}
                  loginFactor={loginFactor}
                  accountCloudStatus={accountCloudStatus}
                  effectiveAuthMethod={effectiveAuthMethod}
                  phoneLoginSurface={phoneLoginSurface}
                  methodSurface={methodSurface}
                  phoneCanSubmit={phoneCanSubmit}
                  phoneSubmitRef={phoneSubmitRef}
                  codeLoginOpen={codeLoginOpen}
                  setCodeLoginOpen={setCodeLoginOpen}
                  googleClientId={googleClientId}
                  oauthGoogleKnown={oauthGoogleKnown}
                  oauthAppleKnown={oauthAppleKnown}
                  fusionInviteCode={fusionInviteCode}
                  loginRequiresSms={loginRequiresSms}
                  authChrome={authChrome}
                  emailRegisterEntry={emailRegisterEntry}
                  consentGate={consentGate}
                  legalRequired={legalRequired}
                  runAuth={runAuth}
                  runFusionLogin={runFusionLogin}
                  runOAuth={runOAuth}
                />
              </>
            ) : (
              <>
                <Notice tone="error">
                  {t('settings.online.selfhost.lanModeUnknown')}
                </Notice>
                <Button
                  variant="primary"
                  onClick={() => {
                    selfhostFrozen.current = false
                    setSelfhostLogin('pending')
                    setSelfhostLoginEpoch((n) => n + 1)
                  }}
                >
                  {t('settings.online.selfhost.lanRetry')}
                </Button>
              </>
            )}
          </div>
        ) : regionGated ? (
          <div className="settings-auth-form">
            {regionWaiting ? (
              <SettingsPendingRow />
            ) : (
              <AccountCloudAvailabilityNotice
                status={bodySlot === 'notice' ? 'unavailable' : 'error'}
                message={accountCloudMessage}
                refreshing={accountCloudRefreshing}
                onRefresh={() => void refreshAccountCloud(true)}
              />
            )}
          </div>
        ) : (
          <>
            {effectiveAuthMethod === 'phone' ? (
              <>
                {seatNotice === 'full' ? (
                  <Notice tone="neutral">{t('errors.cloud.usersFull')}</Notice>
                ) : null}
                {seatNotice === 'closed' ? (
                  <Notice tone="neutral">{t('errors.cloud.registrationClosed')}</Notice>
                ) : null}
              </>
            ) : null}
            {passwordPane === 'forgot' && requiresEmailCode ? (
              <div className="settings-auth-form">
                <AccountEmailForgotPanel
                  email={email}
                  onEmailChange={setEmail}
                  busy={busy}
                  onBusyChange={setBusy}
                  gatedSend={(action) =>
                    consentGate.request(action, legalRequired)
                  }
                  onBack={() => setPasswordPane('signIn')}
                  onError={onError}
                  onSuccess={async (user) => {
                    setCloudEnabled(true)
                    await finishEmailAuthSession(
                      user,
                      'settings.cloud.account.resetOk',
                    )
                  }}
                />
              </div>
            ) : (
              <>
                <div className="settings-auth-form">
                  {bodySlot === 'retry' ? (
                    retryRow
                  ) : effectiveAuthMethod === 'phone' ? (
                    phoneBodySurface.kind === 'off' ? (
                      <Notice tone="neutral">
                        {t('errors.cloud.phoneLoginOff')}
                      </Notice>
                    ) : phoneBodySurface.kind === 'methods_error' ? (
                      <div className="settings-stack">
                        <Notice tone="error">
                          {phoneBodySurface.kind === 'methods_error'
                            ? phoneBodySurface.message
                            : ''}
                        </Notice>
                        <Button
                          variant="primary"
                          disabled={busy}
                          onClick={retryMethods}
                        >
                          {t('settings.cloud.account.retry')}
                        </Button>
                      </div>
                    ) : (FUSION_CARRIER_LOGIN_BUILD &&
                      isFusionReadySurface(phoneBodySurface)) ||
                      (FUSION_CARRIER_LOGIN_BUILD &&
                        isFusionUnavailableSurface(phoneBodySurface)) ? (
                      <>
                        <div
                          className="settings-auth-fusion-hint"
                          aria-busy={
                            !fusionProbeSettled && !fusionNotice
                              ? true
                              : undefined
                          }
                        >
                          {fusionNotice ? (
                            <Notice tone="warn" flush>
                              <p>{fusionNotice}</p>
                            </Notice>
                          ) : fusionProbeSettled && !fusionReady ? (
                            <Notice tone="neutral" flush>
                              <p>{t('errors.cloud.fusionNeedOfficialApp')}</p>
                            </Notice>
                          ) : null}
                        </div>
                        {requiresInvite === true ? (
                          <FormFieldGroup>
                            <FormFieldRow
                              label={t('chrome.inviteGate.codeLabel')}
                            >
                              <TextInput
                                inputMode="text"
                                autoCapitalize="characters"
                                autoCorrect="off"
                                autoComplete="off"
                                spellCheck={false}
                                maxLength={INVITE_CODE_MAX_LEN}
                                placeholder={t(
                                  'chrome.inviteGate.codePlaceholder',
                                )}
                                value={fusionInviteCode}
                                disabled={busy || !fusionReady}
                                onChange={(e) =>
                                  setFusionInviteCode(
                                    normalizeInviteCodeInput(e.target.value),
                                  )
                                }
                              />
                            </FormFieldRow>
                          </FormFieldGroup>
                        ) : null}
                      </>
                    ) : (
                      <PhoneAuthFields
                        hideSubmit
                        busy={busy}
                        requiresInvite={requiresInvite === true}
                        requiresSms={loginRequiresSms === true}
                        onSubmit={(input) => void runPhoneAuth(input)}
                        onSendCode={(phone) => cloudSendPhoneCode(phone)}
                        onSendError={(msg) => onError?.(msg)}
                        onBindSubmit={bindPhoneSubmit}
                        gatedSmsSend={(action) =>
                          consentGate.request(action, legalRequired)
                        }
                      />
                    )
                  ) : (
                    passwordForm
                  )}
                </div>
                <div className="settings-auth-consents">
                  {showAgeConsent ? (
                    <div
                      ref={ageRowRef}
                      className={`settings-check-row legal-consent-row${
                        busy ? ' is-disabled' : ''
                      }${ageAttention ? ' is-attention' : ''}`}
                      data-testid="age16-consent"
                      onClick={(event) => {
                        if (busy) return
                        const target = event.target
                        if (!(target instanceof Element)) return
                        if (target.closest('button, a, input, label')) return
                        setAge16(!age16)
                        setAgeAttention(false)
                      }}
                    >
                      <input
                        id={ageInputId}
                        type="checkbox"
                        className="legal-consent-checkbox"
                        checked={age16}
                        disabled={busy}
                        aria-required="true"
                        onChange={(event) => {
                          setAge16(event.target.checked)
                          setAgeAttention(false)
                        }}
                        data-testid="age16-consent-checkbox"
                      />
                      <span className="legal-consent-text">
                        <label
                          htmlFor={ageInputId}
                          className="legal-consent-prefix"
                        >
                          {t('settings.cloud.account.age16')}
                        </label>
                      </span>
                    </div>
                  ) : effectiveAuthMethod === 'password' ? (
                    <div className="settings-auth-registration-status" role="status">
                      {seatNotice === 'full'
                        ? t('settings.cloud.account.registrationFull')
                        : seatNotice === 'closed' || publicRegister === false
                          ? t('settings.cloud.account.registrationClosed')
                          : null}
                    </div>
                  ) : null}
                  <LegalConsentRow
                    checked={legalOk}
                    onCheckedChange={(checked) => {
                      setLegalAccepted(checked)
                      setLegalOk(checked)
                    }}
                    onOpenDoc={openLegalDoc}
                    disabled={busy}
                    attention={consentGate.highlighted}
                    rowRef={consentGate.rowRef}
                  />
                  <ExperienceConsentRow
                    checked={experienceOk}
                    onCheckedChange={(checked) => {
                      setExperienceImproveEnabled(checked)
                      setExperienceOk(checked)
                    }}
                    disabled={busy}
                  />
                </div>
                <AccountAuthFooter
                  busy={busy}
                  view={view}
                  profile={profile}
                  passwordPane={passwordPane}
                  setPasswordPane={setPasswordPane}
                  requiresEmailCode={requiresEmailCode}
                  requiresInvite={requiresInvite}
                  loginFactor={loginFactor}
                  accountCloudStatus={accountCloudStatus}
                  effectiveAuthMethod={effectiveAuthMethod}
                  phoneLoginSurface={phoneLoginSurface}
                  methodSurface={methodSurface}
                  phoneCanSubmit={phoneCanSubmit}
                  phoneSubmitRef={phoneSubmitRef}
                  codeLoginOpen={codeLoginOpen}
                  setCodeLoginOpen={setCodeLoginOpen}
                  googleClientId={googleClientId}
                  oauthGoogleKnown={oauthGoogleKnown}
                  oauthAppleKnown={oauthAppleKnown}
                  fusionInviteCode={fusionInviteCode}
                  loginRequiresSms={loginRequiresSms}
                  authChrome={authChrome}
                  emailRegisterEntry={registrationPending ? undefined : emailRegisterEntry}
                  consentGate={consentGate}
                  legalRequired={legalRequired}
                  runAuth={runAuth}
                  runFusionLogin={runFusionLogin}
                  runOAuth={runOAuth}
                />
              </>
            )}
          </>
        )}
      </div>
      <LoginConsentDialog
        open={!regionGated && consentGate.phase === 'prompt'}
        onCancel={consentGate.cancel}
        onAgree={() =>
          consentGate.agree(() => {
            setLegalAccepted(true)
            setLegalOk(true)
          })
        }
        onOpenDoc={openLegalDoc}
      />
    </div>
  )
}
