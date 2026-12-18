import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { registerHostPlugin, unregisterHostPlugin } from '../capability/context.ts'
import { installChannelSlot } from '../capability/query.ts'
import { resolveActive } from '../capability/hostPluginState.ts'
import {
  IDEA_CAPABILITIES,
  IDEA_CAPABILITY_COMBOS,
  IDEA_CAPABILITY_GROUPS,
  applyCapabilityPick,
  applyCapabilityScopePick,
  collapseCapabilitySelection,
  capabilityComboPressed,
  shouldRestoreIdeaScopeMulti,
  ideaCapabilitiesForGroup,
  ideaCapabilityIdsFromDraft,
  ideaGenerationCapabilityLabels,
  ideaCapabilityLane,
  ideaCapabilityLanesForGroup,
  ideaComboLanes,
  ideaComboRowCapabilities,
  ideaCombosForLane,
  ideaCameraHostHint,
  ideaDetectHostHint,
  ideaMicRecordHostHint,
  ideaShakeHostHint,
  ideaSpeechOnlineHostHint,
  ideaTranslateOnlineHostHint,
  isIdeaAnyTopicId,
  isIdeaCapabilityId,
  isIdeaComboRowCapabilityId,
  matchedIdeaCapabilityCombo,
  shouldWriteBackIdeaTopic,
} from './ideaCapabilities.ts'

describe('ideaCapabilities', () => {
  beforeEach(() => {
    registerHostPlugin({
      id: 'speech-synthesis',
      kind: 'capability',
      space: 'speech.synthesis',
      provides: [],
      requires: [],
      layer: 'L0',
      titleKey: 'settings.ai.capability.speech_synthesis',
      summaryKey: 'settings.ai.capability.speech_synthesis',
      resolveState: resolveActive,
      settingsVisible: false,
      ready: () => false,
      contributions: [
        {
          point: 'ai.generation',
          id: 'speech.synthesis',
          pluginId: 'speech-synthesis',
          aiGeneration: {
            capabilityId: 'speech.synthesis',
            purposeId: 'speech_synthesis',
            hubGroup: 'voice',
            ideas: [
              {
                id: 'speech_synthesis',
                group: 'speaker',
                lane: 'device',
                titleKey: 'studio.createIm.capability.speech_synthesis',
              },
              {
                id: 'speech_synthesis_online',
                group: 'speaker',
                lane: 'network',
                titleKey: 'studio.createIm.capability.speech_synthesis_online',
              },
            ],
          },
        },
      ],
    })
    installChannelSlot({ capabilities: { 'speech.synthesis': 'on' } })
  })
  afterEach(() => {
    unregisterHostPlugin('speech-synthesis')
    installChannelSlot(null)
  })

  it('lists idea-scope chips without settings plugin ids', () => {
    const ids = IDEA_CAPABILITIES.map((row) => row.id)
    assert.deepEqual(ids, [
      'speech_recognize',
      'speech_recognize_online',
      'speech_synthesis',
      'speech_synthesis_online',
      'slm',
      'llm',
      'translate',
      'translate_online',
      'media',
      'camera',
      'mic_record',
      'ocr',
      'detect',
      'decision',
      'activity',
      'motion',
      'shake',
      'haptic',
      'remind',
      'share',
      'web_search',
      'provide_actions',
    ])
    assert.equal(new Set(ids).size, ids.length)
    for (const row of IDEA_CAPABILITIES) {
      assert.ok(IDEA_CAPABILITY_GROUPS.some((group) => group.id === row.group))
    }
    assert.equal(isIdeaCapabilityId('speechAsrFacade'), false)
    assert.equal(isIdeaCapabilityId('llmLocal'), false)
    assert.equal(isIdeaCapabilityId('speech_recognize'), true)
    assert.ok(ideaCapabilitiesForGroup('microphone').some((row) => row.id === 'speech_recognize'))
    assert.equal(
      ideaCapabilitiesForGroup('sensors').some((row) => row.id === 'shake'),
      false,
    )
    assert.deepEqual(
      ideaComboRowCapabilities().map((row) => row.id),
      ['shake'],
    )
    assert.equal(isIdeaComboRowCapabilityId('shake'), true)
    assert.equal(isIdeaComboRowCapabilityId('motion'), false)
  })

  it('toggles singles and merges combo members without a multi switch', () => {
    assert.deepEqual(applyCapabilityPick([], 'speech_recognize'), ['speech_recognize'])
    assert.deepEqual(applyCapabilityPick(['speech_recognize'], 'slm'), [
      'speech_recognize',
      'slm',
    ])
    assert.deepEqual(applyCapabilityPick(['speech_recognize', 'slm'], 'ocr'), [
      'speech_recognize',
      'slm',
      'ocr',
    ])
    assert.deepEqual(applyCapabilityPick(['speech_recognize', 'slm'], 'speech_recognize'), [
      'slm',
    ])
    assert.deepEqual(applyCapabilityPick([], 'voice-chat'), [
      'speech_recognize',
      'slm',
      'speech_synthesis',
    ])
    assert.deepEqual(
      applyCapabilityPick(
        ['speech_recognize', 'slm', 'speech_synthesis'],
        'ocr',
      ),
      ['speech_recognize', 'slm', 'speech_synthesis', 'ocr'],
    )
    assert.deepEqual(
      applyCapabilityPick(
        ['speech_recognize', 'slm', 'speech_synthesis'],
        'voice-chat',
      ),
      [],
    )
    assert.deepEqual(applyCapabilityPick(['ocr'], 'voice-chat'), [
      'ocr',
      'speech_recognize',
      'slm',
      'speech_synthesis',
    ])
    assert.deepEqual(applyCapabilityPick(['slm'], 'unknown'), ['slm'])
    assert.deepEqual(applyCapabilityPick([], 'shake'), ['shake'])
    assert.deepEqual(applyCapabilityPick(['shake'], 'shake'), [])
    assert.deepEqual(applyCapabilityPick(['shake'], 'motion'), ['shake', 'motion'])
  })

  it('replaces on single-select and keeps an exact combo when collapsing', () => {
    assert.deepEqual(
      applyCapabilityScopePick(['ocr'], 'slm', false),
      ['slm'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['provide_actions', 'ocr'], 'slm', false),
      ['slm', 'provide_actions'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['ocr', 'slm'], 'provide_actions', false),
      ['ocr', 'slm', 'provide_actions'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['ocr', 'provide_actions'], 'provide_actions', false),
      ['ocr'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['ocr'], 'slm', true),
      ['ocr', 'slm'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['ocr'], 'voice-chat', false),
      ['speech_recognize', 'slm', 'speech_synthesis'],
    )
    assert.deepEqual(
      applyCapabilityScopePick(['ocr', 'provide_actions'], 'voice-chat', false),
      ['speech_recognize', 'slm', 'speech_synthesis', 'provide_actions'],
    )
    assert.deepEqual(collapseCapabilitySelection(['ocr', 'slm']), ['slm'])
    assert.deepEqual(
      collapseCapabilitySelection(['ocr', 'slm', 'provide_actions']),
      ['slm', 'provide_actions'],
    )
    assert.equal(
      shouldRestoreIdeaScopeMulti({
        categoryIds: ['finance'],
        topicIds: [],
        capabilityIds: ['ocr', 'provide_actions'],
      }),
      false,
    )
    assert.deepEqual(
      collapseCapabilitySelection([
        'speech_recognize',
        'slm',
        'speech_synthesis',
      ]),
      ['speech_recognize', 'slm', 'speech_synthesis'],
    )
    assert.equal(
      shouldRestoreIdeaScopeMulti({
        categoryIds: ['finance'],
        topicIds: [],
        capabilityIds: ['ocr', 'slm'],
      }),
      true,
    )
    assert.equal(
      shouldRestoreIdeaScopeMulti({
        categoryIds: ['finance'],
        topicIds: [],
        capabilityIds: ['speech_recognize', 'slm', 'speech_synthesis'],
      }),
      false,
    )
    assert.equal(
      shouldRestoreIdeaScopeMulti({
        categoryIds: ['finance'],
        topicIds: [],
        capabilityIds: ['ocr'],
        invokeActionKeys: ['pkg:notes::write', 'pkg:notes::search'],
      }),
      true,
    )
    assert.equal(
      shouldRestoreIdeaScopeMulti({
        categoryIds: ['finance', 'life'],
        topicIds: [],
        capabilityIds: ['ocr'],
      }),
      true,
    )
    assert.equal(ideaShakeHostHint('zh-CN'), '摇动：用宿主摇动事件（sepzok.shake），不要自己用加速度计算。')
    assert.equal(
      ideaShakeHostHint('en'),
      'Shake: use the host shake event (sepzok.shake). Do not compute shake from accelerometer readings.',
    )
    assert.match(ideaCameraHostHint('zh-CN'), /sepzok\.camera/)
    assert.match(ideaCameraHostHint('en'), /sepzok\.camera/)
    assert.match(ideaCameraHostHint('zh-CN'), /实时画面/)
    assert.match(ideaCameraHostHint('en'), /Live view/)
    assert.match(ideaCameraHostHint('zh-CN'), /iframe.*getUserMedia/)
    assert.equal(
      IDEA_CAPABILITIES.find((row) => row.id === 'camera')?.titleZh,
      '实时画面',
    )
    assert.match(ideaDetectHostHint('zh-CN'), /sepzok\.detect/)
    assert.doesNotMatch(ideaDetectHostHint('zh-CN'), /人脸识别/)
    assert.match(ideaMicRecordHostHint('zh-CN'), /sepzok\.speech\.record/)
    assert.deepEqual(
      IDEA_CAPABILITY_GROUPS.map((g) => g.id),
      [
        'camera',
        'microphone',
        'speaker',
        'look',
        'sensors',
        'intelligence',
        'system',
      ],
    )
    assert.deepEqual(
      IDEA_CAPABILITY_GROUPS.map((g) => g.titleZh),
      ['摄像头', '麦克风', '扬声器', '看图', '传感器', '智能', '系统'],
    )
    for (const banned of ['识图', '喇叭', '采集', '传感', '其它', '语音']) {
      assert.equal(
        IDEA_CAPABILITY_GROUPS.some((g) => g.titleZh === banned),
        false,
        banned,
      )
    }
    assert.equal(
      IDEA_CAPABILITIES.find((row) => row.id === 'media')?.group,
      'camera',
    )
    assert.deepEqual(
      ideaCapabilitiesForGroup('camera').map((row) => row.id),
      ['media', 'camera'],
    )
    assert.deepEqual(
      ideaCapabilitiesForGroup('microphone').map((row) => row.id),
      ['speech_recognize', 'speech_recognize_online', 'mic_record'],
    )
    assert.deepEqual(
      ideaCapabilitiesForGroup('speaker').map((row) => row.id),
      ['speech_synthesis', 'speech_synthesis_online'],
    )
    assert.deepEqual(
      ideaCapabilitiesForGroup('look').map((row) => row.id),
      ['ocr', 'detect', 'decision'],
    )
    assert.deepEqual(
      ideaCapabilitiesForGroup('system').map((row) => row.id),
      ['remind', 'share', 'web_search'],
    )
    assert.equal(
      IDEA_CAPABILITIES.some(
        (row) => (row.id as string) === 'palm' || row.titleZh.includes('手掌'),
      ),
      false,
    )
  })

  it('derives combo pressed from exact member coverage', () => {
    assert.equal(capabilityComboPressed([], 'voice-chat'), false)
    assert.equal(
      capabilityComboPressed(
        ['speech_recognize', 'speech_synthesis'],
        'voice-chat',
      ),
      false,
    )
    assert.equal(
      capabilityComboPressed(
        ['speech_recognize', 'slm', 'speech_synthesis'],
        'voice-chat',
      ),
      true,
    )
    assert.equal(
      capabilityComboPressed(
        ['speech_recognize', 'slm', 'speech_synthesis', 'ocr'],
        'voice-chat',
      ),
      true,
    )
    const voice = applyCapabilityPick(
      ['speech_recognize', 'slm', 'speech_synthesis'],
      'slm',
    )
    assert.equal(capabilityComboPressed(voice, 'voice-chat'), false)
    assert.deepEqual(voice, ['speech_recognize', 'speech_synthesis'])
    assert.equal(capabilityComboPressed(voice, 'dictate-speak'), true)
    assert.equal(
      matchedIdeaCapabilityCombo(['speech_recognize', 'slm', 'speech_synthesis'])
        ?.id,
      'voice-chat',
    )
    assert.equal(
      matchedIdeaCapabilityCombo([
        'speech_recognize',
        'slm',
        'speech_synthesis',
        'provide_actions',
      ])?.id,
      'voice-chat',
    )
    assert.equal(
      matchedIdeaCapabilityCombo([
        'speech_recognize',
        'slm',
        'speech_synthesis',
        'ocr',
      ]),
      undefined,
    )
    assert.deepEqual(
      IDEA_CAPABILITY_COMBOS.map((row) => row.id),
      [
        'voice-chat',
        'voice-chat-online',
        'look-read',
        'dictate-speak',
        'dictate-speak-online',
        'steps-remind',
      ],
    )
    assert.equal(capabilityComboPressed([], 'voice-chat-online'), false)
    assert.equal(
      capabilityComboPressed(
        ['speech_recognize_online', 'llm', 'speech_synthesis_online'],
        'voice-chat-online',
      ),
      true,
    )
    assert.deepEqual(applyCapabilityPick([], 'voice-chat-online'), [
      'speech_recognize_online',
      'llm',
      'speech_synthesis_online',
    ])
    assert.deepEqual(applyCapabilityPick([], 'dictate-speak-online'), [
      'speech_recognize_online',
      'speech_synthesis_online',
    ])
  })

  it('assigns one lane per chip and forbids mixed combos', () => {
    for (const row of IDEA_CAPABILITIES) {
      assert.ok(row.lane === 'device' || row.lane === 'network')
      assert.notEqual(row.lane, 'both')
    }
    for (const combo of IDEA_CAPABILITY_COMBOS) {
      assert.ok(combo.lane === 'device' || combo.lane === 'network')
      assert.equal(
        combo.members.every((id) => ideaCapabilityLane(id) === combo.lane),
        true,
        combo.id,
      )
    }
    assert.equal(ideaCapabilityLane('translate'), 'device')
    assert.equal(ideaCapabilityLane('translate_online'), 'network')
    assert.equal(ideaCapabilityLane('speech_recognize'), 'device')
    assert.equal(ideaCapabilityLane('speech_recognize_online'), 'network')
    assert.equal(ideaCapabilityLane('llm'), 'network')
    assert.equal(ideaCapabilityLane('web_search'), 'network')
    assert.equal(ideaCapabilityLane('voice-chat'), 'device')
    assert.equal(ideaCapabilityLane('voice-chat-online'), 'network')
    assert.deepEqual(
      ideaCombosForLane('network').map((row) => row.id),
      ['voice-chat-online', 'dictate-speak-online'],
    )
    assert.ok(
      ideaCapabilitiesForGroup('intelligence', 'device').some((row) => row.id === 'translate'),
    )
    assert.ok(
      ideaCapabilitiesForGroup('intelligence', 'network').some(
        (row) => row.id === 'translate_online',
      ),
    )
    assert.equal(
      ideaCapabilitiesForGroup('intelligence', 'device').some((row) => row.id === 'llm'),
      false,
    )
    assert.equal(ideaComboRowCapabilities('network').length, 0)
    assert.deepEqual(ideaComboLanes(), ['device', 'network'])
    assert.deepEqual(ideaCapabilityLanesForGroup('camera'), ['device'])
    assert.deepEqual(ideaCapabilityLanesForGroup('look'), ['device'])
    assert.deepEqual(ideaCapabilityLanesForGroup('sensors'), ['device'])
    assert.deepEqual(ideaCapabilityLanesForGroup('microphone'), [
      'device',
      'network',
    ])
    assert.deepEqual(ideaCapabilityLanesForGroup('speaker'), [
      'device',
      'network',
    ])
    assert.deepEqual(ideaCapabilityLanesForGroup('intelligence'), [
      'device',
      'network',
    ])
    assert.deepEqual(ideaCapabilityLanesForGroup('system'), [
      'device',
      'network',
    ])
    assert.match(ideaSpeechOnlineHostHint('zh-CN'), /sepzok\.speech/)
    assert.match(ideaSpeechOnlineHostHint('en'), /sepzok\.speech/)
    assert.match(ideaSpeechOnlineHostHint('zh-CN'), /不要另接云语音 SDK/)
    assert.match(ideaTranslateOnlineHostHint('zh-CN'), /sepzok\.translate/)
    assert.match(ideaTranslateOnlineHostHint('zh-CN'), /不要用 sepzok\.ai/)
  })

  it('keeps draft ids in catalog order of first appearance', () => {
    assert.deepEqual(
      ideaCapabilityIdsFromDraft({
        capabilityIds: ['ocr', 'bogus', 'ocr', 'slm', ''],
      }),
      ['ocr', 'slm'],
    )
    assert.equal(isIdeaAnyTopicId('any'), true)
    assert.equal(isIdeaAnyTopicId('ledger'), false)
    assert.equal(shouldWriteBackIdeaTopic('any'), false)
    assert.equal(shouldWriteBackIdeaTopic('custom'), false)
    assert.equal(shouldWriteBackIdeaTopic('ledger'), true)
  })
})

describe('ideaCapabilities native parity', () => {
  it('Kotlin static suggest_idea table matches the web core rows (no generation ids)', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const kt = readFileSync(
      join(
        here,
        '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioSuggestIdea.kt',
      ),
      'utf8',
    )
    const start = kt.indexOf('val CAPABILITIES =')
    const end = kt.indexOf('val COMBOS =')
    assert.ok(start > 0 && end > start)
    const block = kt.slice(start, end)
    const nativeIds = [...block.matchAll(/Capability\("([a-z_]+)"/g)].map((m) => m[1]).sort()
    const webIds = IDEA_CAPABILITIES.map((row) => row.id).sort()
    assert.deepEqual(nativeIds, webIds)
  })

  it('generation labels only come from the registry, never core ids', () => {
    assert.deepEqual(ideaGenerationCapabilityLabels(['speech_recognize']), {})
    assert.deepEqual(ideaGenerationCapabilityLabels(undefined), {})
  })
})
