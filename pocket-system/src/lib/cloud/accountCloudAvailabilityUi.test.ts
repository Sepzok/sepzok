import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, it } from 'node:test'

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), 'utf8')

const accountPage = read(
  '../../components/online-settings/OnlineAccountPage.tsx',
)
const inviteGate = read('../../views/InviteGateView.tsx')
const app = read('../../App.tsx')
const router = read('../../app/AppRouter.tsx')
const store = read('./accountCloudAvailability.ts')
const notice = read(
  '../../components/AccountCloudAvailabilityNotice.tsx',
)
const apiClient = read('./providers/api-client.ts')
const enSettings = read('../i18n/locales/en/settings.ts')
const zhSettings = read('../i18n/locales/zh-CN/settings.ts')

describe('account cloud availability across login entries', () => {
  it('gates the account form on one shared state and keeps the failure state separate', () => {
    assert.match(accountPage, /useAccountCloudAvailability\(accountRegionEnabled\)/)
    assert.match(accountPage, /const regionBlocked = bodySlot === 'notice' \|\| bodySlot === 'check-failed'/)
    assert.match(
      accountPage,
      /const regionGated = regionBlocked \|\| regionWaiting/,
    )
    assert.match(
      accountPage,
      /\) : regionGated \? \([\s\S]{0,500}AccountCloudAvailabilityNotice/,
    )
    assert.match(accountPage, /void refreshAccountCloud\(true\)/)
    assert.match(accountPage, /accountCloudCheckedAt/)
    assert.match(
      accountPage,
      /deferAnonymous =\s*profile !== 'selfhost' && !hasLegalAccepted\(\)/,
    )
    assert.doesNotMatch(accountPage, /slotSnap\.accountCloud|setAccountCloud\(/)
    assert.match(
      accountPage,
      /open=\{!regionGated && consentGate\.phase === 'prompt'\}/,
    )
  })

  it('shows the invite-gate notice in place of the login controls and keeps try-first', () => {
    assert.match(
      inviteGate,
      /accountCloudBlocked \? \([\s\S]{0,400}<AccountCloudAvailabilityNotice/,
    )
    assert.match(
      inviteGate,
      /\) : accountCloudPending \? \(\s*<SettingsPendingRow \/>\s*\) : \(/,
    )
    assert.match(inviteGate, /accountCloud\.refresh\(true\)/)
    assert.match(
      inviteGate,
      /!accountCloudBlocked && firstRun && onLegalCheckedChange/,
    )
    const blockedAt = inviteGate.indexOf('accountCloudBlocked ?')
    const phoneAt = inviteGate.indexOf(
      "phoneLoginSurface.kind === 'off'",
      blockedAt,
    )
    assert.ok(blockedAt >= 0 && phoneAt > blockedAt)
  })

  it('links the app check to the invite gate and re-syncs login flags after a refresh', () => {
    assert.match(
      app,
      /useAccountCloudAvailability\([\s\S]{0,240}view === 'invite'[\s\S]{0,240}isCloudBuild\(\)[\s\S]{0,120}getServiceProfile\(\) === 'official'[\s\S]{0,120}hasLegalAccepted\(\)/,
    )
    assert.match(app, /accountCloud=\{inviteAccountCloud\}/)
    assert.match(app, /inviteAccountCloud\.checkedAt/)
    assert.match(
      inviteGate,
      /isCloudBuild\(\) &&\s*getServiceProfile\(\) === 'official'/,
    )
    assert.match(router, /accountCloud: AccountCloudAvailability/)
    assert.match(router, /accountCloud=\{accountCloud\}/)
  })

  it('keeps sign-in actions on the two region-gated entries', () => {
    const srcRoot = new URL('../../', import.meta.url)
    const allowed = new Set([
      'app/AppRouter.tsx',
      'components/online-settings/OnlineAccountPage.tsx',
    ])
    const authAction =
      /\b(?:cloudLogin|cloudLoginWithGoogle|cloudLoginWithApple|cloudLoginWithEmailOtp|cloudPhoneLogin|cloudRegister|cloudRegisterWithEmailOtp|cloudSendPhoneCode|loginWithFusion|cloudRedeemInvite|cloudAcceptInvite|cloudFinishOAuthRedirect)\s*\(/
    const offenders = readdirSync(srcRoot, { recursive: true })
      .map((entry) => String(entry))
      .filter(
        (rel) =>
          /\.(ts|tsx)$/.test(rel) &&
          !rel.includes('.test.') &&
          !rel.startsWith('lib/cloud/'),
      )
      .filter((rel) =>
        authAction.test(readFileSync(new URL(rel, srcRoot), 'utf8')),
      )
      .filter((rel) => !allowed.has(rel))
    assert.deepEqual(
      offenders,
      [],
      'new sign-in entry must reuse the shared region availability gate',
    )
  })

  it('forces a fresh public-config read on entry and explicit refresh', () => {
    assert.match(
      apiClient,
      /fetchPublicAuthConfig\(options\?: \{\s*fresh\?: boolean/,
    )
    assert.match(apiClient, /if \(options\?\.fresh\) publicAuthMemo\.clear\(\)/)
    assert.match(store, /load\(force \? \{ fresh: true \} : undefined\)/)
    assert.match(
      store,
      /if \(inflight && \(!force \|\| inflightForce\)\) return inflight/,
    )
    assert.match(
      store,
      /if \(enabled\) void refreshAccountCloudAvailability\(\{ force: true \}\)/,
    )
    assert.match(
      store,
      /enabled \? subscribeAccountCloudAvailability : noopSubscribe/,
    )
  })

  it('keeps the capability copy and a separate retry copy', () => {
    assert.match(notice, /settings\.cloud\.account\.regionCheckFailed/)
    assert.match(notice, /settings\.cloud\.account\.regionUnavailableLocal/)
    assert.match(notice, /settings\.common\.refresh/)
    assert.match(
      enSettings,
      /'settings\.cloud\.account\.regionUnavailable':[\s\S]*?not available in your region\./,
    )
    assert.match(
      enSettings,
      /'settings\.cloud\.account\.regionUnavailableLocal':[\s\S]*?keep using Sepzok on this device\./,
    )
    assert.match(
      enSettings,
      /'settings\.cloud\.account\.regionCheckFailed':[\s\S]*?Couldn't check whether online services/,
    )
    assert.match(
      zhSettings,
      /'settings\.cloud\.account\.regionUnavailable':[\s\S]*?你所在区域暂不提供/,
    )
    assert.match(zhSettings, /本机创作仍可使用/)
  })
})
