import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import {
  declareDetectedHostCapabilityUse,
  declaredRequestedCapabilities,
  detectHostCapabilityUse,
  mergeCapabilityRequests,
  undeclaredHostCapabilityUse,
} from './hostCapabilityDeclaration.ts'
import { appsNeedingHostCapBackfill } from './migrateHostCapabilityRequests.ts'
import type { PocketApp } from '../types.ts'

describe('detectHostCapabilityUse', () => {
  it('is empty when files have no host AI calls', () => {
    assert.deepEqual(
      detectHostCapabilityUse({
        'index.html': '<p>hello</p>',
        'main.js': 'console.log("hi")',
      }),
      [],
    )
  })

  it('detects sepzok.ai and capability invoke on sepzok-llm', () => {
    const fromAi = detectHostCapabilityUse({
      'main.js': 'sepzok.ai.chat({ messages: [] })',
    })
    assert.equal(fromAi[0]?.connectionId, 'sepzok-llm')
    assert.deepEqual(fromAi[0]?.capabilities, ['chat_completions'])

    const fromInvoke = detectHostCapabilityUse({
      'app.js': `sepzok.capability.invoke('sepzok-llm', 'chat_completions', {})`,
    })
    assert.equal(fromInvoke[0]?.connectionId, 'sepzok-llm')
  })

  it('detects sepzok.image without inferring sepzok-llm', () => {
    const fromImage = detectHostCapabilityUse({
      'main.js': 'sepzok.image.generate({ prompt: "红苹果" })',
    })
    assert.deepEqual(
      fromImage.map((c) => c.connectionId),
      ['sepzok-image'],
    )
  })

  it('detects sepzok.camera without inferring media pick', () => {
    const fromCamera = detectHostCapabilityUse({
      'main.js': 'sepzok.camera.start({ facing: "user" })',
    })
    assert.deepEqual(
      fromCamera.map((c) => c.connectionId),
      ['sepzok-camera'],
    )
    assert.deepEqual(fromCamera[0]?.capabilities, ['camera_preview'])
  })

  it('detects sepzok.detect and watch', () => {
    const still = detectHostCapabilityUse({
      'main.js': 'sepzok.detect.detect({ source: "album" })',
    })
    assert.deepEqual(
      still.map((c) => c.connectionId),
      ['sepzok-detect'],
    )
    assert.deepEqual(still[0]?.capabilities, ['detect'])
    const watch = detectHostCapabilityUse({
      'main.js': 'sepzok.detect.watch({ kinds: ["face"] })',
    })
    assert.deepEqual(watch[0]?.capabilities, ['detect', 'watch'])
  })

  it('detects sepzok.ocr without inferring sepzok-llm', () => {
    const fromOcr = detectHostCapabilityUse({
      'main.js': 'sepzok.ocr.recognize({ source: "album" })',
    })
    assert.deepEqual(
      fromOcr.map((c) => c.connectionId),
      ['sepzok-ocr'],
    )
  })

  it('detects sepzok.video without inferring sepzok-llm', () => {
    const fromVideo = detectHostCapabilityUse({
      'main.js': 'sepzok.video.edit({ op: "sideBySide" })',
    })
    assert.deepEqual(
      fromVideo.map((c) => c.connectionId),
      ['sepzok-video'],
    )
    assert.deepEqual(fromVideo[0]?.capabilities, ['edit'])
  })

  it('detects sepzok.reply without inferring sepzok-llm', () => {
    const fromSlm = detectHostCapabilityUse({
      'main.js':
        '/* Do not call sepzok.ai from this file. */\npocket.slm.chat({ messages: [] })',
    })
    assert.deepEqual(
      fromSlm.map((c) => c.connectionId),
      ['sepzok-reply'],
    )
    const fromReply = detectHostCapabilityUse({
      'main.js': 'sepzok.reply.chat({ messages: [] })',
    })
    assert.deepEqual(
      fromReply.map((c) => c.connectionId),
      ['sepzok-reply'],
    )
  })

  it('does not treat a sepzok.ai prohibition comment as an LLM call', () => {
    assert.deepEqual(
      detectHostCapabilityUse({
        'main.js': '/* Do not call sepzok.ai — that is the programming LLM. */',
      }),
      [],
    )
  })

  it('ignores css and detects speech / web', () => {
    const caps = detectHostCapabilityUse({
      'styles.css': '/* sepzok.ai.chat */',
      'voice.js': 'sepzok.speech.recognize(buf)',
      'search.js': 'sepzok.web.search(q)',
    })
    assert.deepEqual(
      caps.map((c) => c.connectionId),
      ['sepzok-speech', 'sepzok-web'],
    )
  })

  it('treats listen and record as speech_recognize', () => {
    const fromListen = detectHostCapabilityUse({
      'main.js': 'sepzok.speech.listen({ onPartial: fn })',
    })
    assert.deepEqual(fromListen[0]?.capabilities, ['speech_recognize'])
    assert.equal(fromListen[0]?.description, '语音识别')
    const fromRecord = detectHostCapabilityUse({
      'brain.js': 'await pocket.speech.record()',
    })
    assert.deepEqual(fromRecord[0]?.capabilities, ['speech_recognize'])
    assert.equal(fromRecord[0]?.connectionId, 'sepzok-speech')
  })

  it('labels speech playback without a cloud vendor name', () => {
    const tts = detectHostCapabilityUse({
      'main.js': 'await sepzok.speech.speak({ text: "你好" })',
    })
    assert.deepEqual(tts[0]?.capabilities, ['speech_synthesis'])
    assert.equal(tts[0]?.description, '语音播放')
    assert.doesNotMatch(tts[0]?.description || '', /豆包|Doubao/)
    const both = detectHostCapabilityUse({
      'main.js':
        'sepzok.speech.recognize(buf); sepzok.speech.speak({ text: "hi" })',
    })
    assert.equal(both[0]?.description, '语音')
    assert.doesNotMatch(both[0]?.description || '', /豆包|Doubao/)
  })

  it('detects sepzok.media', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.media.pick({ source: "camera" })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-media')
    assert.deepEqual(caps[0]?.capabilities, ['media_pick'])
  })

  it('detects sepzok.files', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.files.save({ name: "shot.png", mimeType: "image/png" })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-files')
    assert.deepEqual(caps[0]?.capabilities, ['files_save'])
  })

  it('detects sepzok.store', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.store.search({ collection: "notes" })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-store')
    assert.deepEqual(caps[0]?.capabilities, [
      'store_read',
    ])
  })

  it('detects sepzok.activity', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.activity.getSteps({ range: "today" })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-activity')
    assert.deepEqual(caps[0]?.capabilities, ['activity_steps'])
  })

  it('detects sepzok.motion', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.motion.start({ hz: 60 })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-motion')
    assert.deepEqual(caps[0]?.capabilities, ['motion'])
  })

  it('detects sepzok.shake without implying sepzok.motion', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.shake.start()',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-shake')
    assert.deepEqual(caps[0]?.capabilities, ['shake'])
    assert.equal(
      caps.some((row) => row.connectionId === 'sepzok-motion'),
      false,
    )
  })

  it('detects sepzok.translate', () => {
    const caps = detectHostCapabilityUse({
      'main.js': 'await sepzok.translate({ text: "今天天气真好" })',
    })
    assert.equal(caps[0]?.connectionId, 'sepzok-translate')
    assert.deepEqual(caps[0]?.capabilities, ['translate'])
  })
})

describe('mergeCapabilityRequests', () => {
  it('rewrites declared pocket-* ids onto sepzap-*', () => {
    const merged = mergeCapabilityRequests(
      [
        {
          connectionId: 'pocket-speech',
          capabilities: ['speech_recognize', 'speech_synthesis'],
        },
      ],
      [],
    )
    assert.equal(merged.length, 1)
    assert.equal(merged[0]?.connectionId, 'sepzok-speech')
  })

  it('unions capabilities on the same connectionId', () => {
    const merged = mergeCapabilityRequests(
      [{ connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] }],
      [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }],
    )
    assert.equal(merged.length, 2)
    assert.ok(merged.some((r) => r.connectionId === 'sepzok-llm'))
  })

  it('does not drop provider-scoped rows', () => {
    const merged = mergeCapabilityRequests(
      [{ provider: 'acme', capabilities: ['read'] }],
      [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }],
    )
    assert.equal(merged.some((r) => r.provider === 'acme'), true)
    assert.equal(merged.some((r) => r.connectionId === 'sepzok-llm'), true)
  })
})

function appWith(
  files: Record<string, string>,
  requestedCapabilities?: PocketApp['requestedCapabilities'],
): PocketApp {
  return {
    id: 'a',
    name: 'x',
    description: '',
    files,
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    role: 'app',
    requestedCapabilities,
  } as PocketApp
}

describe('declaredRequestedCapabilities (runtime reads declarations only)', () => {
  it('never reads code: undeclared host calls stay undeclared', () => {
    assert.deepEqual(
      declaredRequestedCapabilities({ requestedCapabilities: undefined }),
      [],
    )
    assert.deepEqual(
      declaredRequestedCapabilities(
        appWith({ 'main.js': 'sepzok.speech.speak({ text: "1" })' }),
      ),
      [],
    )
  })

  it('an author-cleared app stays cleared (null and [])', () => {
    const files = { 'main.js': 'sepzok.speech.speak({ text: "1" })' }
    assert.deepEqual(declaredRequestedCapabilities(appWith(files, [])), [])
    assert.deepEqual(
      declaredRequestedCapabilities(appWith(files, null as never)),
      [],
    )
  })

  it('keeps declared rows, optional included, and rewrites legacy ids', () => {
    const caps = declaredRequestedCapabilities(
      appWith({}, [
        { connectionId: 'pocket-speech', capabilities: ['speech_synthesis'], optional: true },
      ]),
    )
    assert.equal(caps[0]?.connectionId, 'sepzok-speech')
    assert.equal(caps[0]?.optional, true)
  })
})

describe('undeclaredHostCapabilityUse', () => {
  const speak = { 'main.js': 'sepzok.speech.speak({ text: "1" })' }

  it('lists every detected use when nothing is declared', () => {
    const missing = undeclaredHostCapabilityUse(speak, undefined)
    assert.equal(missing[0]?.connectionId, 'sepzok-speech')
    assert.deepEqual(missing[0]?.capabilities, ['speech_synthesis'])
  })

  it('is empty once the connection and capability are declared, optional or not', () => {
    for (const optional of [false, true]) {
      assert.deepEqual(
        undeclaredHostCapabilityUse(speak, [
          {
            connectionId: 'sepzok-speech',
            capabilities: ['speech_synthesis'],
            ...(optional ? { optional: true as const } : {}),
          },
        ]),
        [],
      )
    }
  })

  it('names the capability that is still missing on a declared connection', () => {
    const missing = undeclaredHostCapabilityUse(
      { 'main.js': 'sepzok.speech.speak({}); sepzok.speech.recognize(b)' },
      [{ connectionId: 'sepzok-speech', capabilities: ['speech_synthesis'] }],
    )
    assert.deepEqual(missing[0]?.capabilities, ['speech_recognize'])
  })

  it('does not accept another connection as cover', () => {
    assert.equal(
      undeclaredHostCapabilityUse(speak, [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ]).length,
      1,
    )
  })
})

describe('declareDetectedHostCapabilityUse (one-time data upgrade)', () => {
  it('declares detected uses as optional first-use rows', () => {
    const next = declareDetectedHostCapabilityUse(
      { 'main.js': 'sepzok.ai.chat({})' },
      undefined,
    )
    assert.equal(next?.[0]?.connectionId, 'sepzok-llm')
    assert.equal(next?.[0]?.optional, true)
  })

  it('returns the same declarations when nothing is missing', () => {
    const declared = [{ connectionId: 'sepzok-llm', capabilities: ['chat_completions'] }]
    assert.equal(
      declareDetectedHostCapabilityUse({ 'main.js': 'sepzok.ai.chat({})' }, declared),
      declared,
    )
    assert.equal(
      declareDetectedHostCapabilityUse({ 'main.js': 'console.log(1)' }, undefined),
      undefined,
    )
  })

  it('does not turn a required row optional when adding a capability to it', () => {
    const next = declareDetectedHostCapabilityUse(
      { 'main.js': 'sepzok.speech.speak({}); sepzok.speech.recognize(b)' },
      [{ connectionId: 'sepzok-speech', capabilities: ['speech_synthesis'] }],
    )
    assert.equal(next?.length, 1)
    assert.equal(next?.[0]?.optional, undefined)
    assert.deepEqual(next?.[0]?.capabilities, ['speech_synthesis', 'speech_recognize'])
  })
})

describe('detectHostCapabilityUse extras', () => {
  it('detects motion and voxel; ignores retired mascot and an empty canvas', () => {
    assert.equal(
      detectHostCapabilityUse({ 'main.js': 'sepzok.motion.start()' })[0]?.connectionId,
      'sepzok-motion',
    )
    assert.deepEqual(detectHostCapabilityUse({ 'main.js': 'sepzok.mascot.show()' }), [])
    assert.equal(
      detectHostCapabilityUse({ 'voxel.json': '{}', 'main.js': 'console.log(1)' })[0]
        ?.connectionId,
      'sepzok-voxel',
    )
    assert.deepEqual(
      detectHostCapabilityUse({
        'index.html': '<canvas></canvas>',
        'main.js': 'const c = document.querySelector("canvas")',
      }),
      [],
    )
  })
})

describe('appsNeedingHostCapBackfill', () => {
  it('selects apps whose files call host APIs without declared caps', () => {
    const apps: PocketApp[] = [
      {
        id: 'old',
        name: 'old',
        description: '',
        files: { 'main.js': 'sepzok.ai.chat({})' },
        entry: 'main.js',
        messages: [],
        createdAt: 0,
        updatedAt: 0,
      },
      {
        id: 'ok',
        name: 'ok',
        description: '',
        files: { 'main.js': 'console.log(1)' },
        entry: 'main.js',
        messages: [],
        createdAt: 0,
        updatedAt: 0,
      },
    ]
    assert.deepEqual(
      appsNeedingHostCapBackfill(apps).map((a) => a.id),
      ['old'],
    )
  })
})
