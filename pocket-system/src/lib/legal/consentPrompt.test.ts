import { readSettingsCss } from '../../../scripts/lib/read-settings-css.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { settingsZh as zh } from '../i18n/locales/zh-CN/settings.ts'
import { settingsEn as en } from '../i18n/locales/en/settings.ts'
import {
  launchLegalPrompt,
  legalChangesKey,
  legalPromptVariant,
  type LaunchLegalPromptInput,
} from './consentPrompt.ts'
import { LEGAL_DOCS_VERSION, LEGAL_DOCS_VERSION_EN } from './docs.ts'

const here = dirname(fileURLToPath(import.meta.url))
const read = (rel: string) => readFileSync(join(here, rel), 'utf8')

const fresh: LaunchLegalPromptInput = {
  legalPack: 'zh-CN',
  playerBuild: false,
  acceptedVersion: null,
  currentVersion: LEGAL_DOCS_VERSION,
  experienceMode: false,
  officialServiceInUse: false,
}

describe('launchLegalPrompt', () => {
  it('opens the first-run dialog on a fresh China install', () => {
    assert.equal(launchLegalPrompt(fresh), 'first-run')
    assert.equal(launchLegalPrompt({ ...fresh, legalPack: ' zh-CN ' }), 'first-run')
  })

  it('opens the updated dialog for anyone who accepted an older version, signed in or not', () => {
    assert.equal(launchLegalPrompt({ ...fresh, acceptedVersion: '2026-08-07' }), 'updated')
  })

  it('stays closed once the current version is accepted', () => {
    assert.equal(launchLegalPrompt({ ...fresh, acceptedVersion: LEGAL_DOCS_VERSION }), null)
  })

  it('does not ask again at launch after a decline (experience mode)', () => {
    assert.equal(launchLegalPrompt({ ...fresh, experienceMode: true }), null)
    assert.equal(
      launchLegalPrompt({ ...fresh, experienceMode: true, acceptedVersion: '2026-08-07' }),
      null,
    )
  })

  it('skips player, e2e and create replay', () => {
    assert.equal(launchLegalPrompt({ ...fresh, playerBuild: true }), null)
    assert.equal(launchLegalPrompt({ ...fresh, isE2eLoginSurface: true }), null)
    assert.equal(launchLegalPrompt({ ...fresh, createReplayActive: true }), null)
  })

  it('English / intl packs never block cold start with first-run', () => {
    for (const legalPack of ['en', 'en-US', 'en-GB', 'intl']) {
      const intl = {
        ...fresh,
        legalPack,
        currentVersion: LEGAL_DOCS_VERSION_EN,
      }
      assert.equal(
        launchLegalPrompt(intl),
        null,
        `${legalPack}: fresh install must open without a launch agreement dialog`,
      )
    }
  })

  it('outside the China pack only offers updates to people on official services', () => {
    const intl = {
      ...fresh,
      legalPack: 'en',
      currentVersion: LEGAL_DOCS_VERSION_EN,
    }
    assert.equal(launchLegalPrompt(intl), null)
    assert.equal(launchLegalPrompt({ ...intl, acceptedVersion: '2026-01-01' }), null)
    assert.equal(
      launchLegalPrompt({
        ...intl,
        acceptedVersion: '2026-01-01',
        officialServiceInUse: true,
      }),
      'updated',
    )
    assert.equal(
      launchLegalPrompt({
        ...intl,
        legalPack: 'en-US',
        acceptedVersion: '2026-01-01',
        officialServiceInUse: true,
      }),
      'updated',
    )
  })

  it('only the China pack may return first-run from launchLegalPrompt', () => {
    const src = read('consentPrompt.ts')
    assert.match(
      src,
      /!input\.acceptedVersion[\s\S]{0,120}?isChinaPack\(input\.legalPack\) \? 'first-run' : null/,
    )
    assert.match(src, /legalPack\.trim\(\) === 'zh-CN'/)
    assert.doesNotMatch(
      src,
      /return 'first-run'/,
      'first-run must go through isChinaPack, not an unconditional return',
    )
  })

  it('words feature requests by whether an older version was accepted', () => {
    assert.equal(legalPromptVariant(null), 'first-run')
    assert.equal(legalPromptVariant('2026-08-07'), 'updated')
  })
})

describe('agreement dialog copy', () => {
  it('names the privacy policy and offers explicit agree / disagree choices', () => {
    assert.match(zh['settings.online.legal.launchTitle'], /隐私政策/)
    assert.match(zh['settings.online.legal.reconsentTitle'], /隐私政策/)
    assert.equal(zh['settings.online.legal.launchAgree'], '同意')
    assert.equal(zh['settings.online.legal.launchExperience'], '不同意')
    assert.match(en['settings.online.legal.launchTitle'], /Privacy Policy/)
    assert.match(en['settings.online.legal.reconsentTitle'], /Privacy Policy/)
    assert.equal(en['settings.online.legal.launchAgree'], 'Agree')
    assert.equal(en['settings.online.legal.launchExperience'], 'Disagree')
    for (const key of [
      'settings.online.legal.launchAgree',
      'settings.online.legal.launchExperience',
    ]) {
      assert.doesNotMatch(zh[key], /好的|我知道了|知道了|体验|稍后|暂不/)
    }
  })

  it('has a change summary for every current agreement version', () => {
    for (const version of [LEGAL_DOCS_VERSION, LEGAL_DOCS_VERSION_EN]) {
      const key = legalChangesKey(version)
      assert.ok(zh[key]?.trim(), `zh change summary missing: ${key}`)
      assert.ok(en[key]?.trim(), `en change summary missing: ${key}`)
    }
  })
})

describe('agreement dialog surface', () => {
  it('declining enters experience mode on every path; there is no exit', () => {
    const src = read('../../components/LegalConsentPrompt.tsx')
    assert.match(src, /if \(agreed\) setLegalAccepted\(true\)\s*else enterExperienceMode\(\)/)
    assert.match(src, /data-testid="legal-prompt-agree"/)
    assert.match(src, /data-testid="legal-prompt-decline"/)
    assert.doesNotMatch(src, /exitHostApp|finishAffinity|legal-prompt-exit/)
    assert.match(src, /legalChangesKey\(legalDocsVersion\(\)\)/)
    assert.match(src, /publishLegalPromptVisible\(visible\)/)
  })

  it('opens every agreement document inside the app on consent surfaces', () => {
    for (const rel of [
      '../../components/LegalConsentPrompt.tsx',
      '../../views/InviteGateView.tsx',
    ]) {
      const src = read(rel)
      assert.match(src, /<LegalDocViewer\b/, `${rel} must render LegalDocViewer`)
      assert.doesNotMatch(src, /openExternalUrl|window\.open/, `${rel} must not leave the app`)
    }
    const viewer = read('../../components/LegalDocViewer.tsx')
    assert.match(viewer, /<iframe\b[^>]*?src=\{legalDocPath\(/s)
    assert.match(viewer, /layer="legal-doc"/)
    const css = readSettingsCss()
    assert.match(css, /\.modal-backdrop\[data-layer='legal-doc'\] \{[^}]*z-index:\s*1010/)
    assert.match(
      css,
      /\.modal-backdrop\[data-layer='legal-doc'\] \.modal-body\.has-legal-frame \{[^}]*height:\s*min\(65vh/,
    )
  })
})
