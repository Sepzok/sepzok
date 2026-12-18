/** Guard: fusion carrier-login UI exists only behind FUSION_CARRIER_LOGIN_BUILD.
 *
 * This tree compiles the open stub (`= false`), so:
 * - the narrowed PhoneAuthMethod / PhoneLoginSurface unions make any ungated
 *   fusion comparison a tsc error (compile-time gate), and
 * - the assertions below lock the source-level gate and the residual-free
 *   overseas locale catalogs.
 * The domestic counterpart (`= true`) is asserted by the carrier login plugin's
 * own fusionLogin.test.ts, which reads both module variants.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { FUSION_CARRIER_LOGIN_BUILD } from './fusionLogin.ts'
import { CATALOGS } from '../i18n/catalog.ts'
import { chromeEn as chromeEnBase } from '../i18n/locales/en/chrome.ts'
import { chromeZh as chromeZhBase } from '../i18n/locales/zh-CN/chrome.ts'
import { errorsEn as errorsEnBase } from '../i18n/locales/en/errors.ts'
import { errorsZh as errorsZhBase } from '../i18n/locales/zh-CN/errors.ts'
import { settingsEn as settingsEnBase } from '../i18n/locales/en/settings.ts'
import { settingsZh as settingsZhBase } from '../i18n/locales/zh-CN/settings.ts'
import {
  domesticChromeEn,
  domesticErrorsEn,
  domesticSettingsEn,
} from '../i18n/locales/en/domestic.ts'
import {
  domesticChromeZh,
  domesticErrorsZh,
  domesticSettingsZh,
} from '../i18n/locales/zh-CN/domestic.ts'

const GATED_SOURCES = [
  './authMethods.ts',
  '../../views/InviteGateView.tsx',
  '../../components/online-settings/OnlineAccountPage.tsx',
  '../../components/online-settings/AccountAuthFooter.tsx',
  '../../app/AppRouter.tsx',
]

/** Files whose helper call sites must carry the inline constant gate. */
const HELPER_CALL_SOURCES = [...GATED_SOURCES, './usePhoneLoginMethod.ts']

/** Call-site helpers: only foldable when written inline behind the constant. */
const HELPER_CALL_RE =
  /\b(isFusionReadySurface|isFusionUnavailableSurface|isFusionPhoneMethod|fusionCarrierPendingSurface|fusionPhoneMethod)\(/

/** Keys that exist only in the domestic carrier build. */
const DOMESTIC_KEYS = [
  'chrome.inviteGate.fusionLogin',
  'errors.cloud.fusionCancelled',
  'errors.cloud.fusionNeedOfficialApp',
  'settings.cloud.account.fusionLogin',
  'settings.hub.about.previewWithFiling',
]

function readSource(rel: string): string {
  return readFileSync(new URL(rel, import.meta.url), 'utf8')
}

describe('fusion carrier login gate', () => {
  it('open stub exports a literal false constant, not a function', () => {
    const stub = readSource('./fusionLogin.ts')
    const declaration = stub.includes("import { FUSION_CARRIER_LOGIN_BUILD } from './carrierLoginGate.ts'")
      ? readSource('./carrierLoginGate.ts')
      : stub
    assert.match(declaration, /^export const FUSION_CARRIER_LOGIN_BUILD = false$/m)
    assert.equal(FUSION_CARRIER_LOGIN_BUILD, false)
    assert.doesNotMatch(stub, /export function fusionCarrierLoginBuild/)
  })

  it('keeps every fusion literal in UI sources behind the gate helpers', () => {
    for (const rel of GATED_SOURCES) {
      const src = readSource(rel)
      assert.match(src, /FUSION_CARRIER_LOGIN_BUILD|isFusionReadySurface|isFusionPhoneMethod|fusionCarrierPendingSurface/, rel)
      assert.doesNotMatch(src, /fusionCarrierLoginBuild\(\)/, rel)
      assert.doesNotMatch(src, /=== 'fusion'/, rel)
      assert.doesNotMatch(src, /'fusion_ready'|'fusion_unavailable'/, rel)
    }
    // The invite-gate panel (carrier login button + its i18n key) is rendered
    // only under the foldable gate; the native login route likewise.
    const inviteView = readSource('../../views/InviteGateView.tsx')
    assert.match(inviteView, /const fusionPanel = fusionSurface \? \(/)
    assert.match(inviteView, /isFusionReadySurface\(shownSurface\)/)
    const router = readSource('../../app/AppRouter.tsx')
    assert.match(router, /onNativeLogin=\{\s*FUSION_CARRIER_LOGIN_BUILD\s*\?/)
    const page = [
      readSource('../../components/online-settings/OnlineAccountPage.tsx'),
      readSource('../../components/online-settings/AccountSignedInPanel.tsx'),
      readSource('../../components/online-settings/AccountAuthFooter.tsx'),
    ].join('\n')
    assert.match(page, /const fusionLoginActive =[\s\S]*?isFusionReadySurface\(phoneLoginSurface\)/)
    assert.doesNotMatch(page, /t\('settings\.cloud\.account\.fusionLogin'\)[\s\S]{0,80}codeLogin'\)[\s\S]{0,200}fusionLoginActive/)
  })

  it('writes every helper call inline behind FUSION_CARRIER_LOGIN_BUILD', () => {
    // Rollup folds only literal `FUSION_CARRIER_LOGIN_BUILD && …` / `… ? …`
    // expressions; a bare helper call survives minification with its string
    // literals. Every call site must carry the constant on the same logical
    // expression (same line or within a few lookback lines).
    for (const rel of HELPER_CALL_SOURCES) {
      const lines = readSource(rel).split('\n')
      for (const [i, line] of lines.entries()) {
        if (!HELPER_CALL_RE.test(line)) continue
        if (/export function/.test(line)) continue
        const lookback = lines.slice(Math.max(0, i - 6), i + 1).join('\n')
        assert.match(
          lookback,
          /FUSION_CARRIER_LOGIN_BUILD/,
          `${rel}:${i + 1} helper call not inline-gated`,
        )
      }
    }
    const settingsView = readSource('../../views/SettingsView.tsx')
    const filingLine = settingsView.indexOf("'settings.hub.about.previewWithFiling'")
    assert.ok(filingLine >= 0, 'SettingsView filing preview key missing')
    assert.match(
      settingsView.slice(Math.max(0, filingLine - 400), filingLine),
      /FUSION_CARRIER_LOGIN_BUILD/,
      'SettingsView previewWithFiling literal not gated',
    )
  })

  it('overseas catalogs carry no fusion keys and no 备案 copy', () => {
    for (const catalog of Object.values(CATALOGS)) {
      for (const key of Object.keys(catalog)) {
        assert.doesNotMatch(key, /fusion/i, key)
        assert.doesNotMatch(String(catalog[key]), /备案/, key)
      }
    }
  })

  it('domestic key set is exactly the gated module union, disjoint from base modules', () => {
    const groups: Array<[Record<string, string>, Record<string, string>]> = [
      [chromeEnBase, domesticChromeEn],
      [chromeZhBase, domesticChromeZh],
      [settingsEnBase, domesticSettingsEn],
      [settingsZhBase, domesticSettingsZh],
      [errorsEnBase, domesticErrorsEn],
      [errorsZhBase, domesticErrorsZh],
    ]
    const collected = new Set<string>()
    for (const [base, domestic] of groups) {
    for (const key of Object.keys(domestic)) {
        assert.ok(!(key in base), `${key} must live only in the domestic module`)
        collected.add(key)
      }
    }
    assert.deepEqual([...collected].sort(), DOMESTIC_KEYS)
    // zh and en stay key-parity.
    assert.deepEqual(Object.keys(domesticChromeZh).sort(), Object.keys(domesticChromeEn).sort())
    assert.deepEqual(Object.keys(domesticSettingsZh).sort(), Object.keys(domesticSettingsEn).sort())
    assert.deepEqual(Object.keys(domesticErrorsZh).sort(), Object.keys(domesticErrorsEn).sort())
  })
})
