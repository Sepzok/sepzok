import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  capabilityBridgeInjectionAllowed,
  lightAppBridgeDeniedReason,
  resolveLightAppRuntimeBridgeFlags,
  resolveLightAppRuntimeDocumentOptions,
} from './lightAppRuntimeBridges.ts'

describe('lightAppRuntimeBridges', () => {
  it('allows capability bridge for official host caps without gateway pair', () => {
    const decisionApp = {
      files: {
        'main.js': 'sepzok.decision.systemOne({ state: "", questions: {} })',
      },
      requestedCapabilities: [
        {
          connectionId: 'sepzok-decision',
          capabilities: ['systemOne'],
          description: '本机决策',
        },
      ],
    }
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: 'demo-decision',
        app: decisionApp,
        gatewayPaired: false,
      }),
      true,
    )
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: 'demo-decision',
        app: decisionApp,
        gatewayPaired: true,
      }),
      true,
    )
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: null,
        app: decisionApp,
        gatewayPaired: false,
      }),
      false,
    )
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: 'plain',
        app: { files: { 'main.js': 'console.log(1)' } },
        gatewayPaired: false,
      }),
      false,
    )
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: 'invoke-only',
        app: {
          files: {
            'main.js':
              'await sepzok.capability.invoke("pkg:notes", "write", {})',
          },
        },
        gatewayPaired: false,
      }),
      true,
    )
    assert.equal(
      capabilityBridgeInjectionAllowed({
        appId: 'legacy-invoke',
        app: {
          files: {
            'main.js': 'zaoget.capability.invoke("sepzok-llm", "chat", {})',
          },
        },
        gatewayPaired: false,
      }),
      true,
    )
  })

  it('enables capabilityBridge from caps, inferred speech, or capability.invoke in source', () => {
    const withCaps = resolveLightAppRuntimeBridgeFlags({
      files: { 'index.html': '<html></html>' },
      requestedCapabilities: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
    })
    assert.equal(withCaps.capabilityBridge, true)
    assert.equal(withCaps.shareBridge, false)
    assert.equal(withCaps.lanBridge, false)
    assert.equal(withCaps.imeBridge, false)

    const bare = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'console.log("hi")' },
    })
    assert.equal(bare.capabilityBridge, false)
    assert.equal(bare.clipboardBridge, false)
    assert.equal(bare.connectionsBridge, false)
    assert.equal(
      lightAppBridgeDeniedReason(
        { files: { 'main.js': 'console.log("hi")' } },
        'clipboardBridge',
      ),
      '未授予该桥',
    )
    assert.equal(
      lightAppBridgeDeniedReason(
        { files: { 'main.js': 'console.log("hi")' } },
        'connectionsBridge',
      ),
      '未授予该桥',
    )
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'sepzok.clipboard.read()' },
      }).clipboardBridge,
      true,
    )
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'sepzok.connections.list()' },
      }).connectionsBridge,
      true,
    )

    const byInvoke = resolveLightAppRuntimeBridgeFlags({
      files: {
        'main.js':
          'await sepzok.capability.invoke("pkg:notes", "write", { text: "x" })',
      },
    })
    assert.equal(byInvoke.capabilityBridge, true)
  })

  it('does not infer capabilityBridge from speech listen source; the declaration decides', () => {
    const flags = resolveLightAppRuntimeBridgeFlags({
      files: { 'brain.js': 'sepzok.speech.listen({ onPartial: fn })' },
    })
    assert.equal(flags.capabilityBridge, false)
  })

  it('enables capabilityBridge from declared pocket-speech', () => {
    const flags = resolveLightAppRuntimeBridgeFlags({
      files: { 'index.html': '<html></html>' },
      requestedCapabilities: [
        { connectionId: 'pocket-speech', capabilities: ['speech_recognize'] },
      ],
    })
    assert.equal(flags.capabilityBridge, true)
  })

  it('detects share/lan/ime/remind from source markers and ports metadata', () => {
    const flags = resolveLightAppRuntimeBridgeFlags({
      files: {
        'main.js':
          'await sepzok.share.send({}); sepzok.lan.createRoom(); sepzok.ime.status()',
      },
      ports: [{ id: 'out', direction: 'output', payloadType: 'text' }],
    })
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
        acceptKeyboard: true,
      }).imeBridge,
      true,
    )
    assert.equal(flags.shareBridge, true)
    assert.equal(flags.lanBridge, true)
    assert.equal(flags.imeBridge, true)
    assert.equal(flags.imePinyinBridge, false)

    const pinyinFlags = resolveLightAppRuntimeBridgeFlags({
      files: {
        'main.js': 'await sepzok.ime.pinyin.type({ letter: "n" })',
      },
    })
    assert.equal(pinyinFlags.imeBridge, true)
    assert.equal(pinyinFlags.imePinyinBridge, true)
    assert.equal(flags.portsBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'sepzok.ports.pull({ packageKey: "notes.inbox", portId: "out" })' },
      }).portsBridge,
      true,
    )

    const opts = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': 'sepzok.remind.schedule({})' },
      },
      'app-1',
    )
    assert.equal(opts.remindBridge, true)
    assert.equal(opts.keepAliveBridge, false)
    assert.equal(opts.capabilityBridge, false)
    assert.equal(opts.homeInfoBridge, false)

    const keepAlive = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': 'sepzok.keepAlive.start({ title: "对讲进行中" })' },
      },
      'app-1',
    )
    assert.equal(keepAlive.keepAliveBridge, true)
    assert.equal(
      resolveLightAppRuntimeDocumentOptions(
        {
          files: { 'main.js': 'sepzok.keepAlive.start({})' },
        },
        '',
      ).keepAliveBridge,
      false,
    )
  })

  it('opts motionBridge in from sepzok-motion capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-motion', capabilities: ['motion'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.motion.start({ hz: 60 })' },
    })
    assert.equal(byCap.motionBridge, true)
    assert.equal(bySource.motionBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).motionBridge,
      false,
    )
  })

  it('opts gamepadBridge in from sepzok-gamepad capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-gamepad', capabilities: ['gamepad'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.gamepad.start()' },
    })
    assert.equal(byCap.gamepadBridge, true)
    assert.equal(bySource.gamepadBridge, true)
    assert.equal(
      resolveLightAppRuntimeDocumentOptions(
        {
          files: { 'main.js': '' },
          requestedCapabilities: [
            { connectionId: 'sepzok-gamepad', capabilities: ['gamepad'] },
          ],
        },
        'app-1',
      ).gamepadBridge,
      false,
    )
  })

  it('opts shakeBridge in from sepzok-shake without injecting motion', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-shake', capabilities: ['shake'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.shake.start()' },
    })
    assert.equal(byCap.shakeBridge, true)
    assert.equal(byCap.motionBridge, false)
    assert.equal(bySource.shakeBridge, true)
    assert.equal(bySource.motionBridge, false)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).shakeBridge,
      false,
    )
  })

  it('opts activityBridge in from sepzok-activity capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-activity', capabilities: ['activity_steps'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.activity.getSteps({ range: "today" })' },
    })
    assert.equal(byCap.activityBridge, true)
    assert.equal(bySource.activityBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).activityBridge,
      false,
    )
  })

  it('opts translateBridge in from sepzok-translate capability or source marker, without a space gate', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-translate', capabilities: ['translate'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'await sepzok.translate({ text: "今天天气真好" })' },
    })
    assert.equal(byCap.translateBridge, true)
    assert.equal(bySource.translateBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).translateBridge,
      false,
    )
    const opts = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': 'sepzok.translate({ text: "hi" })' },
      },
      'app-translate',
    )
    assert.equal(opts.translateBridge, true)
  })

  it('opts cameraBridge independently of media pick', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-camera', capabilities: ['camera_preview'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.camera.start({ facing: "user" })' },
    })
    assert.equal(byCap.cameraBridge, true)
    assert.equal(byCap.mediaBridge, false)
    assert.equal(bySource.cameraBridge, true)
    assert.equal(bySource.mediaBridge, false)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'sepzok.media.pick({ source: "album" })' },
      }).cameraBridge,
      false,
    )
  })

  it('opts videoBridge in from sepzok-video capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-video', capabilities: ['edit'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.video.edit({ op: "trim" })' },
    })
    assert.equal(byCap.videoBridge, true)
    assert.equal(bySource.videoBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).videoBridge,
      false,
    )
  })

  it('opts decisionBridge in from sepzok-decision capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-decision', capabilities: ['systemOne'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.decision.systemOne({ state: "", questions: {} })' },
    })
    assert.equal(byCap.decisionBridge, true)
    assert.equal(bySource.decisionBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).decisionBridge,
      false,
    )
  })

  it('opts detectBridge in from sepzok-detect capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-detect', capabilities: ['detect'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.detect.watch({})' },
    })
    assert.equal(byCap.detectBridge, true)
    assert.equal(bySource.detectBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).detectBridge,
      false,
    )
  })

  it('opts filesBridge in from sepzok-files capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-files', capabilities: ['files_save'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.files.save({ name: "a.png" })' },
    })
    assert.equal(byCap.filesBridge, true)
    assert.equal(bySource.filesBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).filesBridge,
      false,
    )
  })

  it('opts storeBridge in only from declared sepzok-store capability', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        {
          connectionId: 'sepzok-store',
          capabilities: ['store_read', 'store_write'],
        },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.store.search({ collection: "notes" })' },
    })
    assert.equal(byCap.storeBridge, true)
    assert.equal(bySource.storeBridge, false)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).storeBridge,
      false,
    )
  })

  it('opts mediaBridge in from sepzok-media capability or source marker', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-media', capabilities: ['media_pick'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.media.pick({ source: "album" })' },
    })
    assert.equal(byCap.mediaBridge, true)
    assert.equal(bySource.mediaBridge, true)
    assert.equal(
      resolveLightAppRuntimeBridgeFlags({
        files: { 'main.js': 'console.log(1)' },
      }).mediaBridge,
      false,
    )
  })

  it('opts homeInfoBridge from sepzok.home.info source marker', () => {
    const bySource = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': 'sepzok.home.info.say({ text: "hi" })' },
      },
      'app-home-info',
    )
    assert.equal(bySource.homeInfoBridge, true)
    assert.equal(
      resolveLightAppRuntimeDocumentOptions(
        { files: { 'main.js': 'console.log(1)' } },
        'app-plain',
      ).homeInfoBridge,
      false,
    )
  })

  it('opts voxelBridge in from a declared sepzok-voxel world only, not from source or voxel_world', () => {
    const byCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-voxel', capabilities: ['world'] },
      ],
    })
    const byWrongCap = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': '' },
      requestedCapabilities: [
        { connectionId: 'sepzok-voxel', capabilities: ['voxel_world'] },
      ],
    })
    const bySource = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'await sepzok.voxel.createWorld({ seed: 1 })' },
    })
    assert.equal(byCap.voxelBridge, true)
    assert.equal(byWrongCap.voxelBridge, false)
    assert.equal(bySource.voxelBridge, false)
    const opts = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': 'sepzok.voxel.createWorld({})' },
      },
      'app-voxel',
    )
    assert.equal(opts.voxelBridge, false)
    assert.equal(
      resolveLightAppRuntimeDocumentOptions(
        {
          files: { 'main.js': 'sepzok.voxel.createWorld({})' },
        },
        '',
      ).voxelBridge,
      false,
    )
  })

  it('requests webBridge when sepzok-web capability is declared', () => {
    const opts = resolveLightAppRuntimeDocumentOptions(
      {
        files: { 'main.js': '' },
        requestedCapabilities: [
          {
            connectionId: 'sepzok-web',
            capabilities: ['web_search'],
          },
        ],
      },
      'app-web',
    )
    assert.equal(opts.capabilityBridge, true)
    assert.equal(opts.webBridge, false)
  })

  it('denies sepzok-cloud-fn unless the app source uses that bridge', () => {
    const bare = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'console.log(1)' },
    })
    assert.equal(bare.cloudFnBridge, false)
    assert.equal(
      lightAppBridgeDeniedReason(
        { files: { 'main.js': 'console.log(1)' } },
        'cloudFnBridge',
      ),
      '未授予该桥',
    )
    const granted = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.cloud.fn.invoke({})' },
    })
    assert.equal(granted.cloudFnBridge, true)
    assert.equal(
      lightAppBridgeDeniedReason(
        { files: { 'main.js': 'sepzok.cloud.fn.invoke({})' } },
        'cloudFnBridge',
      ),
      null,
    )
    const capOnly = resolveLightAppRuntimeBridgeFlags({
      files: { 'main.js': 'sepzok.cloud.capability.listApps()' },
    })
    assert.equal(capOnly.cloudCapBridge, true)
    assert.equal(capOnly.cloudFnBridge, false)
  })
})
