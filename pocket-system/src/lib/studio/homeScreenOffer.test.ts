import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { resolveHomeScreenOffer } from './homeScreenOffer.ts'

describe('resolveHomeScreenOffer', () => {
  it('pins the light app when the native shortcut API is available', () => {
    assert.equal(
      resolveHomeScreenOffer({
        nativeShell: true,
        standaloneDisplay: false,
        canPinAppShortcut: true,
      }),
      'pin-app',
    )
  })

  it('skips when already in the installed app without pin support', () => {
    assert.equal(
      resolveHomeScreenOffer({
        nativeShell: true,
        standaloneDisplay: false,
        canPinAppShortcut: false,
      }),
      'none',
    )
  })

  it('skips when Sepzok is already running from the Home Screen', () => {
    assert.equal(
      resolveHomeScreenOffer({
        nativeShell: false,
        standaloneDisplay: true,
        canPinAppShortcut: false,
      }),
      'none',
    )
  })

  it('offers Sepzok install in a regular browser', () => {
    assert.equal(
      resolveHomeScreenOffer({
        nativeShell: false,
        standaloneDisplay: false,
        canPinAppShortcut: false,
      }),
      'install-pocket',
    )
  })

  it('prefers pinning the light app over Sepzok install', () => {
    assert.equal(
      resolveHomeScreenOffer({
        nativeShell: false,
        standaloneDisplay: false,
        canPinAppShortcut: true,
      }),
      'pin-app',
    )
  })
})
