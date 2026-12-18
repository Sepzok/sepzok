import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { unresolvedAfterInviteSkip } from './deferred.ts'

const accountPage = [
  readFileSync(new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../components/online-settings/AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../components/online-settings/AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')
const studioRun = readStudioAgentRunSource()
const afterLogin = readFileSync(new URL('./afterLogin.ts', import.meta.url), 'utf8')

describe('unresolvedAfterInviteSkip', () => {
  it('lists login, legal, and later on-device after finishing without a session', () => {
    assert.deepEqual(
      unresolvedAfterInviteSkip({
        hasSession: false,
        legalAccepted: false,
        made: false,
        ondeviceDismissed: false,
        android: true,
        installedSpeechIds: [],
      }),
      { login: true, legal: true, ondevice: false },
    )
  })

  it('clears login and legal after a later sign-in', () => {
    assert.deepEqual(
      unresolvedAfterInviteSkip({
        hasSession: true,
        legalAccepted: true,
        made: false,
        ondeviceDismissed: false,
        android: true,
        installedSpeechIds: [],
      }),
      { login: false, legal: false, ondevice: false },
    )
  })

  it('offers on-device after a finished make, until dismissed or installed', () => {
    const afterMake = {
      hasSession: false,
      legalAccepted: false,
      made: true,
      ondeviceDismissed: false,
      android: true,
      installedSpeechIds: [] as string[],
    }
    assert.equal(unresolvedAfterInviteSkip(afterMake).ondevice, true)
    assert.equal(
      unresolvedAfterInviteSkip({ ...afterMake, ondeviceDismissed: true })
        .ondevice,
      false,
    )
    assert.equal(
      unresolvedAfterInviteSkip({
        ...afterMake,
        installedSpeechIds: ['speech-asr-ondevice-zh'],
      }).ondevice,
      false,
    )
  })

  it('later login and first successful make pick up skipped work', () => {
    assert.match(
      accountPage,
      /applyWorkspaceAfterAccount[\s\S]*applyAfterCloudSession/,
    )
    assert.match(accountPage, /applyWorkspaceAfterLogout/)
    assert.match(
      studioRun,
      /if \(runSettled && appReady\) markFirstRunMade\(\)/,
    )
    assert.doesNotMatch(studioRun, /if \(ok\) markFirstRunMade\(\)/)
    assert.match(afterLogin, /byokUiEnabled: false/)
    assert.match(afterLogin, /applyOfficialCatchUp/)
  })
})

const ondeviceSetup = readFileSync(
  new URL('../../views/OnDeviceSetup.tsx', import.meta.url),
  'utf8',
)
const nav = readFileSync(
  new URL('../../app/useAppNavigation.ts', import.meta.url),
  'utf8',
)
const studioLauncher = readFileSync(
  new URL('../../app/useStudioLauncher.ts', import.meta.url),
  'utf8',
)

describe('first-run connect wiring', () => {
  it('declines on-device setup into home instead of the key form', () => {
    assert.match(ondeviceSetup, /firstRunPending && props.onDecline/)
    assert.match(ondeviceSetup, /props.onDecline\(\)/)
    assert.match(nav, /if \(isFirstRunConnectPending\(\)\) completeFirstRunOwnPath\(\)/)
    assert.doesNotMatch(nav, /firstRunOnDeviceDecline/)
    assert.doesNotMatch(
      nav,
      /isFirstRunConnectPending\(\)[\s\S]{0,180}settingsPage: 'ai'/,
    )
    assert.match(studioLauncher, /hasStudioGenerationPath\(/)
    assert.doesNotMatch(studioLauncher, /beginPageStudio/)
  })
})
