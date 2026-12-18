import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { registrationSeatNotice } from './registrationSeatNotice.ts'

const accountPage = readFileSync(
  new URL('../../components/online-settings/OnlineAccountPage.tsx', import.meta.url),
  'utf8',
)

describe('registrationSeatNotice', () => {
  it('stays quiet while seats remain or the account cloud is unavailable', () => {
    assert.equal(
      registrationSeatNotice({
        registrationOpen: true,
        maxUsers: 100,
        accountCloudAvailable: true,
      }),
      null,
    )
    assert.equal(
      registrationSeatNotice({
        registrationOpen: false,
        maxUsers: 100,
        accountCloudAvailable: false,
      }),
      null,
    )
  })

  it('says the cap is full without treating a closed register as the same case', () => {
    assert.equal(
      registrationSeatNotice({
        registrationOpen: false,
        maxUsers: 100,
        accountCloudAvailable: true,
      }),
      'full',
    )
    assert.equal(
      registrationSeatNotice({
        registrationOpen: false,
        accountCloudAvailable: true,
      }),
      'full',
    )
    assert.equal(
      registrationSeatNotice({
        registrationOpen: false,
        maxUsers: 0,
        accountCloudAvailable: true,
      }),
      'closed',
    )
  })

  it('shows the seat notice before the account sign-in controls', () => {
    const noticeAt = accountPage.indexOf("{seatNotice === 'full' ? (")
    const fusionAt = accountPage.indexOf('isFusionReadySurface(phoneBodySurface)', noticeAt)
    const footerAt = accountPage.indexOf('<AccountAuthFooter', noticeAt)
    assert.ok(noticeAt >= 0)
    assert.ok(fusionAt > noticeAt)
    assert.ok(footerAt > noticeAt)
  })
})
