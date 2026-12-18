import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import { readSettingsCss } from '../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const css = readComponentsCss()
const group = readFileSync(new URL('./FormFieldGroup.tsx', import.meta.url), 'utf8')
const invite = readFileSync(new URL('../views/InviteGateView.tsx', import.meta.url), 'utf8')
const phone = readFileSync(new URL('./PhoneAuthFields.tsx', import.meta.url), 'utf8')
const account = [
  readFileSync(new URL('./online-settings/OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./online-settings/AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./online-settings/AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')
const brandLogo = readFileSync(new URL('./BrandLogo.tsx', import.meta.url), 'utf8')

describe('compact login field group', () => {
  it('keeps label and input on one grid row inside one bordered group', () => {
    assert.match(css, /\.form-field-group\s*\{[\s\S]*grid-template-columns:\s*auto minmax\(0,\s*1fr\) auto/)
    // Chromium 97 floor: explicit tracks first; subgrid only under @supports.
    assert.match(
      css,
      /\.form-field-row\s*\{[\s\S]*grid-template-columns:\s*auto minmax\(0,\s*1fr\) auto/,
    )
    assert.match(
      css,
      /@supports\s*\(grid-template-columns:\s*subgrid\)\s*\{[\s\S]*\.form-field-row\s*\{[\s\S]*grid-template-columns:\s*subgrid/,
    )
    assert.match(css, /\.form-field-row\s*\{[\s\S]*grid-column:\s*1\s*\/\s*-1/)
    assert.match(css, /\.form-field-row \+ \.form-field-row\s*\{[\s\S]*border-top/)
    assert.doesNotMatch(css, /\.form-field-row\s*\{[^}]*flex-direction:\s*column/)
    assert.match(css, /\.form-field-group\s*\{[^}]*overflow:\s*visible/)
    assert.match(
      css,
      /\.form-field-row-control\s*\{[\s\S]*grid-column:\s*2\s*\/\s*-1/,
    )
    assert.match(
      css,
      /\.form-field-row\.has-trailing \.form-field-row-control\s*\{[\s\S]*grid-column:\s*2\s*;/,
    )
    assert.match(group, /trailing \? 'form-field-row has-trailing' : 'form-field-row'/)
    assert.doesNotMatch(css, /\.invite-gate-page \.form-field-row-control/)
    assert.doesNotMatch(
      css,
      /\.form-field-row \.field-input\s*\{[^}]*text-overflow:\s*ellipsis/,
    )
    assert.match(group, /form-field-row-label/)
    assert.match(group, /htmlFor/)
  })

  it('wires login and register surfaces to the group, not stacked Field', () => {
    assert.match(invite, /<FormFieldGroup>/)
    assert.match(invite, /FormFieldRow label=\{t\('chrome\.inviteGate\.phoneLabel'\)\}/)
    assert.match(invite, /FormFieldRow label=\{t\('chrome\.inviteGate\.codeLabel'\)\}/)
    assert.match(invite, /FormFieldRow[\s\S]*inviteGate\.smsLabel/)
    assert.doesNotMatch(invite, /<Field label=/)
    assert.match(phone, /<FormFieldGroup>/)
    assert.doesNotMatch(phone, /<Field label=/)
    assert.match(account, /emailAuthShowsPasswordField/)
    assert.match(account, /showEmailPasswordField/)
    assert.match(account, /FormFieldGroup hint=\{passwordHint\}/)
    assert.match(account, /FormFieldRow label=\{t\('settings\.cloud\.account\.email'\)\}/)
    assert.match(
      account,
      /showEmailPasswordField \? \([\s\S]*settings\.cloud\.account\.password/,
    )
    assert.match(account, /settings\.cloud\.account\.emailCode/)
    assert.match(account, /requiresEmailCode[\s\S]*SmsSendAction/)
    assert.match(account, /cloudSendEmailCode|cloudLoginWithEmailOtp/)
    assert.doesNotMatch(account, /SettingsToggleRow[\s\S]*settings\.cloud\.account\.age16/)
    assert.match(account, /data-testid="age16-consent"/)
    assert.match(account, /passwordAuthBlockReason/)
    assert.doesNotMatch(
      account,
      /disabled=\{[\s\S]*showAgeGate && !age16/,
    )
    assert.match(css, /\.field\s*\{[\s\S]*flex-direction:\s*column/)
  })

  it('keeps password off OTP sign-in; register opens a pane instead of submitting blind', () => {
    assert.match(account, /EmailAuthPasswordPane/)
    assert.match(account, /emailAuthShowsPasswordField/)
    assert.match(
      account,
      /requiresEmailCode \? \([\s\S]*?setPasswordPane\('register'\)[\s\S]*?settings\.cloud\.account\.register/,
    )
    assert.match(
      account,
      /passwordPane === 'register' && requiresEmailCode \? \([\s\S]*?runAuth\('register'\)/,
    )
    assert.match(account, /settings\.cloud\.account\.backToSignIn/)
  })

  it('shows one official login method at a time, without session-details on this page', () => {
    assert.match(account, /effectiveAuthMethod === 'phone'/)
    assert.doesNotMatch(account, /settings-auth-switch/)
    assert.doesNotMatch(account, /passwordFallback/)
    assert.doesNotMatch(account, /phoneFallback/)
    assert.doesNotMatch(account, /SessionDetailsConsentRow/)
    assert.doesNotMatch(account, /settings-disclosure/)
    assert.doesNotMatch(
      account,
      /<PhoneAuthFields[\s\S]*<FormFieldGroup hint=\{t\('settings\.cloud\.account\.passwordHint'\)\}>/,
    )
  })

  it('puts legal consent on the sign-in button, not above the form', () => {
    assert.match(account, /hideSubmit/)
    assert.match(account, /settings-auth-footer/)
    assert.match(account, /variant="primary"/)
    assert.match(
      account,
      /settings-auth-form[\s\S]*<PhoneAuthFields[\s\S]*<\/div>\s*<div className="settings-auth-consents">[\s\S]*<LegalConsentRow[\s\S]*<ExperienceConsentRow[\s\S]*<AccountAuthFooter/,
    )
    assert.match(
      account,
      /settings-auth-consents[\s\S]*showAgeConsent[\s\S]*age16-consent[\s\S]*<LegalConsentRow/,
    )
    assert.doesNotMatch(
      account,
      /settings-auth-consents[\s\S]*<AccountAuthFooter[\s\S]*<ExperienceConsentRow/,
    )
    assert.match(
      account,
      /<ExperienceConsentRow[\s\S]*?disabled=\{busy\}\s*\/>\s*<\/div>\s*<AccountAuthFooter/,
    )
    assert.doesNotMatch(phone, /SettingsActionRow/)
  })

  it('aligns the signed-out form on one inset and drops the dead recover path', () => {
    const settingsCss = readFileSync(
      new URL('../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    assert.match(account, /className="settings-auth-form"/)
    assert.match(
      account,
      /selfhostLogin === 'password'[\s\S]*settings-auth-form[\s\S]*\{passwordForm\}/,
    )
    assert.doesNotMatch(
      account,
      /settings-auth-stage[\s\S]*<SettingsGroup>[\s\S]*PhoneAuthFields/,
    )
    assert.doesNotMatch(account, /PhoneRecoverFields|cloudRecoverPhone|cloudSendRecoverCode|phonePane|setPhonePane/)
    assert.doesNotMatch(account, /settings-auth-secondary|settings\.cloud\.account\.recover|backToLogin/)
    assert.match(account, /settings\.cloud\.account\.forgotPassword/)
    assert.match(account, /AccountEmailForgotPanel/)
    assert.match(account, /invite-gate-secondary/)
    assert.doesNotMatch(
      settingsCss,
      /settings-auth-secondary/,
    )
    assert.match(
      settingsCss,
      /\.settings-auth-form\s*\{[^}]*padding-inline:\s*var\(--space-4\)/,
    )
    assert.match(
      settingsCss,
      /\.settings-auth-consents\s*\{[^}]*gap:\s*var\(--space-2\)[^}]*padding-inline:\s*var\(--space-4\)/,
    )
  })

  it('makes send-code and disabled primary share base styles other pages inherit', () => {
    const authCss = readFileSync(
      new URL('../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    assert.match(
      css,
      /\.form-field-row-action\s*\{[^}]*color:\s*var\(--glass-accent\)/,
    )
    assert.match(
      css,
      /\.form-field-row-action:disabled\s*\{[^}]*color:\s*var\(--glass-ink-muted\)[^}]*opacity:\s*1/,
    )
    assert.match(
      authCss,
      /\.btn-primary:disabled:not\(\[data-state='loading'\]\)\s*\{[^}]*background:\s*var\(--color-border\)[^}]*color:\s*var\(--color-text-muted\)/,
    )
    assert.match(
      authCss,
      /\.settings-auth-form,\s*\.settings-auth-consents,\s*\.settings-auth-footer\s*\{[^}]*min-width:\s*0/,
    )
    // Invite gate and phone security share SmsSendAction (class lives in the component).
    assert.match(invite, /SmsSendAction/)
    assert.match(
      readFileSync(
        new URL('./online-settings/AccountPhoneForms.tsx', import.meta.url),
        'utf8',
      ),
      /SmsSendAction/,
    )
    assert.match(
      readFileSync(new URL('./SmsSendAction.tsx', import.meta.url), 'utf8'),
      /form-field-row-action form-field-row-action--sms/,
    )
  })

  it('never lists a settings row that opens the page itself', () => {
    const view = readFileSync(
      new URL('../views/SettingsView.tsx', import.meta.url),
      'utf8',
    )
    assert.match(
      view,
      /const seen = new Set<SettingsPage>\(\[\s*effectivePage,/,
    )
    const accountPage = readFileSync(
      new URL('../../plugins/cloud-api/web/pages/OnlineAccountSettingsPage.tsx', import.meta.url),
      'utf8',
    )
    assert.match(
      accountPage,
      /extraRows\.length > 0 \? <SettingsGroup>\{extraRows\}<\/SettingsGroup> : null/,
    )
    assert.doesNotMatch(
      view,
      /<SettingsGroup>\s*\{onlineConnectionSettingsVisible\(\)\s*\? registryRows\('online-account'/,
    )
    // The stage centers only if its parent fills the page body.
    assert.match(accountPage, /<div className="settings-stack settings-account-body">/)
    const authCss = readFileSync(
      new URL('../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    assert.match(
      authCss,
      /\.settings-stack\.settings-account-body\s*\{[^}]*flex:\s*1 0 auto[^}]*display:\s*flex[^}]*flex-direction:\s*column/,
    )
  })

  it('centers the signed-out block with a brand mark above the form', () => {
    const settingsCss = readSettingsCss()
    const authCss = readFileSync(
      new URL('../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    assert.match(account, /settings-auth-stage/)
    assert.match(account, /settings-auth-logo/)
    assert.match(account, /isPlayerBuild\(\) \? null :/)
    assert.match(account, /<BrandLogo/)
    assert.match(invite, /<BrandLogo/)
    assert.match(brandLogo, /src="\/favicon\.svg"/)
    assert.equal(
      existsSync(
        join(dirname(fileURLToPath(import.meta.url)), '../../public/favicon.svg'),
      ),
      true,
    )
    assert.doesNotMatch(account, /PocketMascot/)
    assert.doesNotMatch(invite, /PocketMascot/)
    assert.doesNotMatch(brandLogo, /PocketMascot/)
    assert.doesNotMatch(brandLogo, /chrome\.brand\.mark/)
    assert.match(
      authCss,
      /\.settings-auth-stage\s*\{[\s\S]*justify-content:\s*center[\s\S]*padding-bottom:\s*clamp/,
    )
    assert.match(account, /settings-auth-brand/)
    assert.match(account, /chrome\.brand\.mark/)
    assert.doesNotMatch(account, /settings\.cloud\.account\.signInLead/)
    assert.match(account, /settings-auth-column/)
    assert.doesNotMatch(account, /PocketMascot/)
    // Each title stays whole; the joiner between titles may break (nowrap on the chunk overflowed).
    assert.doesNotMatch(
      authCss,
      /\.legal-consent-link-chunk\s*\{[^}]*white-space:\s*nowrap/,
    )
    assert.match(
      authCss,
      /\.legal-consent-row \.legal-consent-link\s*\{[^}]*white-space:\s*nowrap/,
    )
    assert.match(
      authCss,
      /\.settings-auth-consents \.legal-consent-text,[\s\S]*?\{[^}]*white-space:\s*normal[^}]*font-size:\s*0\.8125rem[^}]*color:\s*var\(--color-text-muted\)/,
    )
    assert.match(
      authCss,
      /\.settings-auth-stage \.settings-auth-consents,[\s\S]*?\{[^}]*padding-inline:\s*0/,
    )
    assert.match(
      authCss,
      /\.settings-auth-footer > \.btn-primary\[data-state='loading'\]\s*\{[^}]*opacity:\s*1/,
    )
    assert.match(authCss, /@keyframes settings-auth-spin/)
    assert.match(
      settingsCss,
      /\.legal-consent-row \.legal-consent-text\s*\{[^}]*color:\s*var\(--glass-ink\)/,
    )
    assert.match(
      settingsCss,
      /\.settings-subpage-body \{[^}]*padding-inline:\s*var\(--space-4\)/,
    )
    assert.doesNotMatch(settingsCss, /\.settings-auth-stage\s*\{/)
    assert.match(
      settingsCss,
      /\.page\.settings-page\.settings-page-immersed\s*\{[\s\S]*height:\s*100%/,
    )
    assert.doesNotMatch(settingsCss, /display-cast/)
    assert.doesNotMatch(
      settingsCss,
      /\.settings-page-immersed:has\(/,
    )
    assert.match(account, /accountPageView/)
    const signedIn = account.match(
      /if \(account \|\| hasToken\) \{[\s\S]*?\n  \}\n\n  const view = accountPageView/,
    )?.[0]
    assert.ok(signedIn, 'expected signed-in return before accountPageView')
    assert.match(signedIn, /<AccountSignedInPanel/)
    // The signed-in view itself now lives in AccountSignedInPanel.tsx.
    const panel = account.slice(account.indexOf('export function AccountSignedInPanel'))
    assert.match(panel, /settings-stack/)
    assert.doesNotMatch(panel, /settings-auth-stage/)
    assert.match(account, /accountBodySlot\(/)
    assert.match(account, /view === 'loading'/)
    assert.match(account, /view === 'retry'/)
    assert.doesNotMatch(account, /if \(view === 'loading'\) \{\s*return/)
    assert.doesNotMatch(account, /if \(view === 'retry'\) \{\s*return/)
    assert.match(account, /settings-auth-stage/)
  })

  it('paints the email login group as a glass card and keeps the inputs clear', () => {
    const authCss = readFileSync(
      new URL('../styles/settings-auth.css', import.meta.url),
      'utf8',
    )
    const card = authCss.match(
      /\.page\.settings-page \.settings-auth-stage \.form-field-group,[\s\S]*?\.invite-gate-page \.form-field-group \{[^}]*\}/,
    )?.[0]
    assert.ok(card)
    assert.match(card, /background-color:\s*var\(--glass-card-bg\)/)
    assert.match(card, /border-radius:\s*var\(--glass-radius-card\)/)
    assert.match(card, /box-shadow:\s*var\(--glass-card-shadow\)/)
    const glass = readFileSync(
      new URL('../styles/settings/settings-glass.css', import.meta.url),
      'utf8',
    )
    assert.match(glass, /\.page\.settings-page \.field \.field-input/)
    assert.doesNotMatch(glass, /\.page\.settings-page \.field-input,/)
    assert.match(
      authCss,
      /\.settings-auth-footer > \.btn \{[^}]*border-radius:\s*var\(--glass-radius-pill\)/,
    )
    assert.match(
      authCss,
      /\.settings-auth-footer > \.btn-primary\[data-state='loading'\]\s*\{[^}]*background:\s*var\(--glass-primary-bg\)/,
    )
    assert.doesNotMatch(authCss, /border-radius:\s*14px/)
    assert.doesNotMatch(authCss, /backdrop-filter/)
  })

  it('keeps sms send on the verification row for phone-only and invite+sms layouts', () => {
    assert.match(invite, /fields\.showSms[\s\S]*fields\.showSendSms[\s\S]*SmsSendAction/)
    assert.match(phone, /fields\.showSms[\s\S]*fields\.showSendSms[\s\S]*SmsSendAction/)
    assert.match(phone, /usePhoneSmsSend/)
    assert.match(phone, /smsSend\.sendError/)
    assert.match(phone, /<SmsSendHint sendError=\{smsSend\.sendError\} sendOk=\{smsSend\.sendOk\}/)
    assert.doesNotMatch(phone, /smsSend\.sendOk[\s\S]*Notice tone="ok"/)
    assert.doesNotMatch(phone, /void Promise\.resolve\(onSendCode/)
    assert.doesNotMatch(phone, /SettingsActionRow[\s\S]*title=\{t\('chrome\.inviteGate\.sendSms'\)\}/)
  })

  it('shows SMS send results as inline lines, not a boxed notice', () => {
    const hint = readFileSync(new URL('./SmsSendHint.tsx', import.meta.url), 'utf8')
    assert.match(hint, /className="form-field-inline-hint is-error" role="alert"/)
    assert.match(hint, /className="form-field-inline-hint" role="status"/)
    assert.doesNotMatch(hint, /Notice|HostToast|Dialog/)
    const invite = readFileSync(new URL('../views/InviteGateView.tsx', import.meta.url), 'utf8')
    assert.match(invite, /<SmsSendHint[\s\S]*sendError=\{smsSend\.sendError\}/)
    assert.doesNotMatch(invite, /error \|\| smsSend\.sendError/)
    const forms = readFileSync(
      new URL('./online-settings/AccountPhoneForms.tsx', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(forms, /resetSms\.sendOk\s*\?\s*\(|changeSms\.sendOk\s*\?\s*\(/)
    assert.match(forms, /<SmsSendHint sendError=\{resetSms\.sendError\}/)
    assert.match(forms, /<SmsSendHint sendError=\{changeSms\.sendError\}/)
  })
})
