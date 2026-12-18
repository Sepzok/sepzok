import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { registerHostPlugin, unregisterHostPlugin } from '../capability/context.ts'
import { resolveActive } from '../capability/hostPluginState.ts'
import { installChannelSlot } from '../capability/query.ts'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CREATE_IDEA_SYSTEM,
  CREATE_IDEA_SYSTEM_EN,
  MINICPM_CREATE_IDEA_SYSTEM,
  MINICPM_CREATE_IDEA_SYSTEM_EN,
  IDEA_ANY_TOPIC,
  IDEA_PARSE_RETRY_TEMPERATURE,
  buildIdeaUserMessage,
  createIdeaSystemForModel,
  createIdeaSystemForPack,
  generateCreateIdea,
  ideaFreshnessLevel,
  ideaGoalStem,
  ideaPriorCount,
  ideaFreshnessPriorCount,
  ideaTemperature,
  luckyAgainI18nKey,
  luckyCustomTopic,
  parseIdeaJson,
  parseSuggestIdeaCard,
  settingsForCreateIdeaOneshot,
  IdeaParseError,
} from './generateIdea.ts'
import {
  createByokProvider,
  createOfficialProvider,
  createOnDeviceProvider,
  ONDEVICE_PROVIDER_ID,
  projectLegacyFields,
} from '../llm/aiProviders.ts'
import { applyLocalSlotBinding } from '../llm/slotPrefs.ts'
import { configSetsFromEffortBindings } from '../llm/configSets.ts'
import { ONDEVICE_MODEL_MINICPM5_2B_ID } from '../llm/ondevice/ids.ts'
import { flattenToText, type MessageContent } from '../llm/messageContent.ts'
import type { ApiSettings } from '../../types.ts'
import { IDEA_CAPABILITIES, IDEA_CAPABILITY_COMBOS } from './ideaCapabilities.ts'
import { getTopicById } from './topics.ts'
import { topicsForCategories, topicsForCategory } from './taxonomy.ts'

const here = dirname(fileURLToPath(import.meta.url))

function registerSpeechSynthesisListing(): void {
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
}

function clearSpeechSynthesisListing(): void {
  unregisterHostPlugin('speech-synthesis')
  installChannelSlot(null)
}

const SCENE_STEER =
  /随手用|家里人|通勤|十分钟|谁来用|Angle:|角度：|for one person|family can glance|ten minutes|commute/i

function ideaMessageText(content: MessageContent | undefined): string {
  return flattenToText(content ?? null)
}

describe('generateCreateIdea', { concurrency: false }, () => {
  it('omits speech playback when the speech synthesis plugin is not registered', () => {
    clearSpeechSynthesisListing()
    const focus = getTopicById('focus')!
    const hidden = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['speech_recognize', 'slm', 'speech_synthesis'],
    })
    assert.doesNotMatch(hidden, /语音播放/)
  })

  it('keeps the system prefix fixed and puts the topic on the user turn', () => {
    const xiangqi = getTopicById('board-games')!
    const user = buildIdeaUserMessage({
      topic: xiangqi,
      locale: 'zh-CN',
      excludeTitles: ['残局速练'],
    })
    assert.match(CREATE_IDEA_SYSTEM, /只输出一个 JSON/)
    assert.match(CREATE_IDEA_SYSTEM, /不要默认做成限时/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /不要限定使用场合/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /xiangqi|象棋/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /谁来用/)
    assert.match(user, /game:棋牌/)
    assert.match(user, /棋牌/)
    assert.match(user, /残局速练/)
    assert.match(user, /第 2 次/)
    assert.match(user, /不要再用这些标题：残局速练/)
    assert.doesNotMatch(user, SCENE_STEER)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /第 2 次|不要再用|做法|Retry/)

    const focus = getTopicById('focus')!
    const en = buildIdeaUserMessage({
      topic: focus,
      locale: 'en',
    })
    assert.match(en, /app:工具/)
    assert.match(en, /计时/)
    assert.match(en, /Language: en/)
    assert.match(en, /Give one concrete hook/)
    assert.doesNotMatch(en, /Retry 2/)
    assert.doesNotMatch(en, /大类：/)
    assert.doesNotMatch(en, SCENE_STEER)
    assert.doesNotMatch(en, /Making preferences/)

    const voxel = getTopicById('voxel-world', { allowVoxel: true })!
    const voxelUser = buildIdeaUserMessage({
      topic: voxel,
      locale: 'zh-CN',
    })
    assert.match(voxelUser, /voxel-world/)
    assert.match(voxelUser, /做成方块世界/)
    assert.match(voxelUser, /打开即走进这个世界/)
    assert.doesNotMatch(voxelUser, /打开即站在岛上/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /方块世界|voxel world|打开即站在岛上/)
    const voxelEn = buildIdeaUserMessage({
      topic: voxel,
      locale: 'en',
    })
    assert.match(voxelEn, /voxel world/)
    assert.match(voxelEn, /opening walks into this world/)
    assert.doesNotMatch(voxelEn, /opening stands on the island/)

    const withPrefs = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      prefHints: '轻应用 · 简洁 · 浅色',
    })
    assert.match(withPrefs, /制作偏好：轻应用 · 简洁 · 浅色/)
    assert.doesNotMatch(withPrefs, SCENE_STEER)

    const withOpinion = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      opinion: '只要提醒',
    })
    assert.match(withOpinion, /用户意见：只要提醒/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /只要提醒|用户意见/)
    assert.doesNotMatch(withOpinion, SCENE_STEER)

    const withHistory = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      historyNotes: ['只要提醒', '财经 · 收支'],
      opinion: '给家里人',
    })
    assert.match(withHistory, /用户已说：只要提醒 · 财经 · 收支/)
    assert.match(withHistory, /用户意见：给家里人/)
    const enHistory = buildIdeaUserMessage({
      topic: focus,
      locale: 'en',
      historyNotes: ['reminders only'],
    })
    assert.match(enHistory, /Already said: reminders only/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /用户已说|Already said/)

    registerSpeechSynthesisListing()
    let withCaps = ''
    try {
      withCaps = buildIdeaUserMessage({
        topic: focus,
        locale: 'zh-CN',
        capabilityIds: ['speech_recognize', 'slm', 'speech_synthesis'],
      })
    } finally {
      clearSpeechSynthesisListing()
    }
    assert.match(withCaps, /能力：语音识别、本地 AI、语音播放/)
    assert.match(withCaps, /配套：语音对话/)
    assert.match(withCaps, /想法必须把选中的能力当成关键操作，不要只当摆设。/)
    assert.match(withCaps, /大类：/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /语音识别|配套：|不要只当摆设/)
    const enCaps = buildIdeaUserMessage({
      topic: focus,
      locale: 'en',
      capabilityIds: ['ocr'],
    })
    assert.match(enCaps, /Capabilities: Text recognition/)
    assert.match(enCaps, /Make the selected capabilities the key interaction/)
    assert.doesNotMatch(enCaps, /Together:/)
    assert.doesNotMatch(enCaps, /Bundle/)
    const shakeCaps = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['shake'],
    })
    assert.match(shakeCaps, /能力：摇动/)
    assert.match(shakeCaps, /摇动：用宿主摇动事件（sepzok\.shake），不要自己用加速度计算。/)
    const enShake = buildIdeaUserMessage({
      topic: focus,
      locale: 'en',
      capabilityIds: ['shake'],
    })
    assert.match(enShake, /Capabilities: Shake/)
    assert.match(
      enShake,
      /Shake: use the host shake event \(sepzok\.shake\)\. Do not compute shake from accelerometer readings\./,
    )
    const cameraCaps = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['camera'],
    })
    assert.match(cameraCaps, /sepzok\.camera/)
    assert.match(cameraCaps, /不要在 iframe 里 getUserMedia/)
    const detectCaps = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['detect'],
    })
    assert.match(detectCaps, /sepzok\.detect/)
    assert.doesNotMatch(detectCaps, /人脸识别/)
    const micCaps = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['mic_record'],
    })
    assert.match(micCaps, /sepzok\.speech\.record/)
    const onlineSpeech = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['speech_recognize_online'],
    })
    assert.match(onlineSpeech, /能力：在线听写/)
    assert.match(onlineSpeech, /仍用 sepzok\.speech/)
    const onlineTranslate = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['translate_online'],
    })
    assert.match(onlineTranslate, /能力：在线翻译/)
    assert.match(onlineTranslate, /仍用 sepzok\.translate/)
    const provideOnly = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['provide_actions'],
    })
    assert.match(provideOnly, /联动：可供调用/)
    assert.doesNotMatch(provideOnly, /能力：可供调用/)
    const provideWithOcr = buildIdeaUserMessage({
      topic: focus,
      locale: 'zh-CN',
      capabilityIds: ['ocr', 'provide_actions'],
    })
    assert.match(provideWithOcr, /能力：文字识别/)
    assert.match(provideWithOcr, /联动：可供调用/)
    assert.doesNotMatch(provideWithOcr, /能力：.*可供调用/)
    const anyCaps = buildIdeaUserMessage({
      topic: IDEA_ANY_TOPIC,
      locale: 'zh-CN',
      capabilityIds: ['ocr'],
    })
    assert.match(anyCaps, /不限大类/)
    assert.doesNotMatch(anyCaps, /大类：/)
    assert.doesNotMatch(anyCaps, /小类：/)
  })

  it('does not inject a usage-scene or time-boxed angle', () => {
    assert.match(CREATE_IDEA_SYSTEM, /倒计时/)
    assert.match(CREATE_IDEA_SYSTEM, /做完一轮/)
    assert.match(CREATE_IDEA_SYSTEM, /未成年人交友/)
    assert.match(CREATE_IDEA_SYSTEM, /不要自建后端/)
    assert.match(CREATE_IDEA_SYSTEM, /不要默认做成必须会说话/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /能离线玩或用/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /通勤|十分钟|随手用|家里人|谁来用|不要限定使用场合/)
  })

  it('parses title and goal from JSON or a fenced object', () => {
    assert.deepEqual(
      parseIdeaJson('{"title":"残局速练","goal":"本地象棋残局，点选走子，可悔棋。"}'),
      { title: '残局速练', goal: '本地象棋残局，点选走子，可悔棋。' },
    )
    assert.deepEqual(
      parseIdeaJson('```json\n{"title":"Focus slice","goal":"A local 25-minute timer with one note."}\n```'),
      { title: 'Focus slice', goal: 'A local 25-minute timer with one note.' },
    )
    assert.throws(() => parseIdeaJson('not json'), /idea_parse/)
    assert.throws(() => parseIdeaJson('{"title":"x"}'), /idea_parse/)
    assert.throws(
      () => parseIdeaJson('{"title":"儿童社区","goal":"未成年人交友广场"}'),
      /idea_forbidden/,
    )
    try {
      parseIdeaJson('')
      assert.fail('expected idea_parse')
    } catch (err) {
      assert.ok(err instanceof IdeaParseError)
      assert.equal(err.detail, 'chars=0')
    }
    try {
      parseIdeaJson('not json')
      assert.fail('expected idea_parse')
    } catch (err) {
      assert.ok(err instanceof IdeaParseError)
      assert.equal(err.detail, 'not json')
    }
  })

  it('does not accept empty completions as an idea', async () => {
    await assert.rejects(
      () =>
        generateCreateIdea({
          locale: 'zh-CN',
          topicId: 'focus',
          complete: async () => '',
        }),
      (err: unknown) => {
        assert.ok(err instanceof IdeaParseError)
        assert.equal(err.detail, 'chars=0')
        return true
      },
    )
  })

  it('calls complete with system then user and returns the parsed idea', async () => {
    const seen: { role: string; content: MessageContent; temperature?: number }[] = []
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'board-games',
      excludeTitles: ['旧标题'],
      excludeGoals: ['本地象棋残局，点选走子并提示合法走法。'],
      historyNotes: ['只要提醒'],
      prefHints: '简洁 · 浅色',
      complete: async ({ messages, temperature }) => {
        seen.push({ ...messages[0]!, temperature })
        seen.push({ ...messages[1]!, temperature })
        return '{"title":"残局速练","goal":"本地象棋残局，点选走子并提示合法走法。"}'
      },
    })
    assert.equal(seen[0]?.role, 'system')
    assert.equal(ideaMessageText(seen[0]?.content), CREATE_IDEA_SYSTEM)
    assert.equal(seen[1]?.role, 'user')
    assert.match(ideaMessageText(seen[1]?.content), /game:棋牌/)
    assert.match(ideaMessageText(seen[1]?.content), /旧标题/)
    assert.match(ideaMessageText(seen[1]?.content), /不要再用这些做法：本地象棋残局/)
    assert.match(ideaMessageText(seen[1]?.content), /用户已说：只要提醒/)
    assert.match(ideaMessageText(seen[1]?.content), /制作偏好：简洁 · 浅色/)
    assert.doesNotMatch(ideaMessageText(seen[0]?.content), /只要提醒|用户已说/)
    assert.doesNotMatch(ideaMessageText(seen[1]?.content), SCENE_STEER)
    assert.equal(seen[1]?.temperature, ideaTemperature(1))
    assert.equal(idea.title, '残局速练')
    assert.match(idea.goal, /象棋/)
    assert.equal(idea.topic.id, 'game:棋牌')
  })

  it('ramps temperature and freshness from zero to the fourth idea', async () => {
    assert.equal(ideaPriorCount(['旧标题'], ['本地象棋残局，点选走子。']), 1)
    assert.equal(ideaPriorCount(['A', 'B', 'C'], ['x', 'y', 'z']), 3)
    assert.equal(ideaPriorCount(['  ', 'A'], ['']), 1)
    assert.equal(luckyAgainI18nKey(0), 'studio.createIm.luckyAgain')
    assert.equal(luckyAgainI18nKey(1), 'studio.createIm.luckyAgain')
    assert.equal(luckyAgainI18nKey(2), 'studio.createIm.luckyAgain.angle')
    assert.equal(luckyAgainI18nKey(3), 'studio.createIm.luckyAgain.bold')
    assert.equal(luckyAgainI18nKey(9), 'studio.createIm.luckyAgain.bold')
    assert.equal(ideaFreshnessPriorCount(['A', 'B', 'C'], ['x', 'y', 'z']), 3)
    assert.equal(ideaFreshnessPriorCount(['A', 'B', 'C'], ['x', 'y', 'z'], 0), 0)
    assert.equal(ideaFreshnessPriorCount(['A'], undefined, 2), 2)
    const reset = buildIdeaUserMessage({
      topic: getTopicById('focus')!,
      locale: 'zh-CN',
      excludeTitles: ['A', 'B', 'C'],
      freshnessPriorCount: 0,
    })
    assert.match(reset, /给一个具体切入点/)
    assert.doesNotMatch(reset, /第 4 次起/)
    assert.match(reset, /不要再用这些标题：A \/ B \/ C/)
    const resetTemps: number[] = []
    await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'focus',
      excludeTitles: ['A', 'B', 'C'],
      freshnessPriorCount: 0,
      complete: async ({ temperature }) => {
        resetTemps.push(temperature ?? -1)
        return '{"title":"专注切片","goal":"本地记一条拉伸标记。"}'
      },
    })
    assert.deepEqual(resetTemps, [ideaTemperature(0)])
    assert.equal(ideaFreshnessLevel(0), 0)
    assert.equal(ideaTemperature(0), 0.85)
    assert.equal(ideaGoalStem('本地象棋残局，点选走子并提示合法走法。'), '本地象棋残局')
    const first = buildIdeaUserMessage({
      topic: getTopicById('focus')!,
      locale: 'zh-CN',
    })
    assert.match(first, /给一个具体切入点/)
    assert.doesNotMatch(first, /不要再用这些做法/)
    const later = buildIdeaUserMessage({
      topic: getTopicById('focus')!,
      locale: 'en',
      excludeTitles: ['A', 'B', 'C'],
      excludeGoals: [
        'A local checklist for the morning bag.',
        'Quiz three words then score.',
        'A twenty five minute timer with one note.',
      ],
    })
    assert.match(later, /Retry 4\+/)
    assert.match(later, /Do not reuse these hooks: A local checklist for th/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM, /Retry 4|不要再用这些做法|第 4 次/)
    const temps: number[] = []
    await generateCreateIdea({
      locale: 'en',
      topicId: 'focus',
      excludeTitles: ['A', 'B', 'C'],
      complete: async ({ temperature }) => {
        temps.push(temperature ?? -1)
        return '{"title":"Focus slice","goal":"A local note beside one stretch mark."}'
      },
    })
    assert.deepEqual(temps, [ideaTemperature(3)])
    assert.equal(ideaTemperature(3), 1.25)
    const nineTitles = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', '最新标题']
    const nine = buildIdeaUserMessage({
      topic: getTopicById('focus')!,
      locale: 'zh-CN',
      excludeTitles: nineTitles,
    })
    assert.match(nine, /最新标题/)
    assert.doesNotMatch(nine, /T1\b/)
  })

  it('retries once at 0.7 when the first completion is not JSON', async () => {
    const temps: number[] = []
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'focus',
      complete: async ({ temperature }) => {
        temps.push(temperature ?? -1)
        if (temps.length === 1) return 'not json'
        return '{"title":"伸展条","goal":"记下今天要做的一组伸展，勾掉做过的。"}'
      },
    })
    assert.equal(idea.title, '伸展条')
    assert.deepEqual(temps, [ideaTemperature(0), IDEA_PARSE_RETRY_TEMPERATURE])
  })

  it('uses turbo settings and does not keep a canned idea path', () => {
    const src = readFileSync(join(here, 'generateIdea.ts'), 'utf8')
    assert.match(src, /settingsForCreateIdeaOneshot/)
    assert.match(src, /settingsForLocalAppCreate/)
    assert.match(src, /effortTier:\s*'turbo'/)
    assert.match(src, /temperature:\s*IDEA_PARSE_RETRY_TEMPERATURE/)
    assert.match(src, /const priorCount = ideaFreshnessPriorCount\(/)
    assert.doesNotMatch(src, /buildLocalCreateIdea|cannedIdea|FALLBACK_IDEA/)
  })

  function officialWithMinicpmWrite(): ApiSettings {
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const effortBindings = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const base: ApiSettings = {
      providers: [official, ondevice],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers: [official, ondevice], effortBindings }),
    }
    return applyLocalSlotBinding(base, 'text', 'standard', {
      providerId: ONDEVICE_PROVIDER_ID,
      modelId: ONDEVICE_MODEL_MINICPM5_2B_ID,
    })
  }

  it('keeps official idea oneshots on turbo and MiniCPM write on the selected model', () => {
    const official = createOfficialProvider(['fixture-official'])
    const effortBindings = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const officialSettings: ApiSettings = {
      providers: [official],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({ providers: [official], effortBindings }),
    }
    const officialOneshot = settingsForCreateIdeaOneshot({
      settings: officialSettings,
      writeTier: 'standard',
      online: true,
    })
    assert.equal(officialOneshot.effortTier, 'turbo')
    assert.notEqual(officialOneshot.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    const officialOnlineWithLocal = settingsForCreateIdeaOneshot({
      settings: officialSettings,
      writeTier: 'standard',
      online: true,
      canUseOnDevice: true,
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
    })
    assert.equal(officialOnlineWithLocal.effortTier, 'turbo')

    const minicpm = officialWithMinicpmWrite()
    const oneshot = settingsForCreateIdeaOneshot({
      settings: minicpm,
      writeTier: 'standard',
    })
    assert.equal(oneshot.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    assert.equal(oneshot.aiTransport, 'ondevice')
    assert.notEqual(oneshot.effortTier, 'turbo')

    installChannelSlot({ capabilities: { 'ai.byok': 'on' } })
    const byok = createByokProvider({ apiKey: 'sk-test' })
    const byokBindings = {
      turbo: { providerId: byok.id, modelId: byok.models[0]!.id },
      standard: { providerId: byok.id, modelId: byok.models[0]!.id },
      siege: { providerId: byok.id, modelId: byok.models[0]!.id },
      uncapped: { providerId: byok.id, modelId: byok.models[0]!.id },
    }
    const byokSettings: ApiSettings = {
      providers: [byok, createOnDeviceProvider()],
      effortBindings: byokBindings,
      configSets: configSetsFromEffortBindings(byokBindings),
      ...projectLegacyFields({
        providers: [byok, createOnDeviceProvider()],
        effortBindings: byokBindings,
      }),
    }
    const byokOneshot = settingsForCreateIdeaOneshot({
      settings: byokSettings,
      writeTier: 'standard',
      online: false,
      canUseOnDevice: true,
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
    })
    assert.equal(byokOneshot.aiTransport, 'byok')
    assert.notEqual(byokOneshot.model, ONDEVICE_MODEL_MINICPM5_2B_ID)
    installChannelSlot(null)
  })

  it('uses the MiniCPM idea system only for MiniCPM write / pack', () => {
    assert.equal(
      createIdeaSystemForModel(ONDEVICE_MODEL_MINICPM5_2B_ID),
      MINICPM_CREATE_IDEA_SYSTEM,
    )
    assert.equal(createIdeaSystemForModel('qwen35-4b'), CREATE_IDEA_SYSTEM)
    assert.equal(createIdeaSystemForPack('official.standalone'), MINICPM_CREATE_IDEA_SYSTEM)
    assert.equal(createIdeaSystemForPack('official.suite'), MINICPM_CREATE_IDEA_SYSTEM)
    assert.equal(createIdeaSystemForPack('official.minicpm'), MINICPM_CREATE_IDEA_SYSTEM)
    assert.equal(createIdeaSystemForPack('official.minicpm2b'), MINICPM_CREATE_IDEA_SYSTEM)
    assert.equal(createIdeaSystemForPack('official.app'), CREATE_IDEA_SYSTEM)
    assert.equal(
      createIdeaSystemForModel(ONDEVICE_MODEL_MINICPM5_2B_ID, 'en'),
      MINICPM_CREATE_IDEA_SYSTEM_EN,
    )
    assert.equal(createIdeaSystemForModel('qwen35-4b', 'en'), CREATE_IDEA_SYSTEM_EN)
    assert.equal(createIdeaSystemForPack('official.app', 'en'), CREATE_IDEA_SYSTEM_EN)
    assert.equal(
      createIdeaSystemForPack('official.minicpm', 'en'),
      MINICPM_CREATE_IDEA_SYSTEM_EN,
    )
    assert.match(CREATE_IDEA_SYSTEM_EN, /Write title and goal in English/)
    assert.doesNotMatch(CREATE_IDEA_SYSTEM_EN, /你为随造/)
    assert.match(MINICPM_CREATE_IDEA_SYSTEM, /独立网页|完整 HTML/)
    assert.match(MINICPM_CREATE_IDEA_SYSTEM, /不要登录/)
    assert.doesNotMatch(MINICPM_CREATE_IDEA_SYSTEM, /完整游戏引擎/)
  })

  it('generateCreateIdea keeps the official idea system when offline and MiniCPM is installed', async () => {
    const official = createOfficialProvider(['fixture-official'])
    const ondevice = createOnDeviceProvider()
    const effortBindings = {
      turbo: { providerId: official.id, modelId: official.models[0]!.id },
      standard: { providerId: official.id, modelId: official.models[0]!.id },
      siege: { providerId: official.id, modelId: official.models[0]!.id },
      uncapped: { providerId: official.id, modelId: official.models[0]!.id },
    }
    const officialSettings: ApiSettings = {
      providers: [official, ondevice],
      effortBindings,
      configSets: configSetsFromEffortBindings(effortBindings),
      ...projectLegacyFields({
        providers: [official, ondevice],
        effortBindings,
      }),
    }
    const systems: string[] = []
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'focus',
      settings: officialSettings,
      writeTier: 'standard',
      online: false,
      canUseOnDevice: true,
      installedModelIds: [ONDEVICE_MODEL_MINICPM5_2B_ID],
      complete: async ({ messages }) => {
        systems.push(String(messages[0]?.content || ''))
        return '{"title":"活动页","goal":"一页写出今日安排，点一项看细节。"}'
      },
    })
    assert.equal(idea.title, '活动页')
    assert.deepEqual(systems, [CREATE_IDEA_SYSTEM])
  })

  it('uses the English idea system when locale is en', async () => {
    const enSystems: string[] = []
    const enIdea = await generateCreateIdea({
      locale: 'en',
      topicId: 'focus',
      complete: async ({ messages }) => {
        enSystems.push(String(messages[0]?.content || ''))
        assert.match(String(messages[1]?.content || ''), /Language: en/)
        return '{"title":"Water cue","goal":"Tap when you drank; data stays on this phone."}'
      },
    })
    assert.equal(enIdea.title, 'Water cue')
    assert.deepEqual(enSystems, [CREATE_IDEA_SYSTEM_EN])
  })

  it('generateCreateIdea sends the MiniCPM system when the write model is MiniCPM', async () => {
    const systems: string[] = []
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'focus',
      settings: officialWithMinicpmWrite(),
      writeTier: 'standard',
      complete: async ({ messages }) => {
        systems.push(String(messages[0]?.content || ''))
        return '{"title":"菜单页","goal":"一页列出今日套餐，点一项看做法。"}'
      },
    })
    assert.equal(idea.title, '菜单页')
    assert.deepEqual(systems, [MINICPM_CREATE_IDEA_SYSTEM])
  })

  it('does not treat empty other as a filled custom topic', () => {
    assert.equal(
      luckyCustomTopic({
        categoryId: 'custom',
        topicId: 'custom',
        categoryCustom: '',
        topicCustom: '  ',
      }),
      null,
    )
    assert.equal(
      luckyCustomTopic({
        categoryId: 'tools',
        topicId: 'focus',
        categoryCustom: '',
        topicCustom: '',
      }),
      null,
    )
    assert.deepEqual(
      luckyCustomTopic({
        categoryId: 'finance',
        topicId: 'custom',
        categoryCustom: '',
        topicCustom: '出差报销',
      }),
      {
        categoryTitle: '出差报销',
        topicTitle: '出差报销',
        categoryId: 'finance',
      },
    )
  })

  it('uses a custom topic without picking from the static table', async () => {
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      customTopic: {
        categoryTitle: '露营装备',
        topicTitle: '物资清单',
      },
      complete: async ({ messages }) => {
        const user = ideaMessageText(messages[1]?.content)
        assert.match(user, /露营装备/)
        assert.match(user, /物资清单/)
        assert.doesNotMatch(user, /board-games/)
        return '{"title":"行囊单","goal":"列出露营要带的东西，能勾掉已装好的。"}'
      },
    })
    assert.equal(idea.topic.id, 'custom')
    assert.equal(idea.title, '行囊单')
  })

  it('parses a suggest_idea tool card and rejects junk', () => {
    assert.deepEqual(parseSuggestIdeaCard('{"title":"记花销","goal":"记下每一笔"}'), {
      title: '记花销',
      goal: '记下每一笔',
    })
    assert.equal(parseSuggestIdeaCard('not-json'), null)
    assert.equal(parseSuggestIdeaCard('{"title":"","goal":"x"}'), null)
  })

  it('does not retry a forbidden idea as a parse failure', async () => {
    let calls = 0
    await assert.rejects(
      () =>
        generateCreateIdea({
          locale: 'zh-CN',
          topicId: 'focus',
          complete: async () => {
            calls += 1
            return '{"title":"儿童社区","goal":"未成年人交友广场"}'
          },
        }),
      /idea_forbidden/,
    )
    assert.equal(calls, 1)
  })

  it('draws from selected categories and keeps extra notes out of custom titles', async () => {
    const union = topicsForCategories(['finance', 'life'])
    const last = union[union.length - 1]
    assert.ok(last)
    assert.notEqual(last.id, 'ledger')
    const healthIds = new Set(topicsForCategory('health').map((row) => row.id))
    const unionIds = new Set(union.map((row) => row.id))
    const seen = new Set<string>()
    for (let i = 0; i < 8; i += 1) {
      const idea = await generateCreateIdea({
        locale: 'zh-CN',
        categoryIds: ['finance', 'life'],
        opinion: '只要提醒',
        random: () => (i + 0.5) / 8,
        complete: async ({ messages }) => {
          const user = ideaMessageText(messages[1]?.content)
          assert.match(user, /用户意见：只要提醒/)
          assert.doesNotMatch(user, /露营装备|物资清单/)
          assert.doesNotMatch(user, /Topic: custom/)
          return '{"title":"提醒条","goal":"本地记下一条提醒。"}'
        },
      })
      seen.add(idea.topic.id)
      assert.equal(idea.topic.id === 'custom', false)
      assert.ok(unionIds.has(idea.topic.id), idea.topic.id)
      assert.equal(healthIds.has(idea.topic.id), false)
    }
    assert.ok(seen.size >= 2)

    const locked = await generateCreateIdea({
      locale: 'zh-CN',
      categoryIds: ['finance', 'life'],
      topicIds: ['ledger'],
      random: () => 0.999,
      complete: async ({ messages }) => {
        const user = ideaMessageText(messages[1]?.content)
          assert.match(user, /收支/)
        assert.doesNotMatch(user, /自定义|custom/)
        return '{"title":"记花销","goal":"记下每一笔。"}'
      },
    })
    const ledger = getTopicById('ledger', { allowHeavy: true, allowVoxel: true })
    assert.ok(ledger)
    assert.equal(locked.topic.id, ledger.id)

    const notLockedToWriteback = await generateCreateIdea({
      locale: 'zh-CN',
      categoryIds: ['finance', 'life'],
      topicId: 'ledger',
      random: () => 0.999,
      complete: async () => '{"title":"并集末项","goal":"本地记下一条。"}',
    })
    assert.equal(notLockedToWriteback.topic.id, last.id)

    const legacy = await generateCreateIdea({
      locale: 'zh-CN',
      topicId: 'ledger',
      random: () => 0.999,
      complete: async () => '{"title":"旧草稿","goal":"记下每一笔。"}',
    })
    assert.equal(legacy.topic.id, ledger.id)
  })

  it('generates from capabilities alone without writing a random category', async () => {
    const idea = await generateCreateIdea({
      locale: 'zh-CN',
      capabilityIds: ['ocr'],
      complete: async ({ messages }) => {
        assert.match(ideaMessageText(messages[1]?.content), /不限大类/)
        assert.doesNotMatch(ideaMessageText(messages[1]?.content), /大类：/)
        assert.match(ideaMessageText(messages[1]?.content), /能力：文字识别/)
        return '{"title":"拍字记下","goal":"对着纸拍一张，认出字后记在本机。"}'
      },
    })
    assert.equal(idea.topic.id, 'any')
    const sparked = await generateCreateIdea({
      locale: 'zh-CN',
      sparkKeywords: ['夜跑', '发票'],
      complete: async ({ messages }) => {
        assert.match(ideaMessageText(messages[1]?.content), /不限大类/)
        assert.match(ideaMessageText(messages[1]?.content), /关键词：夜跑、发票/)
        assert.match(ideaMessageText(messages[1]?.content), /想法必须落在这些词上/)
        return '{"title":"夜跑记账","goal":"跑完把这一趟的花费记在本机。"}'
      },
    })
    assert.equal(sparked.topic.id, 'any')
    const fromOpinion = await generateCreateIdea({
      locale: 'zh-CN',
      opinion: '记每天花销并按周汇总',
      complete: async ({ messages }) => {
        assert.match(ideaMessageText(messages[1]?.content), /不限大类/)
        assert.match(ideaMessageText(messages[1]?.content), /用户意见：记每天花销并按周汇总/)
        return '{"title":"周花销","goal":"记下每天花销，按周汇总。"}'
      },
    })
    assert.equal(fromOpinion.topic.id, 'any')
    await assert.rejects(
      () =>
        generateCreateIdea({
          locale: 'zh-CN',
          complete: async () => '{"title":"x","goal":"y"}',
        }),
      /idea_no_topic/,
    )
  })

  it('keeps native suggest_idea in sync with the web topic table', () => {
    const kotlinDir = join(here, '../../../apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio')
    const kotlin = [
      readFileSync(join(kotlinDir, 'StudioSuggestIdea.kt'), 'utf8'),
      readFileSync(join(kotlinDir, 'StudioSuggestIdeaGen.kt'), 'utf8'),
    ].join('\n')
    const extra = [
      readFileSync(join(kotlinDir, 'StudioExtraTools.kt'), 'utf8'),
      readFileSync(join(kotlinDir, 'StudioExtraPlanTools.kt'), 'utf8'),
    ].join('\n')
    assert.match(kotlin, /CREATE_IDEA_SYSTEM/)
    assert.match(kotlin, /CREATE_IDEA_SYSTEM_EN/)
    assert.match(kotlin, /CREATE_IDEA_SYSTEM_MINICPM/)
    assert.match(kotlin, /CREATE_IDEA_SYSTEM_MINICPM_EN/)
    assert.match(kotlin, /createIdeaSystem\(/)
    assert.match(kotlin, /createIdeaSystem\(packId, /)
    assert.match(kotlin, /只输出一个 JSON/)
    assert.match(kotlin, /能单独打开的完整 HTML/)
    assert.match(extra, /packId = workspace.packId/)
    assert.match(kotlin, /ideaNotes/)
    assert.match(kotlin, /sparkPicks/)
    assert.match(kotlin, /关键词：/)
    assert.match(kotlin, /The idea must land on these words/)
    assert.match(kotlin, /categoryIds/)
    assert.match(kotlin, /capabilityIds/)
    assert.match(kotlin, /IDEA_ANY_TOPIC_ID/)
    assert.match(kotlin, /opinion\.isNullOrBlank/)
    assert.match(kotlin, /shouldWriteBackIdeaTopic/)
    assert.match(kotlin, /freshnessPriorCount/)
    assert.match(kotlin, /配套：/)
    assert.match(kotlin, /Together:/)
    assert.match(kotlin, /sepzok\.shake/)
    assert.match(kotlin, /Do not compute shake from accelerometer readings/)
    assert.match(kotlin, /StudioIdeaComplete/)
    assert.doesNotMatch(extra, /打开就能用/)
    for (const cap of IDEA_CAPABILITIES) {
      assert.match(kotlin, new RegExp(`Capability\\("${cap.id}"`))
    }
    for (const combo of IDEA_CAPABILITY_COMBOS) {
      assert.match(kotlin, new RegExp(`Combo\\("${combo.id}"`))
    }
    assert.match(kotlin, /speech_recognize_online/)
    assert.match(kotlin, /translate_online/)
    assert.match(kotlin, /Capability\("camera", "实时画面", "Live view"\)/)
    assert.match(kotlin, /仍用 sepzok\.speech/)
    assert.match(kotlin, /still use sepzok\.speech/)
    assert.match(kotlin, /仍用 sepzok\.translate/)
    assert.match(kotlin, /still use sepzok\.translate/)
    assert.match(kotlin, /StudioDirectionTaxonomy/)
    assert.match(kotlin, /Topic\("voxel-world"/)
    assert.match(kotlin, /生存建造/)
    assert.match(kotlin, /allowVoxel = hint.optBoolean\("allowVoxel", false\)/)
    assert.match(kotlin, /做成方块世界：打开即走进这个世界/)
    assert.doesNotMatch(kotlin, /打开即站在岛上/)
    const ideaSystem = kotlin.slice(
      kotlin.indexOf('const val CREATE_IDEA_SYSTEM'),
      kotlin.indexOf('const val CREATE_IDEA_SYSTEM_MINICPM'),
    )
    assert.doesNotMatch(ideaSystem, /方块世界/)
  })

  it('does not fill a template when complete fails', async () => {
    await assert.rejects(
      () =>
        generateCreateIdea({
          locale: 'zh-CN',
          topicId: 'focus',
          complete: async () => {
            throw new Error('offline')
          },
        }),
      /offline/,
    )
  })
})
