import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function read(rel: string): string {
  return readFileSync(new URL(rel, import.meta.url), 'utf8')
}

const hubs = read('./hubs.tsx')
const experience = read('./OnlineExperiencePage.tsx')
const connection = read('./OnlineConnectionPage.tsx')
const legal = read('./OnlineLegalPages.tsx')
const uploads = read('./OnlineUploadsPage.tsx')
const journal = read('./OnlineJournalPage.tsx')
const webhook = read('./OnlineWebhookPage.tsx')
const help = read('./HelpFeedbackPanel.tsx')
const session = read('./SessionDetailsConsentRow.tsx')
const consent = read('../ExperienceConsentRow.tsx')
const lan = read('./MineLanPairPanel.tsx')
const backupPage = read('./OnlineAppBackupPage.tsx')
const account = [
  read('./OnlineAccountPage.tsx'),
  read('./AccountSignedInPanel.tsx'),
  read('./AccountAuthFooter.tsx'),
].join('\n')
const kernel = read('../../views/settings/kernelPages.tsx')

const pageSources: Record<string, string> = {
  hubs,
  experience,
  connection,
  legal,
  uploads,
  journal,
  webhook,
  help,
  session,
  consent,
  lan,
  backupPage,
  account,
}

function fieldHintCount(source: string): number {
  return [...source.matchAll(/className="[^"]*\bfield-hint\b/g)].length
}

describe('online settings copy tiers', () => {
  it('does not use a page intro, a lone hint button, or a new field-hint', () => {
    for (const [name, source] of Object.entries(pageSources)) {
      assert.doesNotMatch(source, /settings-page-intro/, name)
      assert.doesNotMatch(source, /settings-intro-with-hint/, name)
      assert.doesNotMatch(source, /<SettingsHint/, name)
      if (name === 'account') {
        assert.match(source, /headerPhone \? <span className="settings-nav-preview">/)
      }
      if (name !== 'uploads') {
        assert.equal(fieldHintCount(source), 0, name)
      }
    }
    const uploadDetailKeys = [
      'settings.online.uploads.correlationId',
      'settings.online.uploads.fingerprint',
      'settings.online.uploads.sessionId',
      'settings.online.uploads.truncated',
      'settings.online.uploads.omitted',
    ]
    const hintBodies = [
      ...uploads.matchAll(/<p className="field-hint">([\s\S]*?)<\/p>/g),
    ].map((match) => match[1])
    assert.deepEqual(
      hintBodies.map((body) => uploadDetailKeys.find((key) => body.includes(key))),
      uploadDetailKeys,
    )
    assert.equal(fieldHintCount(uploads), uploadDetailKeys.length)
    assert.doesNotMatch(uploads, /field-hint[\s\S]{0,160}uploads\.hint/)
    assert.doesNotMatch(uploads, /field-hint[\s\S]{0,160}uploads\.footerNote/)
  })

  it('keeps diagnostic consequences on the switch that causes them', () => {
    assert.doesNotMatch(hubs, /settings\.online\.privacy\.hint/)
    assert.match(hubs, /settings\.online\.analytics\.group/)
    assert.match(hubs, /hint=\{t\('settings\.online\.experience\.hint'\)\}/)
    assert.doesNotMatch(hubs, /settings\.online\.experience\.consented/)
    assert.match(hubs, /hint=\{t\('settings\.online\.autoUpload\.hint'\)\}/)
    assert.match(session, /hint=\{t\('settings\.online\.sessionDetails\.hint'\)\}/)
    assert.doesNotMatch(hubs, /settings\.online\.sessionDetails\.hint/)
    assert.doesNotMatch(experience, /settings\.online\.sessionDetails\.hint/)
    assert.match(experience, /hint=\{t\('settings\.online\.experience\.hint'\)\}/)
    assert.match(experience, /hint=\{t\('settings\.online\.autoUpload\.hint'\)\}/)
    assert.doesNotMatch(consent, /settings\.online\.experience\.consentHint/)
    assert.match(consent, /settings-toggle-hint[\s\S]*settings\.online\.experience\.hint/)
    assert.match(consent, /experience-consent-title-row/)
  })

  it('keeps legal, upload, webhook, and pairing consequences in a group footer', () => {
    assert.match(legal, /footer=\{t\('settings\.online\.legal\.hint'\)\}/)
    assert.match(legal, /role="status"[\s\S]*settings\.online\.legal\.accepted/)
    assert.match(legal, /className="legal-doc-frame"/)
    assert.match(legal, /settings-stack--legal-doc/)
    assert.match(uploads, /<p>\{t\('settings\.online\.uploads\.hint'\)\}<\/p>/)
    assert.match(uploads, /<p>\{t\('settings\.online\.uploads\.footerNote'\)\}<\/p>/)
    assert.match(uploads, /<SettingsActionRow[\s\S]*uploads\.deleteAll[\s\S]*danger/)
    assert.match(webhook, /footer=\{t\('settings\.diagnostics\.webhook\.hint'\)\}/)
    assert.doesNotMatch(webhook, /<Field[\s\S]*hint=/)
    assert.match(webhook, /clearForm[\s\S]*danger/)
    assert.match(lan, /footer=\{t\('settings\.online\.selfhost\.lanHint'\)\}/)
    assert.doesNotMatch(connection, /offlineHint/)
    assert.match(connection, /hint: officialIn/)
  })

  it('fills the legal doc reader without a fixed half-screen iframe height', () => {
    const checkboxCss = readFileSync(
      join(repoRoot, 'src/styles/settings/settings-checkbox.css'),
      'utf8',
    )
    const settingsView = read('../../views/SettingsView.tsx')
    assert.match(checkboxCss, /\.settings-subpage-body--legal-doc/)
    assert.match(checkboxCss, /\.settings-stack--legal-doc[\s\S]*flex:\s*1/)
    assert.doesNotMatch(checkboxCss, /52vh/)
    assert.doesNotMatch(checkboxCss, /70vh/)
    assert.doesNotMatch(checkboxCss, /28rem/)
    assert.match(settingsView, /effectivePage === 'legal-doc'[\s\S]*settings-subpage-body--legal-doc/)
  })

  it('keeps destructive list actions in the last group', () => {
    assert.match(journal, /settings\.diagnostics\.export/)
    assert.match(journal, /settings\.diagnostics\.clear[\s\S]*danger|danger[\s\S]*settings\.diagnostics\.clear/)
    const clearAt = help.lastIndexOf('settings.userFeedback.sentClear')
    const refreshAt = help.indexOf('settings.common.refresh')
    assert.ok(clearAt > refreshAt)
    assert.match(help, /sentClear[\s\S]{0,80}danger|danger[\s\S]{0,80}sentClear/)
    assert.match(
      help,
      /settings-section-preview[\s\S]*settings\.userFeedback\.followUpHint/,
    )
    assert.doesNotMatch(help, /followUpHint[\s\S]{0,40}hint=\{/)
  })

  it('leaves privacy hubs as navigation groups without a page blurb', () => {
    const privacy = kernel.slice(
      kernel.indexOf("case 'privacy':"),
      kernel.indexOf("case 'data-privacy':"),
    )
    const data = kernel.slice(
      kernel.indexOf("case 'data-privacy':"),
      kernel.indexOf("case 'help-feedback':"),
    )
    assert.match(privacy, /registryRows\('privacy'\)/)
    assert.match(data, /registryRows\('data-privacy'\)/)
    assert.doesNotMatch(privacy, /settings-page-intro|field-hint|<SettingsHint/)
    assert.doesNotMatch(data, /settings-page-intro|field-hint|<SettingsHint/)
    assert.doesNotMatch(backupPage, /settings-page-intro|<SettingsHint|field-hint/)
  })
})
