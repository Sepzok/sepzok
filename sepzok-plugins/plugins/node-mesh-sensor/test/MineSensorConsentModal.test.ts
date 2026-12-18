import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  bindMineSensorConsent,
  currentMeshBridge,
  requestMineSensorConsent,
} from '../../../src/lib/meshBridge.ts'
import { hostRegistration as meshHostRegistration } from '../../node-mesh/web/host-units/node-mesh.ts'
import { hostRegistration as meshSensorHostRegistration } from '../web/host-units/node-mesh-sensor.ts'
import { settleFailedMicCapture } from '../web/components/MineSensorConsentModal.tsx'

if (!currentMeshBridge()) meshHostRegistration.install()
meshSensorHostRegistration.install?.()

type NativeWindow = {
  __sepzokHostBridgeToken?: string
  SepzokAndroid?: {
    pluginCall?: (token: string, pluginId: string, method: string, bodyJson: string) => string
  }
  webkit?: {
    messageHandlers?: {
      sepzokSensorCapture?: {
        postMessage: (body: { token?: string; allowed?: boolean }) => void
      }
    }
  }
}

const host = globalThis as unknown as NativeWindow

afterEach(() => {
  bindMineSensorConsent(null)
  delete host.SepzokAndroid
  delete host.webkit
  delete host.__sepzokHostBridgeToken
})

describe('mic consent sheet', () => {
  it('start failure is record-failed and does not allow the peer session', async () => {
    const src = readFileSync(fileURLToPath(new URL('../web/components/MineSensorConsentModal.tsx', import.meta.url)), 'utf8')
    assert.match(src, /catch \{\s*failMicRecord\(\)/)
    assert.match(src, /function failMicRecord\(\)[\s\S]*settleFailedMicCapture\(\)/)
    assert.doesNotMatch(src, /finish\(true,\s*null\)/)
    assert.doesNotMatch(src, /setPhase\('sent'\)[\s\S]{0,80}settleFailedMicCapture/)

    const native: boolean[] = []
    const ios: boolean[] = []
    host.__sepzokHostBridgeToken = 'sheet-token'
    const bridge = {
      pluginCall(this: unknown, token: string, pluginId: string, method: string, bodyJson: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(token, 'sheet-token')
        assert.equal(pluginId, 'capture-consent')
        assert.equal(method, 'complete')
        const body = JSON.parse(bodyJson) as { token?: string; allowed?: boolean }
        assert.equal(body.token, 'sheet-token')
        native.push(body.allowed === true)
        return '{}'
      },
    }
    host.SepzokAndroid = bridge
    host.webkit = {
      messageHandlers: {
        sepzokSensorCapture: {
          postMessage(body) {
            assert.equal(body.token, 'sheet-token')
            ios.push(body.allowed === true)
          },
        },
      },
    }

    bindMineSensorConsent(() => {})
    const pending = requestMineSensorConsent({
      slot: 'speech.mic',
      sessionId: 'hs_mic_start_fail',
    })
    settleFailedMicCapture()
    const consent = await pending
    assert.equal(consent.allowed, true)
    assert.equal(consent.captured, null)
    assert.equal(
      consent.allowed && !consent.captured?.base64 ? 'record_failed' : 'ok',
      'record_failed',
    )
    assert.deepEqual(native, [false])
    assert.deepEqual(ios, [false])
    assert.ok(!native.includes(true))
  })

  it('forwards an empty token when the host page has none', async () => {
    let seenToken: string | null = null
    let seenBody = ''
    const bridge = {
      pluginCall(this: unknown, token: string, pluginId: string, method: string, bodyJson: string) {
        if (this !== bridge) {
          throw new Error("Java bridge method can't be invoked on a non-injected object")
        }
        assert.equal(pluginId, 'capture-consent')
        assert.equal(method, 'complete')
        seenToken = token
        seenBody = bodyJson
        return '{}'
      },
    }
    host.SepzokAndroid = bridge
    delete host.__sepzokHostBridgeToken
    bindMineSensorConsent(() => {})
    const pending = requestMineSensorConsent({
      slot: 'speech.mic',
      sessionId: 'hs_no_token',
    })
    settleFailedMicCapture()
    await pending
    assert.equal(seenToken, '')
    assert.equal(JSON.parse(seenBody).token, '')
  })
})
