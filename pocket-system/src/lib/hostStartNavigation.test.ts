import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

function readMain(): string {
  return readFileSync(
    join(
      here,
      '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/MainActivity.kt',
    ),
    'utf8',
  )
}

describe('HostStartNavigation wiring', () => {
  it('onNewIntent reloads only when the start-navigation gate says so', () => {
    const main = readMain()
    const block = main.slice(
      main.indexOf('override fun onNewIntent'),
      main.indexOf('private fun loadStartUrl'),
    )
    assert.match(block, /HostStartNavigation\.shouldReloadWebView/)
    assert.match(block, /hasOpenParam\s*=\s*extractOpenParam\(intent\)\s*!=\s*null/)
    assert.match(block, /hasSharePayload\s*=\s*pendingSharePayload\s*!=\s*null/)
    assert.match(block, /loadStartUrl\(intent\)/)
    assert.doesNotMatch(
      block,
      /if \(::webView\.isInitialized\) \{\s*loadStartUrl\(intent\)/,
    )
  })

  it('first create still always loads the start URL', () => {
    const main = readMain()
    const createBlock = main.slice(
      main.indexOf('loadStartUrl(intent)'),
      main.indexOf('override fun onNewIntent'),
    )
    assert.match(createBlock, /loadStartUrl\(intent\)/)
  })

  it('buildStartUrl forces ?home=1 after a version change or installer launch', () => {
    const main = readMain()
    const nav = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/HostStartNavigation.kt',
      ),
      'utf8',
    )
    const start = main.slice(
      main.indexOf('private fun buildStartUrl'),
      main.indexOf('private fun extractOpenParam'),
    )
    assert.match(start, /HostStartNavigation\.consumeForceHomeAfterUpdate\(this\)/)
    assert.match(start, /index\.html\?home=1/)
    assert.match(start, /BuildConfig\.PLAYER/)
    assert.match(start, /open=/)
    assert.match(start, /share=1/)
    assert.match(nav, /fun shouldForceHomeAfterUpdate\(/)
    assert.match(main, /HostStartNavigation\.markInstallerLaunched\(host\)/)
    assert.doesNotMatch(start, /getLocalVersion/)
  })

  it('store version body lists the update fields', () => {
    const shell = readFileSync(
      join(
        here,
        '../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/ShellVersion.kt',
      ),
      'utf8',
    )
    for (const field of [
      'versionCode',
      'versionName',
      'packageName',
      'defaultManifestUrl',
      'canRequestPackageInstalls',
      'adsOmitted',
    ]) {
      assert.match(shell, new RegExp(`"${field}"`))
    }
    // Cores without REQUEST_INSTALL_PACKAGES must still return versionName.
    assert.match(shell, /catch \(_: SecurityException\)/)
  })
})
