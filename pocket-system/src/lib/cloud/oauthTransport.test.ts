import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  NATIVE_OAUTH_REDIRECT,
  oauthTransport,
  parseOauthProviders,
} from './oauthTransport.ts'

const read = (relative: string) =>
  readFileSync(fileURLToPath(new URL(relative, import.meta.url)), 'utf8')

describe('oauth gateway', () => {
  it('does not pick a native transport when the oauth plugin is absent', () => {
    assert.equal(oauthTransport('android', 'google'), 'web-redirect')
    assert.equal(oauthTransport('ios', 'apple'), 'web-redirect')
    assert.equal(oauthTransport('mac', 'google'), 'web-redirect')
    assert.deepEqual(parseOauthProviders(['google', 'apple']), [])
    assert.equal(NATIVE_OAUTH_REDIRECT, '')
  })

  it('keeps Google out of the installed WebView', () => {
    const session = read('./providers/supabase.ts')
    assert.match(session, /skipBrowserRedirect:\s*true/)
    assert.match(session, /signInWithIdToken/)
    assert.match(session, /detectSessionInUrl:\s*false/)
    const app = read('../../App.tsx')
    assert.match(app, /armWebOAuthReturn/)
    const account = read('../../components/online-settings/OnlineAccountPage.tsx')
    assert.doesNotMatch(account, /cloudFinishOAuthRedirect/)
    const gradle = read('../../../apps/mobile-shell/android/app/build.gradle.kts')
    assert.doesNotMatch(gradle, /src\/oauthIntl\/java/)
    assert.doesNotMatch(gradle, /src\/oauthStub\/java/)
    assert.doesNotMatch(gradle, /googleid:/)
    const pocketBridge = read(
      '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/bridge/PocketBridge.kt',
    )
    assert.doesNotMatch(pocketBridge, /fun oauthGoogleStart/)
    assert.doesNotMatch(pocketBridge, /fun fusionAuth/)
    const absent = read(
      '../../../apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/AccountBridge.kt',
    )
    assert.match(absent, /unavailable/)
    assert.doesNotMatch(absent, /CredentialManager/)
  })
})