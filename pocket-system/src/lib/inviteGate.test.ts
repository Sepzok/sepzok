import { readComponentsCss } from '../../scripts/lib/read-styles-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  clearInviteGateState,
  getInviteGateState,
  isInviteGateSettled,
  setInviteGateState,
} from './inviteGate.ts'

const inviteView = readFileSync(
  new URL('../views/InviteGateView.tsx', import.meta.url),
  'utf8',
)
const inviteRouter = readFileSync(
  new URL('../app/AppRouter.tsx', import.meta.url),
  'utf8',
)

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('inviteGate', () => {
  afterEach(() => {
    memory.clear()
  })

  it('starts unsettled; skip and redeem settle', () => {
    installLocalStorageMock()
    assert.equal(getInviteGateState(), null)
    assert.equal(isInviteGateSettled(), false)
    setInviteGateState('skipped')
    assert.equal(getInviteGateState(), 'skipped')
    assert.equal(isInviteGateSettled(), true)
    setInviteGateState('redeemed')
    assert.equal(getInviteGateState(), 'redeemed')
    clearInviteGateState()
    assert.equal(isInviteGateSettled(), false)
  })

  it('leads with experience; login stays on the secondary stack', () => {
    assert.match(inviteView, /invite-gate-alt/)
    assert.match(inviteView, /invite-gate-alt-rule/)
    assert.match(inviteView, /inviteGate\.or/)
    assert.match(inviteView, /invite-gate-secondary/)
    assert.match(
      inviteView,
      /variant="primary"[\s\S]{0,200}onClick=\{onSkip\}/,
    )
    assert.match(
      inviteView,
      /className="invite-gate-secondary"[\s\S]*inviteGate\.redeem/,
    )
    assert.doesNotMatch(inviteView, /skipHint/)
    assert.match(inviteView, /fusionCarrierPendingSurface\(\)/)
    assert.doesNotMatch(inviteView, /fusionCarrierLoginBuild|'fusion_ready'|'fusion_unavailable'/)
    assert.doesNotMatch(inviteView, /settings\.common\.loading/)
    assert.match(
      inviteView,
      /<Button[\s\S]{0,160}t\('chrome\.(firstRun\.invite|inviteGate)\.skip'\)/,
    )
    assert.match(inviteRouter, /completeFirstRunOwnPath/)
    assert.match(inviteRouter, /isFirstRunConnectPending/)
    assert.match(
      inviteRouter,
      /onSkip=\{\(\) => \{\s*setInviteError\(null\)\s*completeFirstRunOwnPath\(\)\s*goHome\(\)/,
    )
    assert.doesNotMatch(
      inviteRouter,
      /onSkip=\{\(\) => \{[\s\S]*?setByokUiEnabled/,
    )
    assert.doesNotMatch(
      inviteRouter,
      /onSkip=\{\(\) => \{\s*setInviteGateState\('skipped'\)/,
    )
    assert.match(
      inviteRouter,
      /markFirstRunDone\(\)[\s\S]*applyWorkspaceAfterAccount[\s\S]*applyAfterCloudSession/,
    )
    assert.match(
      inviteRouter,
      /if \(inviteFirstRun\) \{\s*applyAfterLoginDestination\(\{\s*view:\s*'scene'\s*\}\)/,
    )
    assert.match(inviteRouter, /promoteE2eLoginToSessionReload/)
    assert.match(
      inviteRouter,
      /shouldClearLoginBusyForNativeOutcome[\s\S]*setInviteBusy\(false\)/,
    )
    assert.match(
      inviteRouter,
      /commitSessionNavigationAfterLogin\(\{[\s\S]*promoteE2e: promoteE2eLoginToSessionReload/,
    )
    assert.match(
      inviteRouter,
      /shouldClearLoginBusyAfterAttempt\(sessionNavigationStarted\)[\s\S]*setInviteBusy\(false\)/,
    )
  })

  it('does not mount the welcome pop; stale onboarding goes home', () => {
    assert.doesNotMatch(inviteRouter, /views\/Onboarding|popal-arrival|OwnAiWelcomeView/)
    assert.match(
      inviteRouter,
      /if \(view !== 'onboarding'\) return[\s\S]*markFirstRunRitualDone\(\)[\s\S]*markFirstRunDone\(\)[\s\S]*goHome\(\)/,
    )
    assert.doesNotMatch(inviteRouter, /shouldOfferInviteAfterRitual/)
  })

  it('does not clip the login card or wrap the brand', () => {
    const css = readComponentsCss()
    assert.match(inviteView, /invite-gate-page/)
    assert.match(css, /\.page\.invite-gate-page/)
    assert.match(css, /\.page\.invite-gate-page[\s\S]*max-height:\s*none/)
    assert.match(css, /\.page\.invite-gate-page[\s\S]*justify-content:\s*center/)
    assert.match(css, /\.brand-logo\s*\{[\s\S]*width:\s*72px/)
    assert.match(css, /\.brand-logo\s*\{[\s\S]*height:\s*72px/)
    assert.match(inviteView, /<BrandLogo/)
    assert.match(inviteView, /<LanguageSwitch/)
    assert.doesNotMatch(inviteView, /PocketMascot/)
    assert.doesNotMatch(inviteView, /SessionDetailsConsentRow/)
    assert.match(css, /\.invite-gate-page \.hero-head[\s\S]*flex-wrap:\s*nowrap/)
    assert.match(css, /\.form-field-group[\s\S]*overflow:\s*visible/)
    assert.match(css, /\.form-field-row[\s\S]*min-height:\s*var\(--touch\)/)
    assert.match(css, /\.form-field-row \.field-input[\s\S]*line-height:\s*1\.25/)
    assert.match(css, /\.page\.invite-gate-page > \.hero-panel[\s\S]*flex:\s*0 0 auto/)
    assert.match(css, /\.page\.invite-gate-page \.hero-body[\s\S]*align-content:\s*start/)
    assert.match(css, /\.invite-gate-page \.invite-gate-fields[\s\S]*gap:\s*var\(--space-2\)/)
  })

  it('completes phone login fields with placeholders and inline sms send', () => {
    assert.match(inviteView, /invite-gate-fields/)
    assert.match(inviteView, /FormFieldGroup/)
    assert.match(inviteView, /inviteGate\.phonePlaceholder/)
    assert.match(inviteView, /inviteGate\.codePlaceholder/)
    assert.match(inviteView, /inviteGate\.smsPlaceholder/)
    assert.match(inviteView, /usePhoneSmsSend/)
    assert.match(inviteView, /sending=\{smsSend\.sendBusy\}/)
    assert.match(
      readFileSync(new URL('../components/SmsSendAction.tsx', import.meta.url), 'utf8'),
      /aria-busy=\{sending\}/,
    )
    const smsHook = readFileSync(
      new URL('./cloud/usePhoneSmsSend.ts', import.meta.url),
      'utf8',
    )
    assert.match(smsHook, /sendLock/)
    assert.match(smsHook, /flushSync/)
    assert.match(smsHook, /chrome\.inviteGate\.sending/)
    assert.match(inviteView, /label=\{smsSend\.label\}/)
    assert.match(
      readFileSync(new URL('../components/SmsSendAction.tsx', import.meta.url), 'utf8'),
      /form-field-row-action/,
    )
    assert.match(inviteView, /smsSend\.sendError/)
    assert.match(
      inviteView,
      /<SmsSendHint[\s\S]*sendError=\{smsSend\.sendError\}[\s\S]*sendOk=\{smsSend\.sendOk\}/,
    )
    assert.doesNotMatch(inviteView, /smsSend\.sendOk[\s\S]*Notice tone="ok"/)
    assert.doesNotMatch(inviteView, /void Promise\.resolve\(onSendCode/)
    assert.doesNotMatch(
      inviteView,
      /settings-actions[\s\S]*inviteGate\.sendSms/,
    )
  })

  it('shows the seat notice before carrier login', () => {
    const noticeAt = inviteView.indexOf("seatNotice === 'full'")
    const fusionAt = inviteView.indexOf('{fusionPanel}', noticeAt)
    assert.ok(noticeAt >= 0)
    assert.ok(fusionAt > noticeAt)
    const zh = readFileSync(
      new URL('./i18n/locales/zh-CN/errors.ts', import.meta.url),
      'utf8',
    )
    const en = readFileSync(
      new URL('./i18n/locales/en/errors.ts', import.meta.url),
      'utf8',
    )
    assert.match(zh, /公开注册名额已满。已有账号仍可登录，也可以先在本机使用。/)
    assert.match(zh, /当前暂不开放注册。已有账号仍可登录，也可以先在本机使用。/)
    assert.match(
      en,
      /Public sign-up is full\. Existing accounts can still sign in, and you can use Sepzok on this device first\./,
    )
    assert.match(
      en,
      /Public sign-up is closed\. Existing accounts can still sign in, and you can use Sepzok on this device first\./,
    )
  })
})
