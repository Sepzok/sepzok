import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getRegisteredHostPlugin,
  resetHostPluginRuntimeForTests,
} from '../../../src/lib/capability/context.ts'
import {
  classifyDisplayScanPayload,
  currentCastBridge,
  registerCastBridge,
} from '../../../src/lib/castBridge.ts'
import { classifyHostScan } from '../../../src/lib/hostScan.ts'

test('cast display stays unregistered until the host unit is installed', async () => {
  resetHostPluginRuntimeForTests()
  const bridge = currentCastBridge()
  if (bridge) registerCastBridge(bridge)()
  assert.equal(currentCastBridge(), null)
  assert.equal(getRegisteredHostPlugin('cast-display'), undefined)
  assert.equal(classifyDisplayScanPayload('D:abcd1234').kind, 'unknown')
  assert.equal(classifyHostScan('D:abcd1234').kind, 'app')
  const unit = await import('../web/host-units/cast-display.ts')
  assert.equal(currentCastBridge(), null)
  assert.equal(getRegisteredHostPlugin('cast-display'), undefined)
  try {
    unit.hostRegistration.install?.()
    const installed = currentCastBridge()
    assert.ok(installed)
    assert.equal(typeof installed.DisplayCastView, 'function')
    assert.equal(classifyDisplayScanPayload('D:abcd1234').kind, 'display')
    assert.deepEqual(classifyHostScan('D:abcd1234'), {
      kind: 'display',
      code: 'abcd1234',
      rawValue: 'D:abcd1234',
    })
    const registered = getRegisteredHostPlugin('cast-display')
    assert.ok(registered)
    assert.equal(registered.id, 'cast-display')
    assert.deepEqual(registered.provides, ['cast.display'])
    assert.equal(registered.titleKey, 'settings.hostPlugin.castDisplay.title')
  } finally {
    resetHostPluginRuntimeForTests()
    const live = currentCastBridge()
    if (live) registerCastBridge(live)()
  }
})