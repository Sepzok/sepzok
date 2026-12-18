import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const inviteView = readFileSync(
  new URL('../../views/InviteGateView.tsx', import.meta.url),
  'utf8',
)
const appRouter = readFileSync(
  new URL('../../app/AppRouter.tsx', import.meta.url),
  'utf8',
)
const account = [
  readFileSync(new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../components/online-settings/AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('../../components/online-settings/AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')
const openFusion = readFileSync(
  new URL('./fusionLogin.ts', import.meta.url),
  'utf8',
)

describe('phone login surfaces', () => {
  it('hides SMS fields when fusion is the app method', () => {
    assert.match(inviteView, /shownSurface\.kind === 'sms'/)
    assert.match(inviteView, /const fusionPanel = fusionSurface \? \(/)
    assert.match(inviteView, /chrome\.inviteGate\.fusionLogin/)
    assert.match(account, /isFusionReadySurface\(phoneLoginSurface\)/)
    assert.match(account, /phoneLoginSurface\.kind === 'sms'/)
    assert.match(account, /PhoneAuthFields/)
  })

  it('offers our own code form beside one-tap (carrier page cannot take the store-review code)', () => {
    // First-run gate: code form is reachable from the one-tap surface when SMS is on.
    assert.match(inviteView, /fusionSurface && requiresSms/)
    assert.match(inviteView, /chrome\.inviteGate\.codeLogin/)
    // Invite and consent rows live in the one-tap panel; the form must not repeat them.
    assert.match(inviteView, /fields\.showInvite && !fusionSurface/)
    assert.match(inviteView, /onLegalCheckedChange && !fusionSurface/)
    // Settings page: a text link under the primary button (same class as the gate's
    // secondary entries), only while one-tap is ready and SMS is on; it flips back.
    assert.match(
      account,
      /isFusionReadySurface\(methodSurface\) &&[\s\S]{0,120}loginRequiresSms === true/,
    )
    assert.match(account, /className=\{\s*codeLoginReserve[\s\S]{0,400}setCodeLoginOpen\(\(open\) => !open\)/)
    assert.match(account, /settings\.cloud\.account\.codeLogin/)
    assert.doesNotMatch(account, /<Button[^>]*setCodeLoginOpen/)
  })

  it('documents fusion cancel without opening the SMS form', () => {
    assert.match(appRouter, /errors\.cloud\.fusionCancelled/)
    assert.match(account, /status === 'cancelled'/)
    assert.match(openFusion, /status: 'cancelled'/)
    assert.doesNotMatch(appRouter, /status === 'fallback'[\s\S]*setLoginOpen\(true\)/)
  })
})
