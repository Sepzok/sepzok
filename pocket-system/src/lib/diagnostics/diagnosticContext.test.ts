import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { installChannelSlot } from '../capability/query.ts'
import {
  detectDiagnosticPlatform,
  diagnosticChannelId,
} from './diagnosticContext.ts'

const originalWindow = (globalThis as { window?: unknown }).window

function setWindow(value: unknown) {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value,
  })
}

afterEach(() => {
  installChannelSlot(null)
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: originalWindow,
  })
})

describe('detectDiagnosticPlatform', () => {
  it('is node without a window', () => {
    setWindow(undefined)
    assert.equal(detectDiagnosticPlatform(), 'node')
  })

  it('detects the installed shells by bridge presence', () => {
    setWindow({ SepzokAndroid: {} })
    assert.equal(detectDiagnosticPlatform(), 'android')
    setWindow({ SepzokIos: {} })
    assert.equal(detectDiagnosticPlatform(), 'ios')
    setWindow({ SepzokMac: {} })
    assert.equal(detectDiagnosticPlatform(), 'macos')
  })

  it('falls back to web when no shell bridge is present', () => {
    setWindow({})
    assert.equal(detectDiagnosticPlatform(), 'web')
  })
})

describe('diagnosticChannelId', () => {
  it('reads the channel from the installed slot', () => {
    setWindow({})
    installChannelSlot({ profileId: 'ios-intl-store' })
    assert.equal(diagnosticChannelId(), 'ios-intl-store')
  })

  it('is empty when the build has no channel', () => {
    setWindow({})
    assert.equal(diagnosticChannelId(), '')
  })
})
