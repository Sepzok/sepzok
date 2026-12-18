import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  missingVariantMessage,
  skinIdForTheme,
  themeHasVariant,
  themeIdFromSkinId,
  themeVariants,
} from './themes.ts'

describe('themes', () => {
  it('merges plain-dark into the plain family', () => {
    assert.equal(themeIdFromSkinId('plain-dark'), 'plain')
    assert.equal(themeIdFromSkinId('plain'), 'plain')
    assert.deepEqual(themeVariants('plain'), ['light', 'dark'])
    assert.equal(skinIdForTheme('plain', 'light'), 'plain')
    assert.equal(skinIdForTheme('plain', 'dark'), 'plain-dark')
    assert.equal(themeHasVariant('plain', 'light'), true)
    assert.equal(themeHasVariant('plain', 'dark'), true)
  })

  it('merges terminal-dark into the terminal family', () => {
    assert.equal(themeIdFromSkinId('terminal-dark'), 'terminal')
    assert.equal(themeIdFromSkinId('terminal'), 'terminal')
    assert.deepEqual(themeVariants('terminal'), ['light', 'dark'])
    assert.equal(skinIdForTheme('terminal', 'light'), 'terminal')
    assert.equal(skinIdForTheme('terminal', 'dark'), 'terminal-dark')
  })

  it('merges cobalt-dark into the cobalt family', () => {
    assert.equal(themeIdFromSkinId('cobalt-dark'), 'cobalt')
    assert.equal(themeIdFromSkinId('cobalt'), 'cobalt')
    assert.deepEqual(themeVariants('cobalt'), ['light', 'dark'])
    assert.equal(skinIdForTheme('cobalt', 'light'), 'cobalt')
    assert.equal(skinIdForTheme('cobalt', 'dark'), 'cobalt-dark')
  })

  it('hum has both modes; bloom is dark-only', () => {
    assert.equal(themeHasVariant('hum', 'light'), true)
    assert.equal(themeHasVariant('hum', 'dark'), true)
    assert.equal(themeHasVariant('bloom', 'dark'), true)
    assert.equal(themeHasVariant('bloom', 'light'), false)
    assert.equal(themeHasVariant('cobalt', 'dark'), true)
    assert.equal(missingVariantMessage('cobalt', 'dark'), null)
    assert.equal(missingVariantMessage('hum', 'dark'), null)
  })
})
