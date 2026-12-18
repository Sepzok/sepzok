import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const row = readFileSync(
  new URL('../../components/online-settings/SessionDetailsConsentRow.tsx', import.meta.url),
  'utf8',
)
const privacyHub = readFileSync(
  new URL('../../components/online-settings/hubs.tsx', import.meta.url),
  'utf8',
)
const legal = readFileSync(
  new URL('../../components/online-settings/OnlineLegalPages.tsx', import.meta.url),
  'utf8',
)
const account = readFileSync(
  new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url),
  'utf8',
)
const invite = readFileSync(
  new URL('../../views/InviteGateView.tsx', import.meta.url),
  'utf8',
)
const serviceProfile = readFileSync(
  new URL('./serviceProfile.ts', import.meta.url),
  'utf8',
)
const afterLogin = readFileSync(
  new URL('../firstRun/afterLogin.ts', import.meta.url),
  'utf8',
)
const feedbackModal = readFileSync(
  new URL('../../components/UserFeedbackModal.tsx', import.meta.url),
  'utf8',
)
const inspector = readFileSync(
  new URL('../../components/SessionInspectorPanel.tsx', import.meta.url),
  'utf8',
)

describe('session details privacy consent', () => {
  it('sits next to legal / experience consent surfaces', () => {
    assert.match(row, /settings.online.sessionDetails.toggle/)
    assert.match(row, /hint=\{t\('settings\.online\.sessionDetails\.hint'\)\}/)
    assert.doesNotMatch(row, /settings-section-hint/)
    assert.doesNotMatch(privacyHub, /settings\.online\.sessionDetails\.hint/)
    assert.match(row, /cloudGrantSessionDetailsConsent/)
    assert.match(row, /setSessionDetailsEnabled/)
    assert.match(row, /getCloudSessionToken\(\)/)
    assert.doesNotMatch(row, /settings.cloud.diag.needLogin/)
    assert.match(privacyHub, /SessionDetailsConsentRow/)
    assert.match(privacyHub, /settings.online.experience.toggle/)
    assert.match(privacyHub, /settings.online.autoUpload.toggle/)
    assert.match(privacyHub, /disabled=\{!experienceOn\}/)
    assert.doesNotMatch(
      privacyHub,
      /<SessionDetailsConsentRow[\s\S]*disabled=\{!signedIn/,
    )
    assert.doesNotMatch(legal, /SessionDetailsConsentRow/)
    assert.doesNotMatch(account, /SessionDetailsConsentRow/)
    assert.doesNotMatch(invite, /SessionDetailsConsentRow/)
    assert.match(afterLogin, /cloudGrantSessionDetailsConsent/)
    assert.match(afterLogin, /isSessionDetailsEnabled/)
  })

  it('does not flip on from legal accept or experience-improve', () => {
    assert.match(serviceProfile, /sessionDetails: parsed.sessionDetails === true/)
    assert.match(serviceProfile, /SESSION_DETAILS_SCOPE_FULL_V1/)
    assert.match(
      serviceProfile,
      /s.sessionDetails === true &&\s*s.sessionDetailsScope === SESSION_DETAILS_SCOPE_FULL_V1/,
    )
    assert.doesNotMatch(
      serviceProfile,
      /setLegalAccepted[\s\S]{0,400}sessionDetails:\s*true/,
    )
    assert.doesNotMatch(
      serviceProfile,
      /setExperienceImproveEnabled[\s\S]{0,500}sessionDetails:\s*(true|on)/,
    )
    assert.doesNotMatch(feedbackModal, /setSessionDetailsEnabled/)
    assert.doesNotMatch(feedbackModal, /cloudGrantSessionDetailsConsent/)
    assert.doesNotMatch(inspector, /setSessionDetailsEnabled/)
    assert.doesNotMatch(inspector, /cloudGrantSessionDetailsConsent/)
  })
})
