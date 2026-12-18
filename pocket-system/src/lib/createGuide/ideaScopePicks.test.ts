import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { registerHostPlugin, unregisterHostPlugin } from '../capability/context.ts'
import { resolveActive } from '../capability/hostPluginState.ts'
import { installChannelSlot } from '../capability/query.ts'
import { CREATE_PREF_DEFS } from '../studio/createPrefs.ts'
import {
  ideaScopeCapabilityFolderId,
  ideaScopeCapabilityPicks,
  ideaScopePickGroups,
  ideaScopePrefCatalog,
  ideaScopePrefOptions,
  ideaScopePrefPicks,
  ideaScopePurposePicks,
  formatIdeaScopeSteerUserText,
  iterateScopeConfirmBody,
} from './ideaScopePicks.ts'

const tr = (key: string) => key

describe('ideaScopePicks', () => {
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

  it('hides a purpose category when a topic in that category is selected', () => {
    const chips = ideaScopePurposePicks({
      locale: 'zh-CN',
      categoryIds: ['finance', 'tools'],
      topicIds: ['ledger'],
    })
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['topic:ledger', 'cat:tools'],
    )
    assert.equal(chips[0]?.label, '收支')
    assert.equal(chips[0]?.parentLabel, '财经')
    assert.equal(chips[1]?.label, '工具')
    assert.ok(chips.every((chip) => chip.jump.tab === 'theme'))
    assert.equal(chips[0]?.clear?.type, 'purpose-topic')
    assert.equal(chips[1]?.clear?.type, 'purpose-cat')
  })

  it('keeps selected brainstorm words on the purpose row', () => {
    const chips = ideaScopePurposePicks({
      locale: 'zh-CN',
      categoryIds: [],
      topicIds: [],
      sparkPicks: ['夜跑', '发票'],
    })
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['spark:夜跑', 'spark:发票'],
    )
    assert.equal(chips[0]?.clear?.type, 'spark')
    assert.equal(chips[0]?.jump.tab, 'theme')
  })

  it('shows the uncovered category when no topic is picked', () => {
    const chips = ideaScopePurposePicks({
      locale: 'en',
      categoryIds: ['finance'],
      topicIds: [],
    })
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['cat:finance'],
    )
    assert.equal(chips[0]?.label, 'Finance')
  })

  it('keeps games as a purpose parent and out of preference tokens', () => {
    const purpose = ideaScopePurposePicks({
      locale: 'zh-CN',
      categoryIds: ['games'],
      topicIds: ['action'],
    })
    assert.deepEqual(
      purpose.map((chip) => chip.key),
      ['topic:action'],
    )
    assert.equal(purpose[0]?.label, '动作')
    assert.equal(purpose[0]?.parentLabel, '游戏')
    assert.equal(purpose[0]?.jump.tab, 'theme')

    const catalog = ideaScopePrefCatalog({ situation: 'game', form: 'game' })
    assert.ok(!catalog.some((def) => def.id === 'form'))
    const prefs = ideaScopePrefPicks({
      situation: 'game',
      form: 'game',
      answers: { form: 'game', surface: 'light' },
      tr,
    })
    assert.ok(!prefs.some((chip) => chip.key.startsWith('pref:form:')))
    assert.ok(!prefs.some((chip) => chip.label === 'studio.createPrefs.opt.form.game'))

    const utilityForm = ideaScopePrefCatalog({
      situation: 'utility',
      form: 'app',
    }).find((def) => def.id === 'form')
    assert.ok(utilityForm)
    assert.deepEqual(
      ideaScopePrefOptions(utilityForm).map((opt) => opt.id),
      ['app'],
    )
  })

  it('collapses a longer combo and leaves leftover singles', () => {
    const chips = ideaScopeCapabilityPicks(
      [
        'speech_recognize',
        'slm',
        'speech_synthesis',
        'ocr',
      ],
      'zh-CN',
    )
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['combo:voice-chat', 'cap:ocr'],
    )
    assert.equal(chips[0]?.label, '语音对话')
    assert.equal(chips[0]?.bundle, true)
    assert.equal(chips[0]?.jump.capGroupId, 'combo')
    assert.equal(chips[1]?.jump.capGroupId, 'look')
    assert.ok(!chips.some((chip) => chip.key === 'combo:dictate-speak'))
    assert.ok(!chips.some((chip) => chip.key.startsWith('cap:speech_')))
  })

  it('does not emit a shorter combo when a longer covering combo matches', () => {
    const chips = ideaScopeCapabilityPicks(
      ['speech_recognize', 'slm', 'speech_synthesis'],
      'en',
    )
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['combo:voice-chat'],
    )
  })

  it('opens shake and combos under the combo folder', () => {
    assert.equal(ideaScopeCapabilityFolderId('voice-chat'), 'combo')
    assert.equal(ideaScopeCapabilityFolderId('shake'), 'combo')
    assert.equal(ideaScopeCapabilityFolderId('camera'), 'camera')
    const chips = ideaScopeCapabilityPicks(['shake'], 'zh-CN')
    assert.deepEqual(
      chips.map((chip) => chip.key),
      ['cap:shake'],
    )
    assert.equal(chips[0]?.jump.capGroupId, 'combo')
  })

  it('names the capability group beside the selected token', () => {
    const motion = ideaScopeCapabilityPicks(['motion'], 'zh-CN')
    assert.equal(motion[0]?.label, '体感')
    assert.equal(motion[0]?.parentLabel, '传感器')
    const combo = ideaScopeCapabilityPicks(
      ['speech_recognize', 'slm', 'speech_synthesis'],
      'zh-CN',
    )
    assert.equal(combo[0]?.parentLabel, '组合')
    const en = ideaScopeCapabilityPicks(['motion'], 'en')
    assert.equal(en[0]?.parentLabel, 'Sensors')
  })

  it('always lists current prefs for the situation, including defaults', () => {
    const utility = ideaScopePrefPicks({
      situation: 'utility',
      form: 'app',
      answers: { form: 'app', surface: 'light' },
      tr,
    })
    const ids = utility.map((chip) => chip.key.split(':')[1])
    assert.deepEqual(ids, ['form', 'surface', 'density'])
    assert.ok(utility.every((chip) => chip.removable === false))
    assert.ok(utility.every((chip) => chip.clear === null))
    assert.equal(utility[0]?.jump.prefDimId, 'form')

    const compact = ideaScopePrefPicks({
      situation: 'utility',
      form: 'game',
      answers: { form: 'game', surface: 'dark' },
      tr,
    })
    assert.ok(!compact.some((chip) => chip.key.startsWith('pref:density:')))
    const surface = compact.find((chip) => chip.key.startsWith('pref:surface:'))
    assert.equal(surface?.removable, true)
    assert.deepEqual(surface?.clear, { type: 'pref', id: 'surface' })
    assert.equal(surface?.label, 'studio.createPrefs.opt.surface.dark')
  })

  it('omits empty purpose and capability groups but keeps the pref recipe', () => {
    const groups = ideaScopePickGroups({
      locale: 'zh-CN',
      categoryIds: [],
      topicIds: [],
      capabilityIds: [],
      answers: { form: 'app', surface: 'light' },
      situation: 'utility',
      form: 'app',
      tr,
    })
    assert.deepEqual(
      groups.map((group) => group.kind),
      ['pref'],
    )
    assert.ok(groups[0]?.chips.length)
    const formDef = CREATE_PREF_DEFS.find((row) => row.id === 'form')
    assert.equal(formDef?.defaultValue, 'app')
  })

  it('puts callable on the connect tab, not the capability tokens', () => {
    const caps = ideaScopeCapabilityPicks(['ocr', 'provide_actions'], 'zh-CN')
    assert.deepEqual(
      caps.map((chip) => chip.key),
      ['cap:ocr'],
    )
    const groups = ideaScopePickGroups({
      locale: 'zh-CN',
      categoryIds: [],
      topicIds: [],
      capabilityIds: ['provide_actions'],
      invokeActionKeys: [],
      answers: { form: 'app', surface: 'light' },
      situation: 'utility',
      form: 'app',
      tr,
    })
    const action = groups.find((group) => group.kind === 'action')
    assert.ok(action)
    assert.deepEqual(
      action.chips.map((chip) => chip.key),
      ['cap:provide_actions'],
    )
    assert.equal(action.chips[0]?.label, '可供调用')
    assert.equal(action.chips[0]?.jump.tab, 'actions')
    assert.equal(
      formatIdeaScopeSteerUserText(groups.filter((group) => group.kind === 'action'), ''),
      '联动：可供调用',
    )
  })

  it('formats iterate steer text from the latest scope picks, not the first send', () => {
    const first = formatIdeaScopeSteerUserText(
      [
        {
          kind: 'capability',
          chips: [
            {
              kind: 'capability',
              key: 'cap:ocr',
              label: '识别文字',
              removable: true,
              jump: { tab: 'capability' },
              clear: { type: 'capability', id: 'ocr' },
            },
          ],
        },
      ],
      '改这一条',
    )
    const second = formatIdeaScopeSteerUserText(
      [
        {
          kind: 'purpose',
          chips: [
            {
              kind: 'purpose',
              key: 'topic:ledger',
              label: '收支',
              parentLabel: '财经',
              removable: true,
              jump: { tab: 'theme' },
              clear: { type: 'purpose-topic', id: 'ledger' },
            },
          ],
        },
        {
          kind: 'capability',
          chips: [
            {
              kind: 'capability',
              key: 'cap:speech_recognize',
              label: '听写',
              removable: true,
              jump: { tab: 'capability' },
              clear: { type: 'capability', id: 'speech_recognize' },
            },
          ],
        },
      ],
      '改成听写',
    )
    assert.match(first, /能力：识别文字/)
    assert.match(first, /改这一条/)
    assert.match(second, /用途：财经 · 收支/)
    assert.match(second, /能力：听写/)
    assert.match(second, /改成听写/)
    assert.doesNotMatch(second, /识别文字/)
    assert.notEqual(first, second)
    assert.equal(formatIdeaScopeSteerUserText([], '只改文案'), '只改文案')
    assert.equal(iterateScopeConfirmBody('  只要提醒  ', ''), '只要提醒')
    assert.equal(iterateScopeConfirmBody('', '  改文案  '), '改文案')
    assert.equal(
      iterateScopeConfirmBody('只要提醒', '改文案'),
      '只要提醒\n改文案',
    )
    assert.equal(iterateScopeConfirmBody('  ', ' '), '')
    assert.equal(
      formatIdeaScopeSteerUserText(
        [
          {
            kind: 'capability',
            chips: [
              {
                kind: 'capability',
                key: 'cap:ocr',
                label: '识别文字',
                removable: true,
                jump: { tab: 'capability' },
                clear: { type: 'capability', id: 'ocr' },
              },
            ],
          },
        ],
        iterateScopeConfirmBody('只要提醒', ''),
      ),
      '能力：识别文字\n只要提醒',
    )
    assert.equal(
      formatIdeaScopeSteerUserText([], iterateScopeConfirmBody('', '')),
      '',
    )
    const english = formatIdeaScopeSteerUserText(
      [
        {
          kind: 'capability',
          chips: [
            {
              kind: 'capability',
              key: 'cap:ocr',
              label: 'OCR',
              removable: true,
              jump: { tab: 'capability' },
              clear: { type: 'capability', id: 'ocr' },
            },
          ],
        },
      ],
      'steer this',
      'en',
    )
    assert.match(english, /Capabilities: OCR/)
    assert.match(english, /steer this/)
    assert.doesNotMatch(english, /Do not call suggest_idea/)
    assert.doesNotMatch(first, /不要另出一条点子/)
  })
})
