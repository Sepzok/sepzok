import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AccountAuthFooter } from './AccountAuthFooter.tsx'
import { resolveAccountAuthChrome } from '../../lib/settings/accountAuthChrome.ts'
import { AccountSignedInPanel } from './AccountSignedInPanel.tsx'
import { accountBodySlot, accountPageView } from '../../lib/settings/accountPageView.ts'

const page = [
  readFileSync(new URL('./OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')
const phoneForms = readFileSync(new URL('./AccountPhoneForms.tsx', import.meta.url), 'utf8')
const hook = readFileSync(
  new URL('../../lib/cloud/usePhoneLoginMethod.ts', import.meta.url),
  'utf8',
)
const settingsPage = readFileSync(
  new URL('../../../plugins/cloud-api/web/pages/OnlineAccountSettingsPage.tsx', import.meta.url),
  'utf8',
)

describe('account settings slots stay put', () => {
  it('decides the first frame from synchronous facts', () => {
    assert.match(page, /useState\(readAccountSlotSnapshot\)/)
    assert.match(
      page,
      /useState<CloudAccount \| null>\(\(\) =>\s*loadCachedCloudAccount\(\)/,
    )
    assert.match(page, /useState\(\(\) => Boolean\(getCloudSessionToken\(\)\)\)/)
    assert.doesNotMatch(page, /useEffect\(\(\) => \{\s*[^}]*readAccountSlotSnapshot/)
    assert.match(hook, /const cachedMethod = readAccountSlotSnapshot\(\)\.phoneMethod/)
    assert.match(hook, /useState\(cachedMethod == null\)/)
    assert.match(hook, /methodsLoading && !phoneAuthMethod/)
    const effectAt = hook.indexOf('useEffect(() =>')
    const effect = hook.slice(effectAt, hook.indexOf('const surface'))
    assert.ok(effectAt !== -1)
    assert.doesNotMatch(effect, /setMethodsLoading\(true\)/)
    assert.match(effect, /if \(methodRef\.current == null\) setPhoneAuthMethod/)
  })

  it('does not swap the whole page while a slot is empty', () => {
    assert.doesNotMatch(page, /factorReady/)
    assert.doesNotMatch(page, /methodsLoading/)
    assert.doesNotMatch(page, /if\s*\(\s*!factorReady\s*\)/)
    assert.doesNotMatch(page, /if\s*\(\s*view === 'loading'\s*\)\s*\{/)
    assert.doesNotMatch(page, /if\s*\(\s*view === 'retry'\s*\)\s*\{/)
    assert.doesNotMatch(page, /if\s*\(\s*!accountCloudAvailable/)
    assert.doesNotMatch(
      page,
      /settings-section-preview">\{t\('settings\.common\.loading'\)\}/,
    )
    assert.match(page, /accountBodySlot\(/)
    assert.match(page, /phoneBodySurface/)
    assert.doesNotMatch(page, /kind === 'loading'[\s\S]{0,220}<SettingsPendingRow/)
    assert.match(page, /<PhoneAuthFields/)
    assert.match(page, /<SettingsPendingRow/)
    assert.match(page, /settings-auth-slot-reserved/)
    assert.match(
      page,
      /codeLoginReserve =[\s\S]{0,360}phoneLoginSurface\.kind === 'loading'/,
    )
    assert.match(page, /syncAccountLoginFactor\(/)
    const authCss = readFileSync(
      new URL('../../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    assert.match(
      authCss,
      /\.settings-auth-slot-reserved\s*\{[^}]*visibility:\s*hidden/,
    )
    assert.equal(
      accountBodySlot({
        view: accountPageView({ account: null, hasToken: true, settled: false }),
        accountCloud: 'available',
        loginFactor: 'sms',
        factorSettled: true,
      }),
      'pending',
    )
    // Leftover token stays on retry. The credential form is the signed-out slot.
    assert.equal(
      accountBodySlot({
        view: accountPageView({ account: null, hasToken: true, settled: true }),
        accountCloud: 'available',
        loginFactor: 'email',
        factorSettled: true,
      }),
      'retry',
    )
  })

  it('labels the Play balance-only row as a credit viewer', () => {
    assert.match(page, /VITE_CHANNEL_ID === 'android-intl-store' && !inAppStoreSubscribeVisible\(\)\s*\? 'settings\.online\.preferCloud\.officialQuota'\s*: 'settings\.cloud\.account\.pointsClaim'/)
  })

  it('keeps a session token off the sign-in stage', () => {
    assert.doesNotMatch(page, /if \(hasToken\) \{/)
    const tokenAt = page.indexOf('if (account || hasToken)')
    const afterAt = page.indexOf('const showEmailPasswordField')
    assert.ok(tokenAt !== -1 && afterAt > tokenAt)
    // The signed-in view itself now lives in AccountSignedInPanel.tsx.
    const restore = page.slice(page.indexOf('export function AccountSignedInPanel'))
    assert.match(restore, /settings-stack/)
    assert.match(restore, /settings\.cloud\.account\.signedIn/)
    assert.match(restore, /settings\.cloud\.account\.displayName/)
    assert.match(restore, /settings\.cloud\.account\.pointsClaim/)
    assert.match(restore, /disabled=\{busy \|\| !account\}/)
    assert.match(restore, /settings\.common\.refresh/)
    assert.match(restore, /disabled=\{busy \|\| !meSettled\}/)
    const refreshAt = restore.indexOf('settings.common.refresh')
    const deleteAt = restore.indexOf('settings.cloud.account.delete')
    assert.ok(deleteAt !== -1 && refreshAt > deleteAt)
    assert.match(restore, /settings\.cloud\.account\.logout/)
    assert.match(
      restore,
      /title=\{t\('settings\.cloud\.account\.logout'\)\}\s*disabled=\{busy\}/,
    )
    assert.doesNotMatch(restore, /disabled=\{busy \|\| !meProbeDone\}/)
    assert.doesNotMatch(restore, /settings-auth-stage|PhoneAuthFields|passwordForm/)
    // Identity read follows the token, not the anonymous-config deferral.
    const meAt = page.indexOf('const meProbePromise')
    const deferAt = page.indexOf('const deferAnonymous')
    assert.ok(meAt !== -1 && deferAt > meAt)
    assert.match(
      page.slice(meAt, deferAt),
      /getCloudSessionToken\(\)[\s\S]*cloudGetMe\(\)/,
    )
    // A hung /v1/me unblocks sign-out at 8s, and that sign-out drops the late result.
    const timerAt = page.indexOf('const meSettleTimer')
    assert.ok(timerAt !== -1 && timerAt > meAt && timerAt < deferAt)
    assert.match(page.slice(timerAt, timerAt + 280), /setMeSettled\(true\)/)
    assert.doesNotMatch(page, /meProbeDone/)
    const logoutAt = restore.indexOf('settings.cloud.account.logout')
    const logoutTail = restore.slice(logoutAt)
    assert.ok(logoutTail.indexOf('meProbeGen.current += 1') < logoutTail.indexOf('cloudLogout()'))
    // Security rows keep the same height as the closed group: email one, phone two.
    assert.match(restore, /openedWithoutAccount\.current && loginFactor != null/)
    const securityAt = restore.indexOf(") : loginFactor === 'email' ? (")
    assert.ok(securityAt !== -1)
    const security = restore.slice(securityAt, securityAt + 500)
    assert.match(security, /<SettingsPendingRow \/>\s*<\/SettingsGroup>/)
    assert.match(
      security,
      /<SettingsPendingRow className="account-phone" \/>\s*<SettingsPendingRow \/>/,
    )
    assert.match(page.slice(meAt, deferAt), /meProbeGen\.current !== gen/)
  })

  it('public-config bootstrap fails closed without inventing available+no factor', () => {
    assert.match(page, /accountCloudUnavailableWhenPublicAuthConfigFetchFails/)
    assert.match(page, /freezeAccountLoginForm\(current, accountCloudStatus, regionForm\)/)
    assert.match(page, /const loginForm = frozenForm \?\? regionForm \?\? slotSnap/)
    assert.match(
      page,
      /const form = accountLoginFormFromConfig\(authCfg\)\s+if \(!form\) \{[^}]*return\s+\}[\s\S]*writeAccountSlotSnapshot\(\{\s*\.\.\.form,/,
    )
    assert.match(page, /wipeDeadTicket/)
    assert.match(page, /account_bootstrap_me_null/)
    assert.doesNotMatch(
      page,
      /cloudGetPublicAuthConfig\(\)\.catch\([\s\S]*?accountCloudAvailable:\s*true/,
    )
    // Network throw on /v1/me must not wipe; only resolved-null + ticket.
    assert.match(
      page,
      /wipeDeadTicket:\s*account == null && Boolean\(getCloudSessionToken\(\)\)/,
    )
    assert.match(
      page,
      /\.catch\(\s*\(\):\s*MeProbe\s*=>\s*\(\{\s*account:\s*null,\s*wipeDeadTicket:\s*false/,
    )
  })

  it('abandons registration, forgot-password and pending submissions when a region check blocks login', () => {
    const reset = page.match(
      /if \(accountCloudStatus !== 'error' && accountCloudStatus !== 'unavailable'\) return([\s\S]*?)\}, \[accountCloudStatus, cancelPendingLogin\]\)/,
    )?.[1]
    assert.ok(reset)
    assert.match(reset, /setPasswordPane\('signIn'\)/)
    assert.match(reset, /cancelPendingLogin\(\)/)
    assert.match(reset, /setPassword\(''\)/)
    assert.match(reset, /setEmailCode\(''\)/)
    assert.match(reset, /setAge16\(false\)/)
    assert.match(reset, /setCodeLoginOpen\(false\)/)
    assert.match(reset, /setFusionInviteCode\(''\)/)
    assert.match(reset, /setPhoneCanSubmit\(false\)/)
    assert.match(reset, /phoneSubmitRef\.current = \(\) => \{\}/)
  })

  it('keeps extra rows above the account body', () => {
    const extra = settingsPage.indexOf('<SettingsGroup>{extraRows}</SettingsGroup>')
    const account = settingsPage.indexOf('<OnlineAccountPage')
    assert.ok(extra !== -1 && account !== -1)
    assert.ok(extra < account)
  })

  it('signed-in rows come from synchronous facts, never a late-arriving slot', () => {
    const signedAt = page.indexOf('if (account || hasToken)')
    const viewAt = page.indexOf('accountPageView(')
    assert.ok(signedAt !== -1 && viewAt > signedAt)
    const signedIn = page.slice(page.indexOf('export function AccountSignedInPanel'))
    assert.match(signedIn, /settings-stack/)
    assert.doesNotMatch(signedIn, /settings-auth-stage/)
    assert.doesNotMatch(signedIn, /sessionRequiresSms|accountSessionSmsSlot/)
    assert.match(signedIn, /SettingsPendingRow/)
    // Phone security only when the account has a phone and login is not email-only.
    assert.match(
      signedIn,
      /account\.phone && loginFactor !== 'email' \? \(\s*<AccountPhoneSecurity/,
    )
    // Order: nickname, phone group, services (points), logout, delete.
    const nameAt = signedIn.indexOf('settings.cloud.account.displayName')
    const phoneAt = signedIn.indexOf('<AccountPhoneSecurity')
    const pointsAt = signedIn.indexOf('settings.cloud.account.pointsClaim')
    const logoutAt = signedIn.indexOf('cloudLogout(')
    const deleteAt = signedIn.indexOf('settings.cloud.account.delete')
    assert.ok(nameAt !== -1 && phoneAt > nameAt && pointsAt > phoneAt)
    assert.ok(logoutAt > pointsAt && deleteAt > logoutAt)
    // Logout is neutral; delete is the only danger row, in its own group.
    assert.match(
      signedIn,
      /title=\{t\('settings\.cloud\.account\.logout'\)\}\s*disabled=\{busy\}/,
    )
    assert.match(
      signedIn,
      /<\/SettingsGroup>\s*<SettingsGroup>\s*<SettingsActionRow\s*title=\{t\('settings\.cloud\.account\.delete'\)\}\s*danger/,
    )
    // Nickname edits in a dialog, not an inline input on the page.
    assert.match(signedIn, /<Modal[\s\S]*?settings\.cloud\.account\.saveName/)
  })

  it('danger rows keep red text even though the section title sets its own color', () => {
    const css = readSettingsCss()
    // `.settings-section-title` sets color at specificity 0,1,0; the danger rule must be more specific.
    assert.match(
      css,
      /\.settings-action-row\.is-danger\s*,\s*\.settings-action-row\.is-danger \.settings-section-title\s*\{\s*color:/,
    )
  })

  it('phone security keeps its rows in place; forms open below the group', () => {
    assert.doesNotMatch(phoneForms, /mode === 'menu' \?/)
    assert.doesNotMatch(phoneForms, /FormFieldRow label=\{t\('settings\.cloud\.account\.currentPhone'\)\}/)
    assert.match(phoneForms, /<SettingsGroup>\s*\{identityRow\}\s*<SettingsNavRow[\s\S]*?resetPassword/)
    assert.match(page, /loginFactor === 'email'[\s\S]*AccountEmailSecurity/)
    // The SMS switch only toggles enabled state; the rows stay in place.
    assert.equal((phoneForms.match(/disabled=\{busy \|\| !smsEnabled\}/g) ?? []).length, 2)
    assert.match(page, /smsEnabled=\{smsEnabled\}/)
    assert.match(page, /setSmsEnabled\(form\.requiresSms === true\)/)
  })
})

describe('account groups on first paint', () => {
  const noop = () => {}
  function render(loginFactor: 'email' | 'sms', ready: boolean, checkout: boolean, displayName = 'Test Person') {
    const account = ready ? {
      id: 'test-account',
      email: 'account@example.invalid',
      phone: loginFactor === 'sms' ? '13600000001' : undefined,
      displayName,
      plan: 'free',
      quotaLimit: 5000000,
      quotaRemaining: 3000000,
      quotaUsed: 2000000,
      hasDiagnosticConsent: false,
    } : null
    return renderToStaticMarkup(createElement(AccountSignedInPanel, {
      profile: 'official', account, setAccount: noop, setHasToken: noop,
      legalOk: true, setLegalOk: noop, busy: false, setBusy: noop,
      loginFactor, smsEnabled: true, openedWithoutAccount: { current: true },
      meProbeGen: { current: 0 }, meSettled: ready, setMeSettled: noop,
      billingHealthReady: ready, externalCheckoutChannel: checkout,
      externalCheckoutLive: ready && checkout, reloadCloudMe: async () => {},
      retryBootstrap: noop, displayName: '', setDisplayName: noop, onOpenLegalDoc: noop,
    }))
  }

  it('keeps a masked phone on its security row when there is no nickname', () => {
    const html = render('sms', true, false, '')
    assert.doesNotMatch(html, /13600000001/)
    assert.equal(html.match(/136\*\*\*\*0001/g)?.length, 1)
  })

  for (const factor of ['email', 'sms'] as const) {
    it(`reserves ${factor} security and subscription rows before profile data arrives`, () => {
      const pending = render(factor, false, true)
      const loaded = render(factor, true, true)
      for (const html of [pending, loaded]) {
        const [identity, services, logout, deletion] = html.split('</section>')
        assert.match(identity, /account-identity/)
        assert.equal(identity.match(/settings-(nav|pending)-row/g)?.length, factor === 'sms' ? 3 : 2)
        assert.match(services, /account-balance[\s\S]*account-trial/)
        assert.equal(services.match(/settings-(nav|pending)-row/g)?.length, 3)
        assert.match(logout, /class="settings-action-row"/)
        assert.match(deletion, /class="settings-action-row is-danger"/)
      }
      assert.match(pending, /account-identity" disabled/)
      assert.match(pending, /account-balance" disabled/)
      assert.doesNotMatch(loaded, /settings-pending-row|13600000001/)
      assert.equal(loaded.match(/Test Person/g)?.length, 1)
      if (factor === 'sms') assert.equal(loaded.match(/136\*\*\*\*0001/g)?.length, 1)
      assert.doesNotMatch(render(factor, true, false), /account-trial/)
    })
  }
})

describe('email account actions', () => {
  type FooterProps = ComponentProps<typeof AccountAuthFooter>
  function footer(overrides: Partial<FooterProps> = {}) {
    const props: FooterProps = {
      busy: false, view: 'login', profile: 'official', passwordPane: 'signIn',
      setPasswordPane() {}, requiresEmailCode: true, requiresInvite: false,
      loginFactor: 'email', accountCloudStatus: 'available', effectiveAuthMethod: 'password',
      phoneLoginSurface: { kind: 'sms' }, methodSurface: { kind: 'sms' },
      phoneCanSubmit: false, phoneSubmitRef: { current() {} },
      codeLoginOpen: false, setCodeLoginOpen() {}, googleClientId: '',
      oauthGoogleKnown: null, oauthAppleKnown: false, fusionInviteCode: '',
      loginRequiresSms: false,
      authChrome: resolveAccountAuthChrome({ loginFactor: 'email', publicRegister: true }),
      emailRegisterEntry: true, consentGate: { request() {} }, legalRequired: true,
      async runAuth() {}, async runFusionLogin() {}, async runOAuth() {},
      ...overrides,
    }
    const location = Object.getOwnPropertyDescriptor(globalThis, 'location')
    Object.defineProperty(globalThis, 'location', {
      value: new URL('https://example.invalid/'), configurable: true,
    })
    try {
      return renderToStaticMarkup(createElement(AccountAuthFooter, props))
    } finally {
      if (location) Object.defineProperty(globalThis, 'location', location)
      else Reflect.deleteProperty(globalThis, 'location')
    }
  }

  it('keeps registration between sign-in and the reserved or available provider', () => {
    const first = footer()
    const ready = footer({ oauthGoogleKnown: true, googleClientId: 'test' })
    assert.match(first, /settings-auth-slot-reserved/)
    assert.doesNotMatch(ready, /settings-auth-slot-reserved/)
    for (const html of [first, ready, footer({ requiresEmailCode: false })]) {
      assert.match(html, /btn-primary.*settings-auth-alternative.*account-register.*Google/)
    }
    const pending = footer({ emailRegisterEntry: undefined })
    assert.match(page, /data-email-auth=\{\s*profile !== 'selfhost' && effectiveAuthMethod === 'password'/)
    const css = readFileSync(new URL('../../styles/settings-auth.css', import.meta.url), 'utf8')
    assert.match(css, /\.settings-auth-stage\[data-email-auth\]\s*\{[^}]*justify-content:\s*flex-start/)
    assert.match(pending, /btn-primary.*settings-auth-alternative.*account-register.*Google/)
    assert.match(pending, /<button(?=[^>]*account-register)[^>]*disabled/)
    assert.match(page, /showAgeConsent \? [\s\S]*?settings-auth-registration-status[\s\S]*?<LegalConsentRow/)
    assert.match(footer({ busy: true }), /<button(?=[^>]*account-register)[^>]*disabled/)
  })

  it('omits registration when closed or full and never duplicates the submit action', () => {
    for (const cfg of [{ publicRegister: false }, { publicRegister: true, registrationOpen: false }]) {
      const authChrome = resolveAccountAuthChrome({ loginFactor: 'email', ...cfg })
      assert.doesNotMatch(footer({ authChrome, emailRegisterEntry: false }), /account-register/)
    }
    assert.doesNotMatch(footer({ passwordPane: 'register' }), /account-register/)
    assert.equal(footer({ passwordPane: 'forgot' }), '')
    assert.match(page, /<\/FormFieldGroup>\s*\{requiresEmailCode \? \(\s*<div className="settings-auth-email-help">[\s\S]*?settings-auth-forgot[\s\S]*?settings-auth-consents/)
  })
})
