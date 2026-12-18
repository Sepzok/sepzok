import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { resolveChannelGuide, CHANNEL_GUIDE_KEY } from './channelGuideResolver.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..')
function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

const base = {
  guideSeen: false,
  playerBoot: false,
  intlSetupPending: false,
  hasSession: false,
  hasOwnKey: false,
  onDeviceReady: false,
  loginAllowed: true,
  byokAllowed: false,
}

describe('channel guide resolver', () => {
  it('shows login on official channels', () => {
    assert.equal(resolveChannelGuide(base), 'login')
  })

  it('shows byok on open channels, never login', () => {
    assert.equal(resolveChannelGuide({ ...base, loginAllowed: false, byokAllowed: true }), 'byok')
    assert.equal(resolveChannelGuide({ ...base, byokAllowed: true }), 'login')
    assert.equal(resolveChannelGuide({ ...base, loginAllowed: false }), null)
  })

  it('stays hidden when already ready or already seen', () => {
    assert.equal(resolveChannelGuide({ ...base, hasSession: true }), null)
    assert.equal(resolveChannelGuide({ ...base, hasOwnKey: true }), null)
    assert.equal(resolveChannelGuide({ ...base, onDeviceReady: true }), null)
    assert.equal(resolveChannelGuide({ ...base, guideSeen: true }), null)
  })

  it('stays hidden on player builds and while language is pending', () => {
    assert.equal(resolveChannelGuide({ ...base, playerBoot: true }), null)
    assert.equal(
      resolveChannelGuide({ ...base, intlSetupPending: true }),
      null,
    )
  })

  it('uses a single capability branch, not channel id strings', () => {
    const src = read('src/lib/firstRun/channelGuide.ts')
    assert.match(src, /isByokShippingAllowed/)
    assert.doesNotMatch(src, /android-cn|android-intl|android-oss|oss-x/)
    assert.match(CHANNEL_GUIDE_KEY, /^sepzok\.firstRun\.channelGuide\.v1$/)
  })

  it('wires App to settings pages and never to the invite gate', () => {
    const app = readAppSource(root)
    const host = read('src/components/ChannelGuideHost.tsx')
    assert.match(app, /ChannelGuideHost/)
    assert.match(host, /whenBootIdleReady/)
    assert.match(host, /channelGuide\.loginAction|channelGuide\.byokAction/)
    assert.doesNotMatch(host, /navigateView\('invite'/)
    assert.match(host, /markChannelGuideSeen/)
  })

  it('language continue marks the guide acted so the login card does not stack', () => {
    const intl = read('src/components/IntlFirstSetup.tsx')
    assert.match(intl, /markChannelGuideSeen\('acted'\)/)
    assert.match(intl, /readLiveChannelGuide/)
    assert.match(intl, /onOpenAccount/)
    assert.match(intl, /closeHostCapabilitySheet/)
  })
})
