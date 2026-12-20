import { readRunnerFrameSource } from '../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  admitLightAppBridgeMessage,
  lightAppBridgeMessageFromCurrentFrame,
} from './runnerFrameBridgeGate.ts'

function repliesFor(
  iframeWin: object | null,
  source: object | null,
  data: unknown,
): unknown[] {
  const replies: unknown[] = []
  if (!lightAppBridgeMessageFromCurrentFrame(iframeWin, source)) return replies
  const admission = admitLightAppBridgeMessage(
    { files: { 'main.js': 'console.log(1)' } },
    data,
  )
  if (admission.kind === 'deny') replies.push({ error: admission.reason })
  else if (admission.kind === 'pass') replies.push({ ok: true })
  return replies
}

describe('light-app bridge source', () => {
  it('gives a foreign source no response', () => {
    const frame = { name: 'iframe' }
    const other = { name: 'foreign' }
    const replies = repliesFor(frame, other, {
      source: 'sepzok-cloud-fn',
      type: 'request',
      id: 1,
      method: 'listBackends',
    })
    assert.equal(lightAppBridgeMessageFromCurrentFrame(frame, other), false)
    assert.equal(replies.length, 0)
  })

  it('gives an unmounted iframe no response', () => {
    const source = { name: 'anywhere' }
    const replies = repliesFor(null, source, {
      source: 'sepzok-cloud-fn',
      type: 'request',
      id: 2,
      method: 'listBackends',
    })
    assert.equal(lightAppBridgeMessageFromCurrentFrame(null, source), false)
    assert.equal(lightAppBridgeMessageFromCurrentFrame(null, null), false)
    assert.equal(replies.length, 0)
  })

  it('accepts only the current iframe window', () => {
    const frame = { name: 'iframe' }
    assert.equal(lightAppBridgeMessageFromCurrentFrame(frame, frame), true)
  })

  it('denies clipboard and connections until the app source calls them', () => {
    const frame = { name: 'iframe' }
    const clipboard = repliesFor(frame, frame, {
      source: 'sepzap-clipboard',
      type: 'request',
      id: 11,
      method: 'read',
    })
    assert.equal((clipboard[0] as { error: string }).error, '未授予该桥')
    const connections = repliesFor(frame, frame, {
      source: 'sepzap-connections',
      type: 'request',
      id: 12,
      method: 'get',
    })
    assert.equal((connections[0] as { error: string }).error, '未授予该桥')
    const granted = admitLightAppBridgeMessage(
      { files: { 'main.js': 'sepzok.connections.get("openclaw")' } },
      { source: 'sepzap-connections', type: 'request', id: 13, method: 'get' },
    )
    assert.equal(granted.kind, 'pass')
  })

  it('admits sepzok-gamepad when the app opts in', () => {
    const admission = admitLightAppBridgeMessage(
      { files: { 'main.js': 'sepzok.gamepad.start()' } },
      {
        source: 'sepzok-gamepad',
        type: 'request',
        id: 4,
        method: 'getCapabilities',
      },
    )
    assert.equal(admission.kind, 'pass')
  })

  it('denies share and voxel when the app flags do not grant them', () => {
    const frame = { name: 'iframe' }
    const share = repliesFor(frame, frame, {
      source: 'sepzap-share',
      type: 'request',
      id: 8,
    })
    assert.equal((share[0] as { error: string }).error, '未授予该桥')
    const voxel = admitLightAppBridgeMessage(
      { files: { 'main.js': 'console.log(1)' }, id: 'app-1' },
      { source: 'sepzok-voxel', type: 'request', id: 9 },
    )
    assert.equal(voxel.kind, 'deny')
  })

  it('fails an ungranted sepzok-cloud-fn request', () => {
    const frame = { name: 'iframe' }
    const replies = repliesFor(frame, frame, {
      source: 'sepzok-cloud-fn',
      type: 'request',
      id: 3,
      method: 'listBackends',
    })
    assert.equal(replies.length, 1)
    assert.equal((replies[0] as { error: string }).error, '未授予该桥')
  })
})

function runnerFrameWiringSrc(): string {
  return readRunnerFrameSource()
}

describe('RunnerFrame wiring', () => {
  const src = runnerFrameWiringSrc()

  it('returns before handling when the message is not from the current iframe', () => {
    assert.match(
      src,
      /const onMessage = \(event: MessageEvent\) => \{\n\s+const iframeWin = ctx\.iframeRef\.current\?\.contentWindow \?\? null\n\s+if \(!lightAppBridgeMessageFromCurrentFrame\(iframeWin, event\.source\)\) return/,
    )
    assert.doesNotMatch(src, /!iframeWin \|\|/)
    assert.doesNotMatch(src, /if \(iframeWin && event\.source !== iframeWin\) return/)
  })

  it('gates every bridge predicate except the registered exceptions', () => {
    const gate = readFileSync(
      new URL('./runnerFrameBridgeGate.ts', import.meta.url),
      'utf8',
    )
    const granted = new Set(
      [...gate.matchAll(/source: '([^']+)'/g)].map((hit) => hit[1]),
    )
    const open: Record<string, string> = {
      isRuntimeMessage: 'runtime errors are not a capability bridge',
      isCameraFrameAck: 'frame-ack is dropped unless cameraBridge is granted',
      isStorageMutation: 'writes only this app storage from this iframe',
      isHostBridgeRequest: 'preview stub; the product preset leaves hostBridge off',
    }
    const channelByPredicate: Record<string, string> = {
      isClipboardBridgeRequest: 'sepzap-clipboard',
      isImeBridgeRequest: 'sepzap-ime',
      isCloudFnBridgeRequest: 'sepzok-cloud-fn',
      isCloudCapBridgeRequest: 'sepzok-cloud-cap',
      isConnectionsBridgeRequest: 'sepzap-connections',
      isDeviceBridgeRequest: 'sepzok-device',
      isKeepAliveBridgeRequest: 'sepzap-keepalive',
      isRemindBridgeRequest: 'sepzap-remind',
      isSpeechRecordRequest: 'sepzok-speech-record',
      isHostPermRequest: 'sepzok-host-perm',
      isLlmPrefsRequest: 'sepzap-ai-prefs',
      isSlmPrefsRequest: 'sepzok-reply-prefs',
      isModelSlotBridgeRequest: 'sepzok-model-slots',
      isListPreviewBridgeRequest: 'sepzap-list-preview',
      isQuickActionBridgeRequest: 'sepzap-quick-action',
      isScanBridgeRequest: 'sepzap-scan',
      isHarnessBridgeRequest: 'sepzap-harness',
      isHomeInfoBridgeRequest: 'sepzok-home-info',
      isAlertBridgeRequest: 'sepzap-alert',
      isDrawBridgeRequest: 'sepzok-draw',
      isVoxelBridgeEnvelope: 'sepzok-voxel',
      isShareBridgeRequest: 'sepzap-share',
      isTranslateBridgeRequest: 'sepzok-translate',
      isActivityBridgeRequest: 'sepzok-activity',
      isMotionBridgeRequest: 'sepzok-motion',
      isGamepadBridgeRequest: 'sepzok-gamepad',
      isShakeBridgeRequest: 'sepzok-shake',
      isCameraBridgeRequest: 'sepzok-camera',
      isSessionBridgeRequest: 'sepzok-session',
      isDetectBridgeRequest: 'sepzok-detect',
      isMediaBridgeRequest: 'sepzok-media',
      isFilesBridgeRequest: 'sepzok-files',
      isStoreBridgeRequest: 'sepzok-store',
      isPortBridgeRequest: 'sepzap-ports',
      isLanBridgeRequest: 'sepzap-lan',
      isCapabilityBridgeRequest: 'sepzap-capability',
    }
    const seen = new Set(
      [...src.matchAll(/\bis([A-Za-z]+)\(event\.data\)/g)].map((hit) => `is${hit[1]}`),
    )
    assert.ok(seen.size > 20)
    for (const name of seen) {
      if (open[name]) continue
      const channel = channelByPredicate[name]
      assert.ok(channel, `${name} is not in the bridge grant table`)
      assert.ok(granted.has(channel), `${name} channel ${channel} is missing from the gate`)
    }
  })

  it('re-checks grants and passes the host app id into the cloud function bridge', () => {
    const gate = readFileSync(
      new URL('./runnerFrameBridgeGate.ts', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(gate, /propGrants/)
    assert.match(src, /admitLightAppBridgeMessage\(grantApp, event\.data\)/)
    assert.doesNotMatch(src, /admitLightAppBridgeMessage\(\s*grantApp,\s*event\.data,\s*bridgeIntent/)
    assert.match(
      src,
      /handleCloudFnBridgeRequest\(\s*req,\s*(?:ctx\.)?appIdRef\.current/,
    )
  })
})
