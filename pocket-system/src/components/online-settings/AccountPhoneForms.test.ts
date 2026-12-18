import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

const forms = readFileSync(new URL('./AccountPhoneForms.tsx', import.meta.url), 'utf8')
const page = [
  readFileSync(new URL('./OnlineAccountPage.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountSignedInPanel.tsx', import.meta.url), 'utf8'),
  readFileSync(new URL('./AccountAuthFooter.tsx', import.meta.url), 'utf8'),
].join('\n')
const auth = readFileSync(new URL('../../lib/cloud/auth.ts', import.meta.url), 'utf8')
const stub = readFileSync(new URL('../../lib/cloud/stub.ts', import.meta.url), 'utf8')

describe('account phone surfaces', () => {
  it('wires reset and change phone to their own SMS routes, without a recover client', () => {
    assert.doesNotMatch(page, /PhoneRecoverFields|cloudSendRecoverCode|cloudRecoverPhone/)
    assert.doesNotMatch(forms, /PhoneRecoverFields|cloudSendRecoverCode|cloudRecoverPhone/)
    assert.doesNotMatch(auth, /\/v1\/auth\/phone\/recover/)
    assert.doesNotMatch(stub, /cloudRecoverPhone|cloudSendRecoverCode/)
    assert.match(page, /AccountPhoneSecurity/)
    assert.match(forms, /cloudSendResetCode/)
    assert.match(forms, /cloudSendChangePhoneCode/)
    assert.match(auth, /\/v1\/auth\/phone\/reset\/send-code/)
    assert.match(auth, /\/v1\/auth\/phone\/reset'/)
    assert.match(auth, /\/v1\/auth\/phone\/change\/send-code/)
    assert.match(auth, /\/v1\/auth\/phone\/change'/)
    assert.match(stub, /cloudResetPassword/)
    assert.match(stub, /cloudChangePhone/)
  })

  it('masks a domestic phone without showing every digit', () => {
    assert.match(forms, /function maskCnPhone/)
    assert.match(forms, /\*\*\*\*/)
  })
})
