import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('experience vs legal consent rows', () => {
  it('keeps required legal and optional experience as separate checkboxes', () => {
    const legal = readFileSync(
      join(root, 'src/components/LegalConsentRow.tsx'),
      'utf8',
    )
    const experience = readFileSync(
      join(root, 'src/components/ExperienceConsentRow.tsx'),
      'utf8',
    )
    const account = [
      readFileSync(join(root, 'src/components/online-settings/OnlineAccountPage.tsx'), 'utf8'),
      readFileSync(join(root, 'src/components/online-settings/AccountSignedInPanel.tsx'), 'utf8'),
      readFileSync(join(root, 'src/components/online-settings/AccountAuthFooter.tsx'), 'utf8'),
    ].join('\n')
    assert.match(legal, /data-testid="legal-consent-required"/)
    assert.match(legal, /legal-consent-prefix/)
    assert.match(legal, /legal-consent-link-chunk/)
    assert.match(experience, /data-testid="experience-consent-optional"/)
    assert.doesNotMatch(experience, /settings\.online\.experience\.consentHint/)
    assert.match(experience, /settings-toggle-hint[\s\S]*settings\.online\.experience\.hint/)
    assert.match(experience, /experience-consent-title-row/)
    assert.doesNotMatch(experience, /legal-consent-optional-hint/)
    // Official signed-out login: fields → age or registration status → legal + experience (adjacent) → Sign in.
    assert.match(
      account,
      /<\/div>\s*<div className="settings-auth-consents">\s*\{showAgeConsent \? [\s\S]*?age16-consent-checkbox[\s\S]*?settings-auth-registration-status[\s\S]*?<LegalConsentRow[\s\S]*?<ExperienceConsentRow[\s\S]*?<\/div>\s*<AccountAuthFooter/,
    )
    assert.doesNotMatch(
      account,
      /settings-auth-consents[\s\S]*<AccountAuthFooter[\s\S]*<ExperienceConsentRow/,
    )
    assert.match(
      account,
      /<ExperienceConsentRow[\s\S]*?disabled=\{busy\}\s*\/>\s*<\/div>\s*<AccountAuthFooter/,
    )
    assert.match(
      account,
      /setExperienceImproveEnabled\(checked\)[\s\S]*setExperienceOk\(checked\)/,
    )
    // Missing legal consent prompts; it does not disable the button or block on experience.
    assert.match(account, /passwordSubmitDisabled = busy/)
    assert.match(account, /consentGate\.request\(/)
    assert.doesNotMatch(account, /passwordSubmitDisabled[^\n]*legalOk/)
    assert.doesNotMatch(account, /passwordSubmitDisabled[^\n]*experienceOk/)
    assert.doesNotMatch(account, /disabled=\{[^}\n]*!legalOk/)
    assert.doesNotMatch(
      account,
      /\(profile !== 'selfhost' &&\s*\n?\s*effectiveAuthMethod === 'phone' &&\s*\n?\s*!phoneCanSubmit\)[\s\S]{0,80}experienceOk/,
    )
  })

  it('invite gate requires legal but mounts optional experience separately', () => {
    const invite = readFileSync(
      join(root, 'src/views/InviteGateView.tsx'),
      'utf8',
    )
    assert.match(invite, /useLoginConsentGate\(legalChecked\)/)
    assert.match(invite, /legalRequired = Boolean\(firstRun && onLegalCheckedChange\)/)
    assert.doesNotMatch(invite, /legalChecked && experienceOk/)
    assert.doesNotMatch(invite, /disabled=\{busy \|\| !fusionCanLogin\}/)
    // Experience stays on the try-first path; legal only when opening sign-in.
    assert.match(invite, /<ExperienceConsentRow[\s\S]*<LegalConsentRow/)
  })
})
