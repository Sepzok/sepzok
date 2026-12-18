import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  flattenToText,
  hasImageParts,
  type MessageContent,
} from '../llm/messageContent.ts'
import {
  BRAINSTORM_KEYWORD_SYSTEM,
  BRAINSTORM_KEYWORD_SYSTEM_EN,
  BRAINSTORM_MIX_IDEA_SYSTEM,
  brainstormFormBiasLine,
  BRAINSTORM_IDEA_REWRITE_SYSTEM,
  BRAINSTORM_QUALITY_TARGET,
  BRAINSTORM_REFILL_MAX,
  BRAINSTORM_PART_MIN,
  brainstormIdeaDiversityLine,
  brainstormIdeaStyleLine,
  brainstormImageDataUrls,
  brainstormMedicalAllowLine,
  brainstormMedicalBanLine,
  brainstormMixSkipLine,
  brainstormOccasionNeedLine,
  brainstormFeasibleLightAppLine,
  brainstormIdeaStandLine,
  brainstormScopeCaption,
  buildBrainstormUserMessage,
  buildIdeaRewriteUserMessage,
  buildMixIdeaUserMessage,
  collectBrainstormLabels,
  detectMedicalSceneIntent,
  diversifyBoardIdeaKernels,
  diversifyMixKernels,
  filterMedicalSceneFromBoard,
  findCrowdedIdeaLoops,
  needsIdeaDiversifyRewrite,
  primaryIdeaKernel,
  stripMedicalSceneText,
  fetchBrainstormBoardWithRefill,
  fetchBrainstormKeywords,
  fetchMixIdeas,
  fetchMixIdeasWithRefill,
  keepQualityMixes,
  mixesFromParts,
  mixIdeaCardText,
  mixIdeaCardParts,
  mixLabels,
  remixAnchoredMixes,
  resolveBrainstormFormBias,
  resolveFormLineBias,
  inferFormBiasFromSeedLabels,
  themeStartMixIdeaSeed,
  themeStartSeed,
  weaveMixContext,
  parseBrainstormBoard,
  parseBrainstormIdeaStyle,
  parseBrainstormKeywords,
  parseMixIdeas,
  parseBrainstormMixIdeaResponse,
  generateBrainstormMixIdea,
  generateLlmPickIdea,
  buildLlmPickIdeaUserMessage,
  parseLlmPickIdeaResponse,
  ideaComboKey,
  ideaComboKeyFromMix,
  sampleIdeaLlmMenu,
  sparkDirectionPicks,
  stripSparkMixPicks,
  prependInspireBatchCards,
  prependInspireLuckyCard,
  replaceInspireSpotCard,
  mixIdeaSpotText,
  inspireBoardBatchMixes,
  inspireBoardLuckyTexts,
  toggleSparkPick,
} from './brainstormKeywords.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function messageText(content: MessageContent): string {
  return typeof content === 'string' ? content : flattenToText(content)
}

function ideaJson(goal: string, title = '点子'): string {
  return JSON.stringify({ title, goal })
}

function isPartsSystem(sys: string): boolean {
  return (
    sys.includes('方向词种子改由固定目录抽样') ||
    sys.includes('Direction seeds come from the fixed app|game taxonomy') ||
    sys.includes('选题拆一批可组合的要素') ||
    sys.includes('Break a Sepzok light-app brief into combinable parts')
  )
}

function isCreateIdeaSystem(sys: string): boolean {
  return (
    sys.includes('想一条可立刻动手做的想法') ||
    sys.includes('Invent one Sepzok light-app idea')
  )
}

function isRewriteSystem(sys: string): boolean {
  return (
    sys.includes('改写一批随造轻应用点子') ||
    sys.includes('Rewrite a batch of Sepzok light-app ideas')
  )
}

const PARTS = [
  '夜跑',
  '发票',
  '绿植',
  '通勤',
  '收纳',
  '买菜',
  '天气',
  '清单',
  '闹钟',
  '便签',
  '夜跑',
]

describe('brainstorm keywords', () => {
  it('keeps short unique parts and keeps only mixes that carry an idea', () => {
    const board = parseBrainstormBoard(
      JSON.stringify({
        parts: [...PARTS, '儿童账号', '这是一句完整说明，不要'],
        mixes: [
          { mix: '夜跑+发票', idea: '夜跑回来扫发票入账。' },
          { mix: '夜跑+不存在', idea: '不会留下。' },
          {
            mix: '买菜+天气+清单',
            idea: '出门买菜前对照天气和清单勾掉雨天项。',
          },
          {
            mix: '买菜+天气+清单',
            idea: '重复搭配丢掉。',
          },
          { mix: '通勤+收纳', idea: '通勤包里按收纳格放证件。' },
          { mix: '闹钟+便签', idea: '闹钟响时弹出昨晚写的便签。' },
          { mix: '绿植+天气', idea: '按天气决定绿植要不要浇水。' },
          '绿植+清单',
        ] as unknown[],
      }),
      { exclude: ['发票'] },
    )
    assert.deepEqual(board.parts, [
      '夜跑',
      '绿植',
      '通勤',
      '收纳',
      '买菜',
      '天气',
      '清单',
      '闹钟',
      '便签',
    ])
    assert.deepEqual(mixLabels(board.mixes), [
      '买菜+天气+清单',
      '通勤+收纳',
      '闹钟+便签',
      '绿植+天气',
    ])
    assert.equal(
      board.mixes.some((row) => row.mix.includes('发票') || row.mix.includes('不存在')),
      false,
    )
    assert.ok(board.mixes.every((row) => row.idea.trim().length > 0))
    assert.throws(
      () => parseBrainstormKeywords('["夜跑","发票","绿植","通勤"]'),
      /brainstorm_parse/,
    )
    assert.throws(
      () => parseBrainstormBoard('{"parts":["夜跑"]}'),
      /brainstorm_parse/,
    )
    // String-only mixes have no idea → empty quality set; board still parses.
    assert.deepEqual(
      parseBrainstormBoard(
        JSON.stringify({
          parts: PARTS,
          mixes: ['买菜+天气', '通勤+收纳', '闹钟+便签', '绿植+清单'],
        }),
      ).mixes,
      [],
    )
    const filled = mixesFromParts(['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛'])
    assert.ok(filled.every((row) => row.includes('+')))
    assert.ok(filled.every((row) => row.split('+').length === 2))
    assert.ok(filled.length >= 4)
  })

  it('scopes the prompt to picked labels and stays open when none are picked', () => {
    const open = buildBrainstormUserMessage({ locale: 'zh-CN' })
    assert.match(open, /不定选题/)
    assert.match(open, /应用\|游戏|方向词种子/)
    assert.doesNotMatch(open, /mix 和 idea/)
    assert.doesNotMatch(open, /范围：/)
    const scoped = buildBrainstormUserMessage({
      locale: 'zh-CN',
      categoryLabels: ['生活'],
      topicLabels: ['日常', '出行'],
      exclude: ['买菜'],
      anchors: ['地铁'],
      notes: '只要提醒',
    })
    assert.match(scoped, /范围：生活 \/ 日常 \/ 出行/)
    assert.match(scoped, /不要再用：买菜/)
    assert.match(scoped, /搭配优先用已选词：地铁/)
    assert.match(scoped, /用户要求：只要提醒/)
    assert.doesNotMatch(scoped, /不定选题/)
    assert.doesNotMatch(BRAINSTORM_KEYWORD_SYSTEM, /生活|买菜/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /"parts"/)
    assert.doesNotMatch(BRAINSTORM_KEYWORD_SYSTEM, /"mixes"/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /不要输出 mixes|不要六类|禁止场合/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /方向词|固定目录/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /"ideas"/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /主方向|候选辅|辅是候选|凑不出可弃|skip/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /不必是原种子子集|1～3 个词|第一个是主/)
    assert.doesNotMatch(BRAINSTORM_MIX_IDEA_SYSTEM, /词可丢、可加、可换/)
    assert.match(brainstormMixSkipLine('zh-CN'), /主必须站住|候选|一个都不用/)
    assert.match(brainstormMixSkipLine('zh-CN'), /能实现|有价值|不牵强|不别扭/)
    assert.match(brainstormMixSkipLine('en'), /primary|helpers|skip/)
    assert.match(brainstormIdeaStandLine('zh-CN'), /能实现|有价值|不牵强|不别扭/)
    assert.match(brainstormIdeaStandLine('zh-CN'), /细枝末节|专程掏手机|马上有用处/)
    assert.match(brainstormIdeaStandLine('en'), /doable|worth opening|not forced|natural/)
    assert.match(brainstormIdeaStandLine('en'), /trivia|pull out a phone|immediate payoff/)
    assert.match(brainstormFeasibleLightAppLine('zh-CN'), /持续盯|锁屏/)
    assert.doesNotMatch(brainstormMixSkipLine('zh-CN'), /须为子集/)
    assert.doesNotMatch(brainstormMixSkipLine('en'), /keep a subset/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /实体配件|改造环境|手机已有能力/)
    assert.match(BRAINSTORM_IDEA_REWRITE_SYSTEM, /skip|场合驱动需要/)
    assert.match(BRAINSTORM_IDEA_REWRITE_SYSTEM, /实体配件|改造环境|轻应用/)
    assert.match(brainstormFeasibleLightAppLine('zh-CN'), /实体配件|磁刮/)
    assert.match(brainstormFeasibleLightAppLine('en'), /physical hardware|Skip/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /禁止场合\/动作\/约束\/感觉/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /感觉库存词|怕忘/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /医疗候诊|禁止医疗/)
    assert.match(BRAINSTORM_KEYWORD_SYSTEM, /政治宗教|政治、宗教|政治/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /语音输入隐私|对麦吐槽/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /禁止医疗与候诊/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /忌把「健康」收成看病候诊/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /默认不要主动写/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /医疗场合：用户已二次确认/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /政治、宗教、赌博/)
    assert.doesNotMatch(BRAINSTORM_KEYWORD_SYSTEM, /做一个把/)
    assert.match(brainstormOccasionNeedLine('zh-CN'), /真实需要/)
    assert.match(brainstormOccasionNeedLine('en'), /real needs/)
    assert.match(brainstormMixSkipLine('zh-CN'), /硬凑|skip/)
    assert.match(brainstormMixSkipLine('en'), /skip|awkward|forced/)
    assert.match(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['午休+震动'] }),
      /能实现|有价值|不牵强|不别扭/,
    )
    assert.doesNotMatch(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['午休+震动'] }),
      /必须落在这些词上/,
    )
    assert.match(open, /方向词种子/)
    assert.match(
      buildBrainstormUserMessage({ locale: 'en' }),
      /Direction seeds come from the fixed/,
    )
    assert.match(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['午休+震动'] }),
      /实体配件|改造环境/,
    )
    assert.match(
      buildMixIdeaUserMessage({ locale: 'en', mixes: ['desk+timer'] }),
      /physical hardware|Sepzok light app/,
    )
    assert.equal(BRAINSTORM_QUALITY_TARGET, 8)
    assert.equal(BRAINSTORM_REFILL_MAX, 2)
    assert.equal(detectMedicalSceneIntent('候诊'), true)
    assert.equal(detectMedicalSceneIntent('医院挂号'), true)
    assert.equal(detectMedicalSceneIntent('只要健康打卡'), false)
    assert.equal(detectMedicalSceneIntent('通勤地铁'), false)
    assert.equal(stripMedicalSceneText('候诊提醒一下'), '提醒一下')
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        notes: '候诊提醒',
      }),
      /场合禁写：医院/,
    )
    assert.match(
      buildBrainstormUserMessage({ locale: 'zh-CN' }),
      /不要主动给出这类词/,
    )
    assert.doesNotMatch(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        notes: '候诊提醒',
      }),
      /用户要求：.*候诊/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        notes: '候诊提醒',
        allowMedical: true,
      }),
      /医疗场合：用户已二次确认，可写医院\/候诊类/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        notes: '候诊提醒',
        allowMedical: true,
      }),
      /用户要求：候诊提醒/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'en',
        mixes: ['desk+timer'],
      }),
      /Do not invent hospital/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'en',
        mixes: ['clinic+timer'],
        allowMedical: true,
      }),
      /Medical setting: user re-confirmed/,
    )
    assert.match(brainstormMedicalBanLine('zh-CN'), /不要主动给出这类词/)
    assert.match(brainstormMedicalAllowLine('zh-CN'), /用户已二次确认/)
    assert.deepEqual(
      filterMedicalSceneFromBoard({
        parts: ['候诊', '排队', '震动'],
        mixes: [
          { mix: '候诊+震动', idea: '在医院候诊时震动提醒' },
          { mix: '排队+震动', idea: '排队时手机震一下' },
        ],
      }),
      {
        parts: ['排队', '震动'],
        mixes: [{ mix: '排队+震动', idea: '排队时手机震一下' }],
      },
    )
    assert.match(open, /方向词种子|应用\|游戏/)
    assert.doesNotMatch(open, /覆盖场合、动作、约束/)
    assert.match(open, /偏小工具/)
    assert.doesNotMatch(open, /工具与可玩都要/)
    assert.match(open, /收放：适中/)
    assert.match(
      buildBrainstormUserMessage({ locale: 'en' }),
      /Direction seeds come from the fixed/,
    )
    assert.match(
      buildBrainstormUserMessage({ locale: 'en' }),
      /lean utility tools/,
    )
    assert.doesNotMatch(
      buildBrainstormUserMessage({ locale: 'en' }),
      /mix tools and playable/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'en',
        formBias: 'either',
        ideaStyle: 'open',
      }),
      /mix tools and playable/,
    )
    assert.match(
      buildBrainstormUserMessage({ locale: 'zh-CN', formBias: 'utility' }),
      /偏小工具/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'contained',
      }),
      /收放：收敛/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'contained',
      }),
      /按偏工具收/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'contained',
      }),
      /偏小工具/,
    )
    assert.doesNotMatch(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'contained',
      }),
      /工具与可玩都要/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'open',
      }),
      /收放：发散/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        ideaStyle: 'open',
      }),
      /工具与可玩都要/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'either',
        categoryIds: ['games'],
      }),
      /偏单机轻游戏/,
    )
    assert.match(
      buildBrainstormUserMessage({
        locale: 'zh-CN',
        formBias: 'utility',
        categoryIds: ['games'],
      }),
      /偏小工具/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['通勤+倒数'],
        formBias: 'game',
        ideaStyle: 'balanced',
      }),
      /偏单机轻游戏/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['通勤+倒数'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /收放：适中/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['通勤+倒数'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /偏小工具/,
    )
    assert.doesNotMatch(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['通勤+倒数'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /工具与可玩都要/,
    )
    assert.equal(parseBrainstormIdeaStyle('open'), 'open')
    assert.equal(parseBrainstormIdeaStyle('nope'), null)
    assert.equal(resolveBrainstormFormBias({}), 'either')
    assert.equal(
      resolveBrainstormFormBias({ bias: 'either', categoryIds: ['games'] }),
      'game',
    )
    assert.equal(
      resolveBrainstormFormBias({ bias: 'utility', categoryIds: ['games'] }),
      'utility',
    )
    assert.equal(inferFormBiasFromSeedLabels(['连锁', '走位']), 'game')
    assert.equal(inferFormBiasFromSeedLabels(['通勤', '倒数']), 'utility')
    // 机关 is on both trees — must not count as app-only when helpers are game.
    assert.equal(inferFormBiasFromSeedLabels(['机关', '连锁', '走位']), 'game')
    assert.equal(
      inferFormBiasFromSeedLabels(['机关'], ['game']),
      'game',
    )
    assert.equal(
      resolveFormLineBias({
        formBias: 'either',
        ideaStyle: 'balanced',
        seedLabels: ['机关', '连锁', '走位'],
      }),
      'game',
    )
    assert.equal(
      resolveFormLineBias({
        formBias: 'either',
        ideaStyle: 'balanced',
        seedLabels: ['机关'],
        seedTrees: ['game'],
      }),
      'game',
    )
    assert.equal(
      resolveFormLineBias({
        formBias: 'utility',
        ideaStyle: 'balanced',
        seedLabels: ['机关', '连锁'],
      }),
      'utility',
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['机关+连锁+走位'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /偏单机轻游戏/,
    )
    assert.doesNotMatch(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['机关+连锁+走位'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /按偏工具收/,
    )
    assert.doesNotMatch(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['机关+连锁+走位'],
        formBias: 'either',
        ideaStyle: 'balanced',
      }),
      /偏小工具/,
    )
    assert.match(brainstormFormBiasLine('en', 'game'), /offline light games/)
    assert.match(
      brainstormIdeaStyleLine('en', 'contained', 'either'),
      /Spread: contained/,
    )
    assert.match(
      brainstormIdeaStyleLine('en', 'open', 'either'),
      /Spread: open/,
    )
    assert.doesNotMatch(
      brainstormIdeaStyleLine('zh-CN', 'contained', 'either'),
      /挂钩/,
    )
    assert.doesNotMatch(
      brainstormIdeaStyleLine('zh-CN', 'open', 'either'),
      /挂钩/,
    )
    assert.doesNotMatch(
      brainstormIdeaStyleLine('zh-CN', 'balanced', 'either'),
      /挂钩/,
    )
    assert.doesNotMatch(
      brainstormIdeaStyleLine('en', 'contained', 'either'),
      /\bhooks\b/i,
    )
    assert.match(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['午休+震动'] }),
      /交互内核要岔开/,
    )
    assert.match(
      buildMixIdeaUserMessage({ locale: 'en', mixes: ['desk+timer'] }),
      /Vary interaction kernels/,
    )
    assert.match(brainstormIdeaDiversityLine('zh-CN'), /最多两条/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /交互内核要岔开/)
    assert.match(BRAINSTORM_MIX_IDEA_SYSTEM, /物件隐喻最多一条/)
    assert.equal(
      brainstormScopeCaption({ locale: 'zh-CN' }),
      '不限方向',
    )
    assert.equal(
      brainstormScopeCaption({
        locale: 'zh-CN',
        categoryLabels: ['生活'],
        topicLabels: ['日常'],
      }),
      '日常',
    )
    assert.deepEqual(
      collectBrainstormLabels({
        categoryIds: ['custom'],
        topicIds: ['custom'],
        categoryCustom: ' 花店 ',
        topicCustom: '',
        labelForCategory: () => '其他',
        labelForTopic: () => '其他',
      }),
      { categoryLabels: ['花店'], topicLabels: [] },
    )
    assert.deepEqual(
      collectBrainstormLabels({
        categoryIds: ['custom'],
        topicIds: [],
        categoryCustom: '   ',
        labelForCategory: () => '其他',
        labelForTopic: () => '其他',
      }),
      { categoryLabels: [], topicLabels: [] },
    )
  })

  it('remixes mixes around the chosen parts and changes them on the next salt', () => {
    const parts = ['睡眠', '账单', '打卡', '清单', '天气', '闹钟', '便签', '收据']
    const first = remixAnchoredMixes({ parts, anchors: ['睡眠'], salt: 0 })
    const second = remixAnchoredMixes({
      parts,
      anchors: ['睡眠'],
      exclude: first,
      salt: 1,
    })
    assert.ok(first.length >= 4)
    assert.ok(first.every((row) => row.split('+').includes('睡眠')))
    assert.ok(second.length >= 4)
    assert.ok(second.every((row) => row.split('+').includes('睡眠')))
    assert.equal(second.some((row) => first.includes(row)), false)
    const both = remixAnchoredMixes({
      parts,
      anchors: ['睡眠', '账单'],
      salt: 0,
    })
    assert.ok(
      both.some((row) => {
        const bits = row.split('+')
        return bits.includes('睡眠') && bits.includes('账单')
      }),
    )
    assert.deepEqual(
      remixAnchoredMixes({ parts, anchors: ['不在列表'], salt: 0 }),
      [],
    )
    const withContext = remixAnchoredMixes({
      parts,
      anchors: ['睡眠'],
      context: ['提醒', '记账'],
      salt: 0,
    })
    assert.ok(withContext.length >= 4)
    assert.ok(
      withContext.every((row) => {
        const bits = row.split('+')
        return (
          bits.includes('睡眠') &&
          (bits.includes('提醒') || bits.includes('记账'))
        )
      }),
    )
    const woven = weaveMixContext(
      [
        { mix: '睡眠+打卡', idea: '睡前打卡。' },
        { mix: '账单+清单', idea: '对账清单。' },
      ],
      ['提醒'],
      0,
    )
    assert.equal(woven[0]?.mix, '睡眠+打卡+提醒')
    assert.equal(woven[0]?.idea, '')
    const card = mixIdeaCardParts({
      mix: '睡眠+打卡+提醒',
      idea: '睡前打卡失败就推一条提醒。',
    })
    assert.equal(card?.title, '睡眠+打卡+提醒')
    assert.match(card?.body ?? '', /提醒/)
    assert.equal(
      mixIdeaCardParts({ mix: '睡眠+打卡', idea: '' }),
      null,
    )
    assert.equal(
      mixIdeaCardParts({ mix: '午休', idea: '午休只想安静计一段短休息。' })?.title,
      '午休',
    )
    assert.match(
      mixIdeaCardText({
        mix: 'sleep+log+nudge',
        idea: 'Log night walks and nudge yourself at bedtime.',
      }),
      /Log night walks/,
    )
  })

  it('accepts shortened mixes, skips, and one-word cards', () => {
    const ideas = parseMixIdeas(
      JSON.stringify({
        ideas: [
          { mix: '排队+折叠+紧张', idea: '', skip: true },
          { mix: '午休+震动', idea: '午休只想震一下提醒起身。' },
          { mix: '通勤', idea: '通勤单手点一下记下换乘。' },
        ],
      }),
      ['排队+折叠+紧张', '午休+蓄力+震动', '通勤+倒数'],
    )
    assert.deepEqual(mixLabels(keepQualityMixes(ideas)), ['午休+震动', '通勤'])
    assert.equal(ideas.some((row) => row.mix === '排队+折叠+紧张' && !row.idea), true)
    assert.deepEqual(
      keepQualityMixes([
        { mix: 'a+b', idea: '' },
        { mix: 'c', idea: '只用一个词也行。' },
      ]),
      [{ mix: 'c', idea: '只用一个词也行。' }],
    )
  })

  it('refills until quality target and calls onPartial first', async () => {
    const parts = [
      '夜跑',
      '发票',
      '绿植',
      '通勤',
      '天气',
      '清单',
      '睡眠',
      '便签',
      '阳台',
      '倒计时',
      '震动',
      '拍照',
    ]
    let keywordCalls = 0
    let ideaCalls = 0
    const partialCounts: number[] = []
    const board = await fetchBrainstormBoardWithRefill({
      locale: 'zh-CN',
      qualityTarget: 4,
      refillMax: 2,
      onPartial: (snap) => {
        partialCounts.push(snap.mixes.length)
      },
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        const user = messageText(messages[1]!.content)
        if (isPartsSystem(sys)) {
          keywordCalls += 1
          return JSON.stringify({ parts })
        }
        if (isRewriteSystem(sys)) {
          return JSON.stringify({ ideas: [] })
        }
        ideaCalls += 1
        const spark = user.match(/灵感词[：:]\s*(.+)/)?.[1] ?? user.slice(0, 12)
        return ideaJson(`${spark} 对应的可用点子。`)
      },
    })
    assert.equal(keywordCalls, 0)
    assert.ok(ideaCalls >= 4)
    assert.ok(partialCounts.length >= 1)
    assert.ok(partialCounts[0]! >= 1)
    assert.ok(board.mixes.length >= 4)
    assert.ok(partialCounts[partialCounts.length - 1]! >= 4)
  })

  it('parses mix ideas in the requested order', () => {
    const ideas = parseMixIdeas(
      JSON.stringify({
        ideas: [
          { mix: '账单+清单', idea: '对账时勾清单。' },
          { mix: '睡眠+打卡', idea: '睡前打卡。' },
        ],
      }),
      ['睡眠+打卡', '账单+清单'],
    )
    assert.deepEqual(mixLabels(ideas), ['睡眠+打卡', '账单+清单'])
    assert.equal(ideas[0]?.idea, '睡前打卡。')
    assert.match(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['睡眠+打卡'] }),
      /主：睡眠｜辅：打卡/,
    )
    assert.doesNotMatch(
      buildMixIdeaUserMessage({ locale: 'zh-CN', mixes: ['睡眠+打卡'] }),
      /^- 睡眠\+打卡$/m,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['睡眠+打卡'],
        categoryLabels: ['生活'],
        anchors: ['睡眠'],
        notes: '睡前用',
      }),
      /范围：生活/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['睡眠+打卡'],
        anchors: ['睡眠'],
        notes: '睡前用',
      }),
      /已选词（优先体现/,
    )
    assert.match(
      buildMixIdeaUserMessage({
        locale: 'zh-CN',
        mixes: ['睡眠+打卡'],
        notes: '睡前用',
      }),
      /用户要求：睡前用/,
    )
  })

  it('toggles a pick and drops the oldest past the cap', () => {
    assert.deepEqual(toggleSparkPick(['夜跑'], '夜跑'), [])
    assert.deepEqual(toggleSparkPick(['夜跑'], '发票'), ['夜跑', '发票'])
    assert.deepEqual(
      toggleSparkPick(['a', 'b', 'c', 'd', 'e', 'f'], 'g'),
      ['b', 'c', 'd', 'e', 'f', 'g'],
    )
  })

  it('sparkDirectionPicks drops mix labels so prior batch cannot steer lucky', () => {
    assert.deepEqual(
      sparkDirectionPicks({
        sparkPicks: ['独居夜', '晾衣服', '独居夜+晾衣服+震动', '  '],
        mixes: [{ mix: '独居夜+晾衣服+震动', idea: '旧点子。' }],
      }),
      ['独居夜', '晾衣服'],
    )
    assert.deepEqual(
      sparkDirectionPicks({
        sparkPicks: ['夜跑', '睡眠+打卡'],
        mixes: [],
      }),
      ['夜跑'],
    )
    assert.deepEqual(
      stripSparkMixPicks(
        ['夜跑', '睡眠+打卡', '发票'],
        [{ mix: '睡眠+打卡', idea: '睡前。' }],
      ),
      ['夜跑', '发票'],
    )
  })

  it('prepends lucky and batch cards newest-first without reshuffling luckies', () => {
    let n = 0
    const id = () => `id-${++n}`
    const first = prependInspireLuckyCard([], '甲\n做法甲', id)
    assert.ok(first)
    assert.equal(first!.cards[0]?.source, 'lucky')
    assert.equal(first!.cards[0]?.text, '甲\n做法甲')
    const second = prependInspireLuckyCard(first!.cards, '乙\n做法乙', id)
    assert.ok(second)
    assert.equal(
      inspireBoardLuckyTexts(second!.cards).join('|'),
      '乙\n做法乙|甲\n做法甲',
    )
    const withBatch = prependInspireBatchCards(
      second!.cards,
      [
        { mix: '夜跑+发票', idea: '夜跑记发票。' },
        { mix: '阳台+晾衣服', idea: '阳台记晾衣。' },
      ],
      id,
    )
    assert.equal(withBatch[0]?.source, 'batch')
    assert.equal(withBatch[0] && withBatch[0].source === 'batch' ? withBatch[0].mix : '', '夜跑+发票')
    assert.equal(withBatch[1]?.source, 'batch')
    assert.deepEqual(inspireBoardLuckyTexts(withBatch), [
      '乙\n做法乙',
      '甲\n做法甲',
    ])
    const replaced = prependInspireBatchCards(
      withBatch,
      [{ mix: '换乘+拍一下', idea: '换乘拍路线。' }],
      id,
    )
    assert.equal(inspireBoardBatchMixes(replaced).length, 1)
    assert.equal(inspireBoardBatchMixes(replaced)[0]?.mix, '换乘+拍一下')
    assert.deepEqual(inspireBoardLuckyTexts(replaced), [
      '乙\n做法乙',
      '甲\n做法甲',
    ])
  })

  it('replaceInspireSpotCard keeps a single lucky card', () => {
    let n = 0
    const cards = replaceInspireSpotCard('记花销\n记下每一笔。', () => `s-${++n}`)
    assert.equal(cards.length, 1)
    assert.equal(cards[0]?.source, 'lucky')
    const twice = replaceInspireSpotCard('夜跑条\n记下今晚。', () => `s-${++n}`)
    assert.equal(twice.length, 1)
    assert.equal(mixIdeaSpotText({ mix: '夜跑+打卡', idea: '记下今晚。', title: '夜跑条' }), '夜跑条\n记下今晚。')
  })

  it('builds a theme start seed from mix idea text or joined picks', () => {
    assert.equal(
      themeStartMixIdeaSeed({
        sparkPicks: ['睡眠+打卡'],
        mixes: [{ mix: '睡眠+打卡', idea: '睡前打卡提醒。' }],
      }),
      '睡眠+打卡\n睡前打卡提醒。',
    )
    assert.equal(
      themeStartMixIdeaSeed({
        sparkPicks: ['夜跑', '发票'],
        mixes: [],
      }),
      null,
    )
    assert.equal(
      themeStartSeed({
        sparkPicks: ['睡眠+打卡'],
        mixes: [{ mix: '睡眠+打卡', idea: '睡前打卡提醒。' }],
        fallback: '开始制作',
      }),
      '睡眠+打卡\n睡前打卡提醒。',
    )
    assert.equal(
      themeStartSeed({
        sparkPicks: ['夜跑', '发票'],
        mixes: [],
        fallback: '开始制作',
      }),
      '夜跑、发票',
    )
    assert.equal(
      themeStartSeed({ sparkPicks: [], mixes: [], fallback: '开始制作' }),
      '开始制作',
    )
  })

  it('samples direction parts from the catalog and fills mix ideas', async () => {
    let calls = 0
    const board = await fetchBrainstormKeywords({
      locale: 'en',
      sampleSalt: 99,
      complete: async ({ messages }) => {
        calls += 1
        const sys = String(messages[0]?.content ?? '')
        assert.equal(isPartsSystem(sys), false)
        if (isRewriteSystem(sys)) return JSON.stringify({ ideas: [] })
        const spark =
          messageText(messages[1]!.content).match(/Spark words[：:]\s*(.+)/i)?.[1] ??
          'mix'
        return ideaJson(`Use ${spark} in a phone light app.`)
      },
    })
    assert.ok(calls >= 1)
    assert.ok(board.parts.length >= BRAINSTORM_PART_MIN)
    assert.ok(board.parts.every((p) => typeof p === 'string' && p.trim()))
    assert.equal(board.parts.includes('怕忘'), false)
    assert.ok(board.mixes.every((row) => row.mix.trim().length > 0))
    assert.ok(board.mixes.every((row) => row.idea.trim().length > 0))
  })

  it('fills ideas for an existing mix list', async () => {
    const mixes = await fetchMixIdeas({
      locale: 'zh-CN',
      mixes: ['雨伞+地铁+步数', '便签+冰箱+菜谱'],
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        if (isRewriteSystem(sys)) return JSON.stringify({ ideas: [] })
        assert.ok(isCreateIdeaSystem(sys))
        const user = messageText(messages[1]!.content)
        assert.match(user, /主方向|候选辅|辅不是义务/)
        assert.match(user, /能实现|有价值|不牵强|不别扭/)
        assert.doesNotMatch(user, /必须落在这些词上/)
        if (user.includes('雨伞')) {
          return JSON.stringify({
            title: '带伞提醒',
            goal: '出门前对照步数和地铁换乘，提醒带不带伞。',
            mix: '雨伞+地铁',
          })
        }
        return JSON.stringify({
          title: '菜谱便签',
          goal: '冰箱贴的便签对照今晚菜谱勾掉缺的料。',
          mix: '便签+菜谱',
        })
      },
    })
    assert.equal(mixes[0]?.idea.includes('伞'), true)
    assert.equal(mixes[1]?.idea.includes('菜谱'), true)
    assert.equal(mixes[0]?.mix, '雨伞+地铁')
  })

  it('parses skip and rewritten mix from per-mix CREATE_IDEA JSON', async () => {
    assert.equal(
      parseBrainstormMixIdeaResponse('{"skip":true}', ['试穿', '收据', '口渴']),
      null,
    )
    assert.equal(
      parseBrainstormMixIdeaResponse(
        '{"title":"x","goal":""}',
        ['试穿', '收据'],
      ),
      null,
    )
    assert.deepEqual(
      parseBrainstormMixIdeaResponse(
        JSON.stringify({
          title: '试穿对照',
          goal: '试穿时拍照点出紧和空的位置，生成本地小票下次进店翻看。',
          mix: '试穿+小票',
        }),
        ['试穿', '收据', '口渴'],
      ),
      {
        mix: '试穿+小票',
        idea: '试穿时拍照点出紧和空的位置，生成本地小票下次进店翻看。',
        title: '试穿对照',
      },
    )
    assert.deepEqual(
      parseBrainstormMixIdeaResponse(
        JSON.stringify({
          title: '只主',
          goal: '试穿时拍一下记下哪处紧。',
        }),
        ['试穿', '收据', '口渴'],
      ),
      { mix: '试穿', idea: '试穿时拍一下记下哪处紧。', title: '只主' },
    )
    assert.deepEqual(
      parseBrainstormMixIdeaResponse(
        JSON.stringify({
          title: '只主',
          goal: '试穿时拍一下记下哪处紧。',
          mix: '主：试穿｜辅：无',
        }),
        ['试穿', '收据', '口渴'],
      ),
      { mix: '试穿', idea: '试穿时拍一下记下哪处紧。', title: '只主' },
    )
    const skipped = await generateBrainstormMixIdea({
      locale: 'zh-CN',
      mix: '试穿+收据+口渴',
      complete: async () => '{"skip":true}',
    })
    assert.equal(skipped, null)
    const rewritten = await generateBrainstormMixIdea({
      locale: 'zh-CN',
      mix: '试穿+收据+口渴',
      complete: async ({ messages }) => {
        const user = messageText(messages[1]!.content)
        assert.match(user, /主方向|候选辅/)
        assert.doesNotMatch(user, /必须落在这些词上/)
        return JSON.stringify({
          title: '试穿小票',
          goal: '试穿拍照记下哪处紧哪处空，下次进店前翻出来对照。',
          mix: '试穿+对照',
        })
      },
    })
    assert.equal(rewritten?.mix, '试穿+对照')
    assert.ok(rewritten?.idea.includes('试穿'))
  })

  it('collects share and draft images for brainstorm', () => {
    assert.deepEqual(
      brainstormImageDataUrls({
        files: {
          'index.html': '<html></html>',
          'shared/share-image.png': TINY_PNG,
        },
        draftImages: [{ dataUrl: TINY_PNG }],
      }),
      [TINY_PNG],
    )
    assert.deepEqual(
      brainstormImageDataUrls({
        files: { 'shared/share-image.jpg': TINY_PNG },
        draftImages: [{ dataUrl: 'not-an-image' }],
      }),
      [TINY_PNG],
    )
  })

  it('attaches images on mix idea requests (parts come from the catalog)', async () => {
    let sawIdeaImage = false
    let ideaCalls = 0
    await fetchBrainstormKeywords({
      locale: 'zh-CN',
      sampleSalt: 3,
      images: [TINY_PNG],
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        assert.equal(isPartsSystem(sys), false)
        if (isRewriteSystem(sys)) return JSON.stringify({ ideas: [] })
        ideaCalls += 1
        const user = messages[1]!.content
        if (hasImageParts(user)) sawIdeaImage = true
        return ideaJson('夜里对照清单勾掉跑步装备。')
      },
    })
    assert.ok(ideaCalls >= 1)
    assert.equal(sawIdeaImage, true)
  })

  it('caps repeated idea kernels and keeps a minimum batch', () => {
    assert.equal(primaryIdeaKernel('地铁里手机震一下提醒下车'), 'vibrate')
    assert.equal(primaryIdeaKernel('把挂钩换成今日待办'), 'hook_prop')
    assert.equal(primaryIdeaKernel('拍照建今日采购清单'), 'capture')
    assert.equal(primaryIdeaKernel('语音转成待办'), 'voice')
    assert.equal(primaryIdeaKernel('睡前记一句心情'), 'other')

    const crowded = [
      { mix: 'a+b', idea: '挂钩一：地铁里把挂钩换成待办' },
      { mix: 'c+d', idea: '挂钩二：厨房挂钩记菜谱' },
      { mix: 'e+f', idea: '震动一：手机震一下提醒喝水' },
      { mix: 'g+h', idea: '震动二：站台震一下提醒到站' },
      { mix: 'i+j', idea: '震动三：会议前震一下' },
      { mix: 'k+l', idea: '拍照一：拍冰箱建采购清单' },
      { mix: 'm+n', idea: '拍照二：拍书桌建收拾清单' },
      { mix: 'o+p', idea: '拍照三：拍衣柜建搭配清单' },
      { mix: 'q+r', idea: '倒计时一：洗碗倒计时三分钟' },
      { mix: 's+t', idea: '倒计时二：拉伸倒计时一分钟' },
      { mix: 'u+v', idea: '倒计时三：午睡倒计时二十分钟' },
      { mix: 'w+x', idea: '语音一：语音转成待办' },
    ]
    const kept = diversifyMixKernels(crowded)
    const kernels = kept.map((row) => primaryIdeaKernel(row.idea))
    assert.ok(kept.length >= 4)
    assert.equal(kernels.filter((k) => k === 'hook_prop').length, 1)
    assert.ok(kernels.filter((k) => k === 'vibrate').length <= 2)
    assert.ok(kernels.filter((k) => k === 'capture').length <= 2)
    assert.ok(kernels.filter((k) => k === 'timer').length <= 2)

    const board = diversifyBoardIdeaKernels({
      parts: ['地铁', '震动', '挂钩'],
      mixes: crowded,
    })
    assert.equal(board.parts.length, 3)
    assert.ok(board.mixes.length < crowded.length)
  })

  it('detects unknown crowded loops and skips stopword-only glue', () => {
    const shakeIdeas = [
      '地铁里摇一摇确认到站',
      '厨房摇一摇记下火候',
      '会议室摇一摇切下一项',
      '公交上摇一摇消掉待办',
      '睡前摇一摇关灯清单',
      '排队时摇一摇推进进度',
    ]
    const crowded = findCrowdedIdeaLoops(shakeIdeas)
    assert.ok(crowded.some((row) => row.marker.includes('摇')))
    assert.equal(
      needsIdeaDiversifyRewrite(
        shakeIdeas.map((idea, i) => ({ mix: `a${i}+b${i}`, idea })),
      ),
      true,
    )
    const phoneOnly = [
      '用手机记一下喝水',
      '用手机看一下账单',
      '用手机点一下闹钟',
      '用手机翻一下便签',
      '用手机对一下清单',
      '用手机收一下快递',
    ]
    assert.equal(findCrowdedIdeaLoops(phoneOnly).length, 0)
    assert.equal(
      needsIdeaDiversifyRewrite(
        phoneOnly.map((idea, i) => ({ mix: `p${i}+q${i}`, idea })),
      ),
      false,
    )
    const narrativeGlue = [
      '出发前把手机摊开拍装备',
      '等位时把手机往桌上一放',
      '熨衣时把手机架在旁边',
      '扎营时把手机平放在地上',
      '停好车后把手机塞进臂包',
      '应用按口味分成几摞便签',
      '应用按快递单号倒数天数',
      '应用按衣领袖口分段倒数',
    ]
    assert.equal(findCrowdedIdeaLoops(narrativeGlue).length, 0)
    const diverse = [
      { mix: 'a+b', idea: '地铁里震一下提醒下车' },
      { mix: 'c+d', idea: '拍冰箱建采购清单' },
      { mix: 'e+f', idea: '洗碗倒计时三分钟' },
      { mix: 'g+h', idea: '语音转成待办' },
      { mix: 'i+j', idea: '睡前记一句心情' },
      { mix: 'k+l', idea: '通勤拇指点掉习惯' },
    ]
    assert.equal(needsIdeaDiversifyRewrite(diverse), false)
    assert.match(BRAINSTORM_IDEA_REWRITE_SYSTEM, /交互内核岔开/)
    assert.match(
      buildIdeaRewriteUserMessage({
        locale: 'zh-CN',
        mixes: shakeIdeas.map((idea, i) => ({ mix: `a${i}+b${i}`, idea })),
      }),
      /扎堆说法/,
    )
  })

  it('second LLM rewrite runs only when ideas are crowded', async () => {
    let rewriteCalls = 0
    let ideaCalls = 0
    const parts = [
      '地铁',
      '厨房',
      '会议',
      '公交',
      '睡前',
      '排队',
      '摇一摇',
      '清单',
      '火候',
      '待办',
      '进度',
      '到站',
    ]
    const shakeGoals = [
      '地铁里摇一摇确认到站',
      '厨房摇一摇记下火候',
      '会议室摇一摇切下一项',
      '公交上摇一摇消掉待办',
      '睡前摇一摇关灯清单',
      '排队时摇一摇推进进度',
      '地铁里再摇一摇对一下清单',
      '厨房摇一摇勾掉待办',
    ]
    const board = await fetchBrainstormKeywords({
      locale: 'zh-CN',
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        if (isPartsSystem(sys)) {
          assert.equal(messages[0]!.content, BRAINSTORM_KEYWORD_SYSTEM)
          return JSON.stringify({ parts })
        }
        if (isRewriteSystem(sys)) {
          rewriteCalls += 1
          assert.match(messageText(messages[1]!.content), /扎堆说法/)
          const user = messageText(messages[1]!.content)
          const mixes = [...user.matchAll(/^- mix:\s*(.+)$/gm)].map(
            (m) => m[1]!.trim(),
          )
          const diverseIdeas = [
            '地铁里震一下确认到站',
            '厨房拍照记下火候',
            '会议室倒计时切下一项',
            '公交上语音消掉待办',
            '睡前勾掉关灯清单',
            '排队时拇指点推进进度',
            '地铁里看一眼对一下清单',
            '厨房贴纸贴在待办旁',
          ]
          return JSON.stringify({
            ideas: mixes.map((mix, i) => ({
              mix,
              idea: diverseIdeas[i % diverseIdeas.length]!,
            })),
          })
        }
        const i = ideaCalls++
        return ideaJson(shakeGoals[i % shakeGoals.length]!)
      },
    })
    assert.ok(rewriteCalls >= 1)
    assert.ok(ideaCalls >= 4)
    assert.ok(board.mixes.filter((row) => /摇一摇/.test(row.idea)).length <= 2)

    let rewriteOnDiverse = 0
    let diverseIdea = 0
    await fetchBrainstormKeywords({
      locale: 'zh-CN',
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        if (isPartsSystem(sys)) return JSON.stringify({ parts })
        if (isRewriteSystem(sys)) {
          rewriteOnDiverse += 1
          return JSON.stringify({ ideas: [] })
        }
        const diverse = [
          '地铁里震一下提醒下车',
          '拍锅盖记下火候',
          '会议倒计时切下一项',
          '公交上语音记进度',
          '睡前勾掉关灯清单',
          '排队拇指点掉待办',
          '到站前看一眼下一站',
          '厨房贴纸贴在菜谱旁',
        ]
        return ideaJson(diverse[diverseIdea++ % diverse.length]!)
      },
    })
    assert.equal(rewriteOnDiverse, 0)
  })

  it('keeps first-pass ideas when rewrite parse fails', async () => {
    let rewriteCalls = 0
    let ideaCalls = 0
    const shakeGoals = [
      '地铁里摇一摇确认到站',
      '厨房摇一摇记下火候',
      '会议室摇一摇切下一项',
      '公交上摇一摇消掉待办',
      '睡前摇一摇关灯清单',
      '排队时摇一摇推进进度',
    ]
    const board = await fetchBrainstormKeywords({
      locale: 'zh-CN',
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        if (isPartsSystem(sys)) {
          return JSON.stringify({
            parts: [
              '地铁',
              '厨房',
              '会议',
              '公交',
              '睡前',
              '排队',
              '摇一摇',
              '清单',
              '火候',
              '待办',
              '进度',
              '到站',
            ],
          })
        }
        if (isRewriteSystem(sys)) {
          rewriteCalls += 1
          return 'not-json'
        }
        return ideaJson(shakeGoals[ideaCalls++ % shakeGoals.length]!)
      },
    })
    assert.equal(rewriteCalls, 1)
    assert.ok(board.mixes.length >= 4)
    assert.ok(board.mixes.some((row) => /摇一摇/.test(row.idea)))
  })

  it('fetchBrainstormKeywords applies kernel diversify after parse', async () => {
    let ideaCalls = 0
    const crowdedGoals = [
      '挂钩一：地铁里把挂钩换成待办',
      '挂钩二：厨房挂钩记菜谱',
      '震动一：手机震一下提醒喝水',
      '震动二：站台震一下提醒到站',
      '震动三：会议前震一下',
      '拍照一：拍冰箱建采购清单',
      '拍照二：拍书桌建收拾清单',
      '拍照三：拍衣柜建搭配清单',
      '倒计时一：洗碗倒计时三分钟',
      '倒计时二：拉伸倒计时一分钟',
      '倒计时三：午睡倒计时二十分钟',
      '语音一：语音转成待办',
    ]
    const board = await fetchBrainstormKeywords({
      locale: 'zh-CN',
      complete: async ({ messages }) => {
        const sys = String(messages[0]?.content ?? '')
        if (isPartsSystem(sys)) {
          return JSON.stringify({
            parts: [
              '地铁',
              '震动',
              '挂钩',
              '拍照',
              '清单',
              '倒计时',
              '语音',
              '厨房',
              '站台',
              '会议',
              '冰箱',
              '书桌',
            ],
          })
        }
        if (isRewriteSystem(sys)) return JSON.stringify({ ideas: [] })
        return ideaJson(crowdedGoals[ideaCalls++ % crowdedGoals.length]!)
      },
    })
    const kernels = board.mixes.map((row) => primaryIdeaKernel(row.idea))
    assert.ok(kernels.filter((k) => k === 'hook_prop').length <= 1)
    assert.ok(kernels.filter((k) => k === 'vibrate').length <= 2)
    assert.ok(board.mixes.length >= 4)
  })

  it('llm pick: menu prompt, reject off-menu words, block repeat combos', async () => {
    const menu = ['机关', '连锁', '走位', '搜证', '倒数', '午休', '效率', '年度']
    const prompt = buildLlmPickIdeaUserMessage({
      locale: 'zh-CN',
      menu,
      anchors: ['机关'],
      formBias: 'either',
      ideaStyle: 'balanced',
      excludeCombos: ['机关+连锁'],
    })
    assert.match(prompt, /候选方向词/)
    assert.match(prompt, /可以只用一个词/)
    assert.match(prompt, /固定方向词/)
    assert.doesNotMatch(prompt, /主方向必须站住/)
    assert.match(prompt, /不要再用这些搭配/)
    assert.equal(
      parseLlmPickIdeaResponse(
        JSON.stringify({
          title: '坏',
          goal: '用候选外的词硬凑。',
          mix: '机关+外星',
        }),
        menu,
      ),
      null,
    )
    assert.equal(
      parseLlmPickIdeaResponse(
        JSON.stringify({
          title: '缺固定',
          goal: '只有连锁没有机关。',
          mix: '连锁',
        }),
        menu,
        ['机关'],
      ),
      null,
    )
    const ok = parseLlmPickIdeaResponse(
      JSON.stringify({
        title: '齿轮一局',
        goal: '摆齿轮让小球滚到出口通关。',
        mix: '机关+连锁',
      }),
      menu,
      ['机关'],
    )
    assert.equal(ok?.mix, '机关+连锁')
    assert.equal(ideaComboKey(['连锁', '机关']), ideaComboKeyFromMix('机关+连锁'))
    assert.equal(ideaComboKeyFromMix('连锁+机关'), ideaComboKeyFromMix('机关+连锁'))

    let calls = 0
    const dup = await generateLlmPickIdea({
      locale: 'zh-CN',
      menu,
      seedTrees: ['game', 'game', 'game', 'game', 'app', 'app', 'app', 'app'],
      formBias: 'either',
      ideaStyle: 'balanced',
      excludeCombos: ['机关+连锁'],
      complete: async () => {
        calls += 1
        return JSON.stringify({
          title: '重复',
          goal: '又是机关连锁。',
          mix: '连锁+机关',
        })
      },
    })
    assert.equal(dup, null)
    assert.ok(calls >= 2)

    const picked = await generateLlmPickIdea({
      locale: 'zh-CN',
      menu,
      anchors: ['午休'],
      lockMenu: true,
      formBias: 'either',
      ideaStyle: 'balanced',
      complete: async ({ messages }) => {
        const user = messageText(messages[1]!.content)
        assert.match(user, /候选方向词/)
        assert.match(user, /固定方向词/)
        assert.doesNotMatch(user, /主方向必须站住/)
        return JSON.stringify({
          title: '午休倒数',
          goal: '选午休分钟数，到点轻震提醒起来。',
          mix: '午休+倒数',
        })
      },
    })
    assert.equal(picked?.mix, '午休+倒数')
    const sampled = sampleIdeaLlmMenu({ locale: 'zh-CN', salt: 3, count: 24 })
    assert.ok(sampled.labels.length >= 8)
  })
})
