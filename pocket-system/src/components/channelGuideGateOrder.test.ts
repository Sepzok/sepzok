import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  publishLegalPromptVisible,
  readLegalPromptVisible,
  resetLegalPromptVisibleForTests,
  subscribeLegalPromptVisible,
} from '../lib/legal/legalPromptVisibility.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')

function source(rel: string): string {
  return readFileSync(join(ROOT, rel), 'utf8')
}

describe('first launch dialog order', () => {
  it('publishes gate visibility changes to subscribers', () => {
    resetLegalPromptVisibleForTests()
    let ticks = 0
    const release = subscribeLegalPromptVisible(() => {
      ticks += 1
    })
    assert.equal(readLegalPromptVisible(), false)
    publishLegalPromptVisible(true)
    assert.equal(readLegalPromptVisible(), true)
    assert.equal(ticks, 1)
    publishLegalPromptVisible(true)
    assert.equal(ticks, 1, 'unchanged value does not notify')
    publishLegalPromptVisible(false)
    assert.equal(readLegalPromptVisible(), false)
    release()
    resetLegalPromptVisibleForTests()
  })

  it('keeps the domestic first run to the consent step alone', () => {
    const guide = source('src/components/ChannelGuideHost.tsx')
    // 境内首启已经有协议这一步；登录引导留到用到账号时（境外没有协议，仍保留引导）。
    assert.match(guide, /resolved === 'login' && isFirstLaunchConsentPack\(\)/)
    assert.match(guide, /legalPackId\(\)\.trim\(\) === 'zh-CN'/)
  })

  it('opens the optional sign-in card only after the consent gate closes', () => {
    const guide = source('src/components/ChannelGuideHost.tsx')
    assert.match(guide, /subscribeLegalPromptVisible/)
    assert.match(
      guide,
      /if \(!kind \|\| !visible \|\| gateOpen \|\| isExperienceMode\(\)\) return null/,
    )
    assert.match(guide, /if \(!visible \|\| !laneReady \|\| gateOpen\) return/)
    // The gate owns the screen while it is up.
    const gate = source('src/components/LegalConsentPrompt.tsx')
    assert.match(gate, /publishLegalPromptVisible\(visible\)/)
    // The international first-run setup waits on the same store.
    const intl = source('src/components/IntlFirstSetup.tsx')
    assert.match(intl, /subscribeLegalPromptVisible/)
  })

  it('after language continue opens account and skips the stacked login modals', () => {
    const intl = source('src/components/IntlFirstSetup.tsx')
    const sheet = source('src/components/HostCapabilitySheet.tsx')
    const app = source('src/App.tsx')
    // Language continue: resolve guide → mark acted → close sheet → open account/byok.
    assert.match(intl, /readLiveChannelGuide\(\{\s*intlSetupPending:\s*false\s*\}\)/)
    assert.match(intl, /markChannelGuideSeen\('acted'\)/)
    assert.match(intl, /closeHostCapabilitySheet\(\)/)
    assert.match(intl, /if \(next === 'login'\) onOpenAccount\(\)/)
    assert.match(intl, /else if \(next === 'byok'\) onOpenByok\(\)/)
    assert.match(
      app,
      /IntlFirstSetup[\s\S]*onOpenAccount=\{\(\) =>\s*navigateView\('settings', 'push', \{\s*settingsPage: 'online-account'/,
    )
    // Capability sheet must not open under language / privacy gates.
    assert.match(sheet, /shouldShowIntlSetup/)
    assert.match(sheet, /subscribeLegalPromptVisible/)
    assert.match(sheet, /subscribeInjectedDistribution/)
    assert.match(sheet, /if \(next && firstRunGateUpRef\.current\) return/)
    // Login CTA matches ChannelGuide; never cover the settings account form.
    assert.match(sheet, /suppressed/)
    assert.match(sheet, /goLogin|onOpenAccount \|\| onLogin/)
    assert.match(app, /HostCapabilitySheet[\s\S]*suppressed=\{view === 'settings'\}/)
    assert.match(
      app,
      /HostCapabilitySheet[\s\S]*onLogin=\{\(\) =>[\s\S]*settingsPage: 'online-account'/,
    )
    assert.doesNotMatch(
      app,
      /HostCapabilitySheet[\s\S]*onLogin=\{\(\) =>[\s\S]*navigateView\('invite'/,
    )
  })

  it('lets people decline and still get in (PIPL art. 16)', () => {
    const gate = source('src/components/LegalConsentPrompt.tsx')
    // Two choices, same weight; no exit-only path.
    assert.match(gate, /data-testid="legal-prompt-agree"/)
    assert.match(gate, /data-testid="legal-prompt-decline"/)
    assert.doesNotMatch(gate, /legal-prompt-exit/)
    assert.doesNotMatch(gate, /exitHostApp/)
    assert.match(gate, /enterExperienceMode\(\)/)
    // Agreeing later ends experience mode, so a docs bump asks again.
    const profile = source('src/lib/cloud/serviceProfile.ts')
    assert.match(
      profile,
      /if \(accepted\) clearExperienceMode\(\)/,
    )
    const css = source('src/styles/legal-prompt.css')
    assert.doesNotMatch(css, /legal-prompt-exit/)
  })
})
