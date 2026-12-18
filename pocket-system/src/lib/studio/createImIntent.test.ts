import { readStudioAgentRunSource, readStudioCss, readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  CREATE_IDEA_SYSTEM,
  CREATE_IDEA_SYSTEM_EN,
  MINICPM_CREATE_IDEA_SYSTEM_EN,
} from '../createGuide/generateIdea.ts'
import {
  BRAINSTORM_IDEA_REWRITE_SYSTEM,
  BRAINSTORM_IDEA_REWRITE_SYSTEM_EN,
  BRAINSTORM_KEYWORD_SYSTEM,
  BRAINSTORM_KEYWORD_SYSTEM_EN,
  BRAINSTORM_MIX_IDEA_SYSTEM,
  BRAINSTORM_MIX_IDEA_SYSTEM_EN,
} from '../createGuide/brainstormKeywords.ts'
import {
  CREATE_IM_INTENT_SYSTEM,
  choiceAskYieldsToIdea,
  classifyCreateImIntent,
  createImBarActions,
  createImControlKind,
  isCreateImChoiceChip,
  isCreateImCommitLabel,
  isCreateImLeaveBarUser,
  intentFromActionId,
  isCreateImChoiceAsk,
  matchCreateImIntent,
  parseCreateImActionId,
  parseIntentJson,
  replayNoToolsPhase,
  resolveCreateImBar,
  type CreateImBarAction,
} from './createImIntent.ts'
import {
  categoryAskDetail,
  createChoiceMessage,
  createImOpUser,
  createImResult,
  ideaPlaceholderTitle,
} from './createImTurns.ts'

const LABELS = {
  other: '其他',
  lucky: '出个点子',
  luckyAgain: '再出个点子',
  useIdea: '用这个点子做应用',
  forkIdea: '去新对话里创建',
  reselectPrefs: '重新选择偏好',
  pickPrefs: '选偏好',
  startMaking: '开始制作',
  scopeTabs: '选题',
}

const CATEGORY_ACTIONS = createImBarActions('category', {
  ...LABELS,
  categories: [
    { id: 'cat:finance', label: '财经' },
    { id: 'cat:tools', label: '工具' },
  ],
})

const IDEA_ACTIONS = createImBarActions('idea', LABELS)
const BRIEF_ACTIONS = createImBarActions('brief', LABELS)

function sameIntent(
  buttonId: string,
  typed: string,
  actions: readonly CreateImBarAction[],
) {
  const fromButton = parseCreateImActionId(buttonId)
  const fromTyped = matchCreateImIntent(typed, actions)
  assert.ok(fromTyped, `typed "${typed}" should match`)
  assert.equal(fromButton.intent, fromTyped.intent)
  assert.equal(intentFromActionId(fromButton.actionId), fromTyped.intent)
}

describe('resolveCreateImBar', () => {
  const category = createImResult(
    'category',
    '想做什么应用',
    { detail: categoryAskDetail('category') },
  )
  const idea = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
  const brief = createImResult('brief', '做轻应用：记花销。\n大约 3 分钟')

  it('uses the latest assistant create kind without a selection', () => {
    assert.deepEqual(resolveCreateImBar([], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([category], null), {
      kind: 'category',
      messageId: category.id,
    })
    assert.deepEqual(resolveCreateImBar([category, idea, brief], null), {
      kind: 'brief',
      messageId: brief.id,
    })
  })

  it('skips in-flight idea placeholders when resolving the bar', () => {
    const placeholder = createImResult('idea', ideaPlaceholderTitle('zh-CN'))
    assert.deepEqual(resolveCreateImBar([placeholder], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([placeholder], placeholder.id), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([category, placeholder], null), {
      kind: 'category',
      messageId: category.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, placeholder], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    const later = createImResult('idea', '记账本\n记下每天花销')
    assert.deepEqual(resolveCreateImBar([idea, placeholder, later], null), {
      kind: 'idea',
      messageId: later.id,
    })
  })

  it('lets an older selected idea override, then returns to latest', () => {
    const messages = [category, idea, brief]
    assert.deepEqual(resolveCreateImBar(messages, idea.id), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar(messages, null), {
      kind: 'brief',
      messageId: brief.id,
    })
  })

  it('keeps a selected earlier idea after later chat and another idea', () => {
    const later = createImResult('idea', '记账本\n记下每天花销')
    const chat = {
      id: 'u-switch',
      role: 'user' as const,
      kind: 'chat' as const,
      content: '换一个',
      createdAt: 2,
    }
    const messages = [idea, chat, later]
    assert.deepEqual(resolveCreateImBar(messages, idea.id), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar(messages, null), {
      kind: 'idea',
      messageId: later.id,
    })
  })

  it('does not let a user bubble override the bar', () => {
    const user = {
      id: 'u1',
      role: 'user' as const,
      kind: 'idea' as const,
      content: '出个点子',
      createdAt: 1,
    }
    assert.deepEqual(resolveCreateImBar([user, brief], user.id), {
      kind: 'brief',
      messageId: brief.id,
    })
  })

  it('hides the bar after a later chat turn or non-create assistant card', () => {
    const chat = {
      id: 'u-chat',
      role: 'user' as const,
      kind: 'chat' as const,
      content: '继续',
      createdAt: 2,
    }
    const hint = {
      id: 'a-hint',
      role: 'assistant' as const,
      kind: 'hint' as const,
      content: '已完成，出现问题。',
      createdAt: 3,
    }
    assert.deepEqual(resolveCreateImBar([brief, chat], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([brief, hint], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([brief, hint], brief.id), {
      kind: 'brief',
      messageId: brief.id,
    })
  })

  it('keeps idea chips after a trailing process card', () => {
    const thinking = {
      id: 'think',
      role: 'assistant' as const,
      kind: 'thinking' as const,
      content: 'Want to build this one, or roll another idea?',
      createdAt: 4,
    }
    const assistant = {
      id: 'close',
      role: 'assistant' as const,
      kind: 'assistant' as const,
      content: 'Want to build this one, or roll another idea?',
      createdAt: 5,
    }
    const tool = {
      id: 'tool',
      role: 'assistant' as const,
      kind: 'tool' as const,
      content: 'suggest_idea',
      createdAt: 6,
    }
    assert.deepEqual(resolveCreateImBar([idea, thinking], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, assistant], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, tool], null), {
      kind: 'idea',
      messageId: idea.id,
    })
  })

  it('still hides the bar after the user moves on or a non-idea ask', () => {
    const chat = {
      id: 'u-later',
      role: 'user' as const,
      kind: 'chat' as const,
      content: '换一个',
      createdAt: 7,
    }
    const thinking = {
      id: 'think-later',
      role: 'assistant' as const,
      kind: 'thinking' as const,
      content: '先想一步',
      createdAt: 8,
    }
    const choiceAsk = {
      id: 'ask-choice',
      role: 'assistant' as const,
      kind: 'ask' as const,
      askPurpose: 'choice' as const,
      content: '要做这个点子吗？',
      createdAt: 9,
    }
    const feedbackAsk = {
      id: 'ask-feedback',
      role: 'assistant' as const,
      kind: 'ask' as const,
      askPurpose: 'feedback' as const,
      content: '版面可以吗？',
      createdAt: 10,
    }
    assert.deepEqual(resolveCreateImBar([idea, chat, thinking], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([idea, choiceAsk], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, thinking, choiceAsk], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, feedbackAsk], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([category, choiceAsk], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.equal(isCreateImChoiceAsk(choiceAsk), true)
    assert.equal(isCreateImChoiceAsk(feedbackAsk), false)
    assert.equal(choiceAskYieldsToIdea([idea, choiceAsk], 1), true)
    assert.equal(choiceAskYieldsToIdea([category, choiceAsk], 1), false)
  })

  it('hides the bar after the user commits to make the idea', () => {
    const useEn = createImOpUser('idea', 'Use this idea')
    const useZh = createImOpUser('idea', '就用这个')
    const start = createImOpUser('brief', 'Start making')
    const thinking = {
      id: 'think-make',
      role: 'assistant' as const,
      kind: 'thinking' as const,
      content: 'Writing files',
      createdAt: 11,
    }
    const tool = {
      id: 'tool-write',
      role: 'assistant' as const,
      kind: 'tool' as const,
      content: 'write_file',
      createdAt: 12,
    }
    assert.equal(isCreateImCommitLabel('Use this idea'), true)
    assert.equal(isCreateImCommitLabel('就用这个'), true)
    assert.equal(isCreateImCommitLabel('出个点子'), false)
    assert.equal(isCreateImLeaveBarUser(useEn), true)
    assert.equal(isCreateImLeaveBarUser(createImOpUser('idea', '出个点子')), false)
    assert.deepEqual(resolveCreateImBar([idea, useEn, thinking], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([idea, useZh, tool], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([idea, start, thinking], null), {
      kind: 'empty',
      messageId: null,
    })
    assert.deepEqual(resolveCreateImBar([idea, useEn, brief], null), {
      kind: 'brief',
      messageId: brief.id,
    })
    assert.deepEqual(resolveCreateImBar([idea, thinking], null), {
      kind: 'idea',
      messageId: idea.id,
    })
    const useChoice = createChoiceMessage({
      source: 'idea',
      content: '就用这个',
    })
    assert.equal(isCreateImLeaveBarUser(useChoice), true)
    assert.deepEqual(resolveCreateImBar([idea, useChoice, thinking], idea.id), {
      kind: 'empty',
      messageId: null,
    })
  })
})

describe('createImControlKind', () => {
  it('splits command / form without kind copy', () => {
    assert.equal(createImControlKind('lucky'), 'command')
    assert.equal(createImControlKind('lucky-again'), 'command')
    assert.equal(createImControlKind('start_making'), 'command')
    assert.equal(createImControlKind('use_idea'), 'command')
    assert.equal(createImControlKind('iterate_confirm'), 'command')
    assert.equal(createImControlKind('cat:finance'), 'form')
    assert.equal(createImControlKind('cap:ocr'), 'form')
    assert.equal(createImControlKind('combo:voice-chat'), 'form')
    assert.equal(createImControlKind('pref:tone:light'), 'form')
    assert.equal(createImControlKind('other'), 'form')
    assert.equal(createImControlKind('fork_idea'), 'form')
    assert.equal(createImControlKind('idea_scope'), 'form')
    assert.equal(createImControlKind('example:water'), 'form')
    const actions = createImBarActions('category', {
      ...LABELS,
      categories: [{ id: 'cat:finance', label: '财经' }],
    })
    assert.equal(actions.find((a) => a.id === 'lucky')?.kind, 'command')
    assert.equal(actions.find((a) => a.id === 'cat:finance')?.kind, 'form')
    assert.equal(
      createImBarActions('idea', LABELS).find((a) => a.id === 'use_idea')
        ?.kind,
      'command',
    )
    assert.equal(
      createImBarActions('idea', LABELS).find((a) => a.id === 'use_idea')
        ?.label,
      '开始制作',
    )
    const intentSrc = readFileSync(
      new URL('./createImIntent.ts', import.meta.url),
      'utf8',
    )
    assert.match(
      intentSrc,
      /export type CreateImControlKind = 'command' \| 'form'/,
    )
    assert.doesNotMatch(
      intentSrc,
      /CreateImControlKind = 'command' \| 'form' \| 'prompt'/,
    )
  })

  it('keeps command ids off the classification chip set', () => {
    assert.equal(isCreateImChoiceChip('cat:finance'), true)
    assert.equal(isCreateImChoiceChip('cap:ocr'), true)
    assert.equal(isCreateImChoiceChip('combo:voice-chat'), true)
    assert.equal(isCreateImChoiceChip('topic:ledger'), true)
    assert.equal(isCreateImChoiceChip('topic:custom'), true)
    assert.equal(isCreateImChoiceChip('pref:form:app'), true)
    assert.equal(isCreateImChoiceChip('capgroup:microphone'), true)
    assert.equal(isCreateImChoiceChip('prefdim:motion'), true)
    assert.equal(isCreateImChoiceChip('example:water'), true)
    assert.equal(isCreateImChoiceChip('action:pkg:notes::write'), true)
    assert.equal(isCreateImChoiceChip('other'), true)
    assert.equal(isCreateImChoiceChip('select_all_cats'), true)
    assert.equal(isCreateImChoiceChip('select_all_topics'), true)
    assert.equal(isCreateImChoiceChip('lucky'), false)
    assert.equal(isCreateImChoiceChip('start_making'), false)
    assert.equal(isCreateImChoiceChip('use_idea'), false)
    assert.equal(isCreateImChoiceChip('fork_idea'), false)
    assert.equal(isCreateImChoiceChip('extra_notes'), false)
    assert.equal(isCreateImChoiceChip('iterate_confirm'), false)
    assert.equal(isCreateImChoiceChip('reselect_prefs'), false)
    assert.equal(isCreateImChoiceChip('idea_scope'), false)
  })
})

describe('createImBarActions', () => {
  it('keeps brief bar free of start CTA; idea bar uses「开始制作」', () => {
    assert.ok(!BRIEF_ACTIONS.some((a) => a.id === 'start_create'))
    assert.ok(!BRIEF_ACTIONS.some((a) => a.id === 'use_idea'))
    assert.doesNotMatch(
      JSON.stringify(BRIEF_ACTIONS),
      /"id":"start_making"/,
    )
    assert.equal(
      IDEA_ACTIONS.find((a) => a.id === 'use_idea')?.label,
      '开始制作',
    )
  })

  it('keeps category other as an option id', () => {
    assert.ok(CATEGORY_ACTIONS.some((a) => a.id === 'other'))
    assert.equal(parseCreateImActionId('other').intent, 'other')
    assert.equal(parseCreateImActionId('extra_notes').intent, 'brief')
    assert.notEqual(parseCreateImActionId('extra_notes').intent, 'other')
    assert.notEqual(parseCreateImActionId('extra_notes').categoryId, 'custom')
    assert.equal(parseCreateImActionId('other').categoryId, 'custom')
    assert.equal(parseCreateImActionId('other').prefValue, undefined)
  })

  it('keeps category and topic chips on the same category bar', () => {
    const actions = createImBarActions('category', {
      ...LABELS,
      categories: [{ id: 'cat:finance', label: '财经' }],
      topics: [{ id: 'topic:ledger', label: '收支' }],
    })
    assert.ok(actions.some((a) => a.id === 'cat:finance'))
    assert.ok(actions.some((a) => a.id === 'topic:ledger'))
    assert.ok(actions.some((a) => a.id === 'topic:custom'))
    assert.ok(!actions.some((a) => a.id === 'other'))
    assert.equal(parseCreateImActionId('topic:custom').intent, 'other')
    assert.equal(parseCreateImActionId('topic:custom').topicId, 'custom')
    assert.equal(parseCreateImActionId('cap:ocr').intent, 'pick_capability')
    assert.equal(parseCreateImActionId('cap:ocr').capabilityId, 'ocr')
    assert.equal(parseCreateImActionId('combo:voice-chat').intent, 'pick_capability')
    assert.equal(parseCreateImActionId('combo:voice-chat').comboId, 'voice-chat')
    assert.equal(parseCreateImActionId('capgroup:microphone').intent, 'pick_cap_group')
    assert.equal(parseCreateImActionId('prefdim:motion').intent, 'pick_pref_dim')
    assert.equal(parseCreateImActionId('action:pkg:notes::write').intent, 'pick_action')
    const actionBar: CreateImBarAction[] = [
      { id: 'action:pkg:notes::write', label: '记一笔' },
      { id: 'cap:provide_actions', label: '可供调用' },
    ]
    assert.equal(matchCreateImIntent('记一笔', actionBar)?.intent, 'pick_action')
    assert.equal(matchCreateImIntent('可供调用', actionBar)?.intent, 'pick_capability')
    assert.equal(
      matchCreateImIntent('让别的应用能调用记一笔', actionBar),
      null,
    )
    assert.equal(
      classifyCreateImIntent({
        text: '让别的应用能调用记一笔',
        actions: actionBar,
      }).intent,
      'brief',
    )
    assert.equal(parseCreateImActionId('idea_scope').intent, 'reselect_scope')
    assert.equal(parseCreateImActionId('reselect_scope').intent, 'reselect_scope')
    assert.equal(
      matchCreateImIntent('选题', CATEGORY_ACTIONS)?.intent,
      'reselect_scope',
    )
    assert.ok(IDEA_ACTIONS.some((a) => a.id === 'idea_scope'))
    assert.equal(
      IDEA_ACTIONS.find((a) => a.id === 'idea_scope')?.label,
      '选题',
    )
  })

  it('treats typed 其他 as topic custom once topics are on the bar', () => {
    const actions = createImBarActions('category', {
      ...LABELS,
      categories: [{ id: 'cat:finance', label: '财经' }],
      topics: [{ id: 'topic:ledger', label: '收支' }],
    })
    const resolved = matchCreateImIntent('其他', actions)
    assert.ok(resolved)
    assert.equal(resolved.intent, 'other')
    assert.equal(resolved.actionId, 'topic:custom')
    assert.equal(resolved.topicId, 'custom')
  })
})

describe('createImIntent equivalence', () => {
  it('routes lucky / start making / other from the same handler ids', () => {
    sameIntent('lucky', '出个点子', CATEGORY_ACTIONS)
    sameIntent('lucky', '再出个点子', IDEA_ACTIONS)
    // Idea bar labels「开始制作」as use_idea; quiet brief has no start CTA.
    sameIntent('use_idea', '开始制作', IDEA_ACTIONS)
    assert.equal(
      matchCreateImIntent('开始制作', IDEA_ACTIONS)?.actionId,
      'use_idea',
    )
    assert.equal(
      matchCreateImIntent('开始制作', BRIEF_ACTIONS)?.intent,
      'start_making',
    )
    assert.equal(parseCreateImActionId('use_direction').intent, 'use_direction')
    assert.notEqual(parseCreateImActionId('use_direction').intent, 'use_idea')
    sameIntent('other', '其他', CATEGORY_ACTIONS)
    sameIntent('use_idea', '就用这个', IDEA_ACTIONS)
    sameIntent('use_idea', 'Use this idea', IDEA_ACTIONS)
    sameIntent('use_idea', '用第一张', IDEA_ACTIONS)
    sameIntent('use_idea', '就用最新这个', IDEA_ACTIONS)
    sameIntent('use_idea', 'use the latest', IDEA_ACTIONS)
    sameIntent('fork_idea', '去新对话里创建', IDEA_ACTIONS)
    sameIntent('fork_idea', 'Create in a new chat', IDEA_ACTIONS)
    sameIntent('fork_idea', '另做一款', IDEA_ACTIONS)
    sameIntent('idea_scope', '选题', IDEA_ACTIONS)
    sameIntent('idea_scope', 'Scope', IDEA_ACTIONS)
  })

  it('does not write custom text for 其他', () => {
    const resolved = matchCreateImIntent('其他', CATEGORY_ACTIONS)
    assert.ok(resolved)
    assert.equal(resolved.intent, 'other')
    assert.equal(resolved.categoryId, 'custom')
    assert.equal(resolved.prefValue, undefined)
    assert.doesNotMatch(JSON.stringify(resolved), /customText|needTopic/)
  })

  it('leaves unmatched typed text off the bar, including continue', () => {
    for (const text of [
      '记花销，能加一笔和看合计',
      '继续',
      '接着做',
      'continue',
      '继续做一个天气',
      '来个点子',
      '随便吧',
      '有点累，轻松一点',
    ]) {
      assert.equal(matchCreateImIntent(text, CATEGORY_ACTIONS), null, text)
    }
    assert.equal(matchCreateImIntent('继续', IDEA_ACTIONS), null)
    assert.equal(matchCreateImIntent('继续', BRIEF_ACTIONS), null)
    assert.equal(matchCreateImIntent('出个点子', CATEGORY_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('丢弃', CATEGORY_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('再出一批', CATEGORY_ACTIONS)?.intent, 'lucky')
    {
      const inspire = [
        { id: 'lucky', label: '丢弃' },
        { id: 'keep_idea', label: '收藏' },
        { id: 'use_idea', label: '执行' },
        { id: 'open_kit', label: '配套' },
        { id: 'open_keeps', label: '收藏列表' },
      ]
      assert.equal(matchCreateImIntent('丢弃', inspire)?.actionId, 'lucky')
      assert.equal(matchCreateImIntent('收藏', inspire)?.actionId, 'keep_idea')
      assert.equal(matchCreateImIntent('执行', inspire)?.actionId, 'use_idea')
      assert.equal(matchCreateImIntent('配套', inspire)?.actionId, 'open_kit')
      assert.equal(matchCreateImIntent('收藏列表', inspire)?.actionId, 'open_keeps')
      assert.notEqual(matchCreateImIntent('收藏', inspire)?.intent, 'use_idea')
    }
    assert.equal(matchCreateImIntent('帮我想一个', CATEGORY_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('换个角度', IDEA_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('再大胆一点', IDEA_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('Get an idea', CATEGORY_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('Suggest an idea', CATEGORY_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('Another angle', IDEA_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('Something bolder', IDEA_ACTIONS)?.intent, 'lucky')
    assert.equal(matchCreateImIntent('继续', CATEGORY_ACTIONS), null)
    assert.equal(matchCreateImIntent('continue', CATEGORY_ACTIONS), null)
    assert.equal(parseIntentJson('{"id":"lucky"}'), 'lucky')
  })

  it('maps typed 方块世界 to the games topic chip', () => {
    const zh = createImBarActions('topic', {
      ...LABELS,
      topics: [{ id: 'topic:voxel-world', label: '方块世界' }],
    })
    const matched = matchCreateImIntent('方块世界', zh)
    assert.equal(matched?.intent, 'pick_topic')
    assert.equal(matched?.topicId, 'voxel-world')
    const en = createImBarActions('topic', {
      ...LABELS,
      topics: [{ id: 'topic:voxel-world', label: 'Voxel' }],
    })
    assert.equal(matchCreateImIntent('Voxel', en)?.topicId, 'voxel-world')
  })

  it('does not send typed create-im text through a sidecar intent model', () => {
    const src = readFileSync(new URL('./createImIntent.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /sidecarClassifyEnum/)
    assert.doesNotMatch(src, /isContinueIntent/)
    assert.doesNotMatch(src, /loadSettings/)
    assert.doesNotMatch(src, /chatCompletions/)
    assert.doesNotMatch(src, /shouldClassifyCreateImIntent/)
  })
})

describe('create-im button routing and chrome', () => {
  it('opens the idea panel on lucky instead of firing immediately', () => {
    const view = readStudioViewSource()
    assert.doesNotMatch(view, /requestCreateIdea/)
    assert.match(view, /ideaBusy/)
    assert.match(view, /resolved\.intent === 'lucky'/)
    const luckyAt = view.indexOf("resolved.intent === 'lucky'")
    // use_idea (with adoptSeed) follows lucky; do not slice past it.
    const luckyEnd = view.indexOf("resolved.intent === 'use_idea'", luckyAt)
    const luckyBlock = view.slice(luckyAt, luckyEnd)
    assert.match(luckyBlock, /hasCompletedIdeaCard\(/)
    assert.match(luckyBlock, /luckyTap === 'open'/)
    assert.match(luckyBlock, /openIdeaScope\(\)/)
    assert.match(luckyBlock, /luckyTap === 'idle'/)
    assert.match(luckyBlock, /requireSessionActions\(pluginHost\)\.startIdea\(/)
    assert.match(luckyBlock, /flushScopeChoices\(/)
    // Inspire lucky paints preview only; process/chat lucky still appends transcript.
    assert.match(luckyBlock, /previewOnly:\s*true/)
    assert.match(luckyBlock, /ideaScopeOpenRef\.current/)
    assert.doesNotMatch(luckyBlock, /adoptSeed/)
    assert.doesNotMatch(luckyBlock, /autoMake:\s*true/)
    assert.doesNotMatch(luckyBlock, /commitChoiceTurns/)
    assert.doesNotMatch(luckyBlock, /commitPrefsTurns/)
    assert.doesNotMatch(luckyBlock, /setIdeaScopeOpen\(false\)/)
    assert.doesNotMatch(luckyBlock, /asIdea:\s*true/)
    assert.doesNotMatch(luckyBlock, /void send\(\{\s*text\s*\}\)/)
    assert.doesNotMatch(luckyBlock, /wrapCustomGoal/)
    const startCreateAt = view.indexOf("effectiveActionId === 'start_create'")
    const startCreateEnd = view.indexOf(
      "resolved.actionId === 'push_ideas'",
      startCreateAt,
    )
    const startCreateBlock = view.slice(startCreateAt, startCreateEnd)
    // Quiet start_create: adopt session idea, or ask for one from notes — no auto-make from scope.
    assert.match(startCreateBlock, /listAdoptableIdeaCards\(/)
    assert.match(startCreateBlock, /requireSessionActions\(pluginHost\)\.confirmPlan\(\{ ideaContent:/)
    assert.match(startCreateBlock, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.match(startCreateBlock, /runNextIdeaSpot\(\)/)
    assert.match(
      startCreateBlock,
      /createPage === 'idea'[\s\S]*?runNextIdeaSpot\(\)[\s\S]*?startIdea\(notesOnly\)/,
    )
    assert.doesNotMatch(
      startCreateBlock,
      /startCreateIdea\(seed, undefined, \{ autoMake: true, adoptSeed \}\)/,
    )
    assert.doesNotMatch(startCreateBlock, /themeStartMixIdeaSeed\(/)
    assert.match(view, /shouldConfirmPlanOnStartMaking\(/)
    assert.match(view, /effectiveActionId/)
    assert.match(view, /resolveCreateImFootCommands\(/)
    const useAt = view.indexOf("resolved.intent === 'use_idea'")
    const closeAt = view.indexOf(
      'if (shouldCloseIdeaScopeOnIntent(resolved.intent))',
      useAt,
    )
    const startMakingAt = view.indexOf(
      "resolved.intent === 'start_making'",
      useAt,
    )
    const forkAt = view.indexOf("resolved.intent === 'fork_idea'", useAt)
    // Board adopt must run before scope-close flips ideaScopeOpenRef / page.
    assert.ok(useAt >= 0 && closeAt > useAt)
    assert.ok(startMakingAt > closeAt)
    assert.ok(forkAt > startMakingAt)
    const useBlock = view.slice(useAt, closeAt)
    const startMakingBlock = view.slice(startMakingAt, forkAt)
    // start_making only confirms plan — use_idea is handled earlier.
    assert.match(startMakingBlock, /requireSessionActions\(pluginHost\)\.confirmPlan\(\)/)
    assert.doesNotMatch(startMakingBlock, /confirmCreateBrief\(/)
    assert.doesNotMatch(startMakingBlock, /startCreateIdea\(/)
    assert.match(view, /hasUsableCreatePlan\(appRef\.current\.createPlan\)/)
    assert.match(useBlock, /inspirePickRef/)
    assert.match(useBlock, /inspireBoardCardsRef/)
    assert.match(useBlock, /mixIdeaCardText\(/)
    assert.doesNotMatch(useBlock, /themeStartMixIdeaSeed\(/)
    assert.doesNotMatch(useBlock, /inspireIdeaListRef/)
    assert.doesNotMatch(useBlock, /preview:/)
    // Adopt keys off board pick, not the (soon-cleared) scope-open flag.
    assert.doesNotMatch(useBlock, /if \(ideaScopeOpenRef\.current\)/)
    assert.match(
      useBlock,
      /requireSessionActions\(pluginHost\)\.startIdea\(seed, brief \|\| undefined, \{\s*autoMake:\s*true,\s*adoptSeed:\s*true,/,
    )
    // Adopt requires an explicit board selection — no list/mix fallback.
    assert.match(useBlock, /resolveUseIdeaMessage\(/)
    assert.match(useBlock, /Selection present but card missing/)
    // Cross-mode: clear selection when starting 想一个 / 推一批.
    assert.match(view, /clearInspireSelection\(\)/)
    assert.match(view, /hasInspirePreview:\s*hasInspireSelection/)
    assert.match(view, /hasIdeaCard:\s*hasAdoptableIdea/)
    assert.match(view, /listAdoptableIdeaCards/)
    assert.match(useBlock, /selectedCreateMsgIdRef/)
    assert.doesNotMatch(useBlock, /flushScopeChoices\(/)
    assert.match(useBlock, /requireSessionActions\(pluginHost\)\.confirmPlan\(\{ ideaContent: idea\.content \}\)/)
    assert.match(
      readFileSync(new URL('./createImIntent.ts', import.meta.url), 'utf8'),
      /if \(id === 'use_direction'\) return 'use_direction'/,
    )
    assert.doesNotMatch(
      readFileSync(new URL('./createImIntent.ts', import.meta.url), 'utf8'),
      /if \(id === 'use_direction'\) return 'use_idea'/,
    )
    assert.doesNotMatch(useBlock, /planUseIdeaSend\(/)
    assert.doesNotMatch(useBlock, /createChoiceMessage\(/)
    assert.doesNotMatch(useBlock, /void send\(\{\s*text:\s*idea\.content/)
    assert.match(view, /hasCompletedIdeaCard\(app\.messages\)/)
    assert.match(view, /luckyAgainI18nKey\(/)
    assert.match(view, /collectPriorIdeaExclusions\(/)
    assert.match(view, /ideaLuckyResetAt/)
    assert.match(view, /rememberIdeaLuckyScope/)
    assert.match(view, /shouldOpenCreateProcessOnIdea/)
    assert.match(view, /shouldResetIdeaLuckyFreshness/)
    assert.match(view, /luckyAgain:\s*tr\('studio\.createIm\.luckyAgain'\)/)
    assert.doesNotMatch(view, /const hasIdeaCard = app\.messages\.some/)
    assert.match(view, /matchCreateImIntent\(/)
    assert.doesNotMatch(view, /classifyCreateImIntent\(/)
    assert.match(view, /sendCreateComposer/)
    const sendScope = view.slice(
      view.indexOf('const kickRequestIdea'),
      view.indexOf('const sendCreateNextStep'),
    )
    const sendComposer = view.slice(
      view.indexOf('const sendCreateComposer'),
      view.indexOf('const sendCreateNextStep'),
    )
    assert.doesNotMatch(sendComposer, /isCreatePlanChatConfirmAsk/)
    assert.match(sendComposer, /listedIdeaCapabilities\(\)\.map/)
    assert.match(sendComposer, /ideaActionCatalog\.flatMap/)
    assert.match(sendComposer, /shouldMatchCreateImIntentOnSend/)
    assert.match(sendComposer, /resolveUseIdeaFromComposer\(/)
    assert.match(sendComposer, /looksLikeAdoptIdeaText\(/)
    assert.match(sendComposer, /matched\?\.intent === 'use_idea'/)
    // Typed brief → conversation idea card on process; does not open idea scope.
    assert.match(sendScope, /runRequestIdeaFromComposer/)
    assert.match(sendComposer, /kickRequestIdea\(/)
    assert.match(sendScope, /setCreatePage\('process'\)/)
    assert.doesNotMatch(sendComposer, /openIdeaScope\(\{ preserve: true \}\)/)
    assert.doesNotMatch(sendComposer, /runNextIdeaSpot\(\)/)
    assert.match(
      sendComposer,
      /createPage === 'idea' &&\s*!ideaScopeOpenRef\.current/,
    )
    // Notes mode on the idea brief still asks for an idea — not restore draft and bail.
    assert.match(
      sendComposer,
      /createComposerModeRef\.current === 'notes'[\s\S]*?kickRequestIdea\(notes\)/,
    )
    assert.doesNotMatch(
      sendComposer,
      /setDraft\(notes\)\s*\n\s*composerDraftRef\.current = notes\s*\n\s*return/,
    )
    // Non-idea notes: leave notes mode then fall through so process chat still sends.
    assert.match(
      sendComposer,
      /if \(!notes && draftImages\.length === 0\) return/,
    )
    assert.doesNotMatch(sendComposer, /actionId: 'start_create'/)
    assert.match(sendComposer, /matched\?\.intent === 'start_making'/)
    assert.doesNotMatch(sendComposer, /isCreateExecuting\(appRef\.current\.createPlan\)/)
    assert.doesNotMatch(sendComposer, /isCreatePlanChatConfirmIntent\(draft\)/)
    assert.doesNotMatch(sendComposer, /offerCreatePlanChatConfirm\(\)/)
    const paintAt = sendComposer.indexOf('paintStudioUserChat(')
    const waitAt = sendComposer.indexOf('await waitAfterPaint()')
    const matchAt = sendComposer.indexOf('matchCreateImIntent(')
    assert.ok(paintAt >= 0 && waitAt > paintAt && matchAt > waitAt)
    assert.match(sendComposer, /dropLastMatchingUserChat\(/)
    assert.match(sendComposer, /skipUserMessage:\s*true/)
    assert.match(sendComposer, /iterateSteerInput\(\)/)
    assert.match(view, /formatCreatePlanQuoteUserText\(quoted, composer, locale\)/)
    assert.match(view, /createPlanQuoteRef\.current/)
    assert.match(sendComposer, /composerDraftRef\.current/)
    assert.match(sendComposer, /shouldMatchCreateImIntentOnSend/)
    // Modify composer must not auto-prefix remembered prefs / scope.
    assert.doesNotMatch(sendComposer, /formatIterateSteer/)
    assert.match(sendComposer, /iterateScopeRef\.current/)
    assert.doesNotMatch(sendComposer, /不要另出一条点子/)
    assert.match(view, /studio.createIm.iterateScope/)
    assert.match(view, /studio.createIm.iterateConfirm/)
    assert.match(view, /studio.createIm.cancelInput/)
    assert.match(view, /resolveCreateImFootCommands\(/)
    assert.doesNotMatch(view, /iteratePanelCommands/)
    assert.doesNotMatch(view, /iterateFootCommands/)
    assert.doesNotMatch(view, /iterateScope\s*\?\s*\[iterateScopeOpener\]/)
    const commandsSrc = readFileSync(
      new URL('./createImCommands.ts', import.meta.url),
      'utf8',
    )
    const footConfirm = readFileSync(
      new URL('./createFootConfirm.ts', import.meta.url),
      'utf8',
    )
    assert.match(footConfirm, /'open_input'/)
    assert.match(footConfirm, /'cancel_input'/)
    assert.doesNotMatch(commandsSrc, /'open_input'/)
    assert.doesNotMatch(commandsSrc, /'cancel_input'/)
    assert.match(commandsSrc, /'iterate_confirm'/)
    const confirmAt = view.indexOf("resolved.actionId === 'iterate_confirm'")
    const confirmEnd = view.indexOf("resolved.intent === 'lucky'", confirmAt)
    assert.ok(confirmAt > 0 && confirmEnd > confirmAt)
    const confirmBlock = view.slice(confirmAt, confirmEnd)
    assert.match(confirmBlock, /if \(!iterateScopeRef\.current\)/)
    assert.match(confirmBlock, /formatIterateSteer\(iterateSteerInput\(\)\)/)
    assert.match(view, /formatCreatePlanQuoteUserText\(quoted, composer, locale\)/)
    assert.match(confirmBlock, /if \(!text\) return/)
    assert.match(confirmBlock, /void send\(\{ text \}\)/)
    assert.doesNotMatch(confirmBlock, /startCreateIdea/)
    assert.match(view, /iterateScopeConfirmBody/)
    assert.match(view, /const showIdeaScopeBar = ideaScopeOpen/)
    assert.doesNotMatch(view, /showIdeaScopeBar = ideaScopeOpen \|\| iterateScope/)
    assert.match(view, /setIdeaScopeTab\('capability'\)/)
    assert.match(view, /actionId === 'open_input'/)
    assert.match(view, /actionId === 'cancel_input'/)
    assert.doesNotMatch(
      sendComposer,
      /formatCreatePlanQuoteUserText\(createPlanQuote,/,
    )
    assert.doesNotMatch(
      sendComposer,
      /formatCreatePlanQuoteUserText\(quoted, draft,/,
    )
    assert.match(view, /writeCreatePlanQuoteRef\(createPlanQuoteRef/)
    assert.match(view, /serializeCreatePlanQuotePayload/)
    assert.doesNotMatch(view, /payload: \{ label: next\.label \}/)
    assert.match(view, /getCreatePrefHints/)
    assert.match(view, /getCreateActionHints/)
    assert.match(view, /draftPatchFromCreatePlan/)
    assert.match(view, /data-kind=\{kind\}/)
    assert.match(view, /isCreateImCommandEnabled\(/)
    assert.match(view, /disabled=\{!commandEnabled\}/)
    assert.match(
      readFileSync(new URL('./createImCommands.ts', import.meta.url), 'utf8'),
      /id === 'start_create'[\s\S]*?hasIdeaCard/,
    )
    assert.match(
      readFileSync(new URL('./createImCommands.ts', import.meta.url), 'utf8'),
      /labels\.startMaking/,
    )
    assert.doesNotMatch(view, /is-prompt/)
    assert.match(view, /kind === 'command' \? 'primary'/)
    assert.match(
      readFileSync(new URL('./createImCommands.ts', import.meta.url), 'utf8'),
      /return 'command'/,
    )
    assert.doesNotMatch(view, /发给助手/)
    assert.doesNotMatch(view, /立即执行/)
    assert.doesNotMatch(view, /系统命令/)
    assert.doesNotMatch(view, /提示片/)
    assert.match(view, /resolved\.intent === 'pick_category'/)
    assert.match(view, /patchCreateDraft/)
    const pickAt = view.indexOf("resolved.intent === 'pick_category'")
    const nextIntent = view.indexOf("resolved.intent === 'pick_topic'", pickAt)
    const pickTopicAt = view.indexOf("resolved.intent === 'pick_topic'")
    const pickPrefAt = view.indexOf("resolved.intent === 'pick_pref'")
    const pickCapAt = view.indexOf("resolved.intent === 'pick_capability'")
    const pickActionAt = view.indexOf("resolved.intent === 'pick_action'")
    const extraAt = view.indexOf("resolved.actionId === 'extra_notes'")
    assert.ok(pickActionAt > pickCapAt && pickActionAt < extraAt)
    assert.match(view.slice(pickCapAt, extraAt), /applyCapabilityScopePick\(/)
    assert.match(view.slice(pickActionAt, extraAt), /applyInvokeActionPick\(/)
    assert.match(view.slice(pickActionAt, extraAt), /persistDraftActionFlags\(/)
    assert.match(view, /listVisiblePlanActionScope\(/)
    assert.match(view, /scopeActions=\{listVisiblePlanActionScope/)
    assert.match(
      view.slice(pickCapAt, extraAt),
      /\(ideaScopeOpenRef\.current \|\| iterateScopeRef\.current\) &&\s+ideaScopeMultiRef\.current/,
    )
    assert.doesNotMatch(
      view.slice(pickCapAt, extraAt),
      /applyCapabilityPick\(/,
    )
    assert.match(view, /resolved\.actionId === 'idea_scope'/)
    assert.match(view, /resolved\.intent === 'reselect_scope'/)
    const clearAt = view.indexOf('const clearIdeaScopePick')
    const sendComposerAt = view.indexOf('const sendCreateComposer')
    assert.doesNotMatch(view.slice(pickAt, nextIntent), /\bsend\(/)
    assert.doesNotMatch(view.slice(pickAt, nextIntent), /commitChoiceTurns/)
    assert.doesNotMatch(view.slice(pickAt, nextIntent), /flushScopeChoices/)
    assert.doesNotMatch(view.slice(pickTopicAt, pickPrefAt), /commitChoiceTurns/)
    assert.doesNotMatch(view.slice(pickPrefAt, view.indexOf("resolved.intent === 'other'")), /commitPrefsTurns/)
    assert.doesNotMatch(view.slice(pickCapAt, extraAt), /commitChoiceTurns/)
    assert.doesNotMatch(view.slice(clearAt, sendComposerAt), /commitChoiceTurns/)
    assert.doesNotMatch(view.slice(clearAt, sendComposerAt), /commitPrefsTurns/)
  })

  it('paints an idea placeholder before generate and clears busy before fail hints', () => {
    const run = readFileSync(
      new URL('../../light-app/createSession.ts', import.meta.url),
      'utf8',
    )
    const hook = readStudioAgentRunSource()
    const startAt = run.indexOf('export async function startCreateIdea')
    const runAt = run.indexOf('async function runCreateIdea', startAt)
    const endAt = run.indexOf('export function confirmCreatePlan', startAt)
    const startBlock = run.slice(startAt, runAt)
    const block = run.slice(startAt, endAt)
    assert.match(startBlock, /queueMicrotask\(kick\)/)
    assert.doesNotMatch(startBlock, /requestAnimationFrame/)
    // Flush putApp can hang; abandon the chain and paint the idea card sync.
    assert.match(block, /persistChain\.current = Promise\.resolve\(\)/)
    assert.doesNotMatch(block, /await h\.persistChain\.current\.catch/)
    assert.match(block, /previewOnly/)
    assert.match(block, /setInspireIdeaPreview/)
    assert.doesNotMatch(block, /sparkDirectionPicks/)
    assert.doesNotMatch(block, /generateCreateIdea\(/)
    assert.match(block, /generateIdeaFromRequest\(/)
    assert.match(run, /getInspireBoardExclusions/)
    assert.match(run, /function abortCreateIdea/)
    assert.match(
      readStudioViewSource(),
      /requireSessionActions\(pluginHost\)\.abortIdea\(\)/,
    )
    // Session path still paints placeholder; inspire previewOnly skips messages.
    assert.match(block, /if \(!previewOnly\)/)
    assert.match(block, /buildIdeaPlaceholderCard\(/)
    assert.match(block, /appendMessageToApp\(\s*next,\s*placeholder\)/)
    assert.doesNotMatch(block, /await h\.appendTranscript\(placeholder\)/)
    // Inspire appends; do not clear the board list when a new 想一个 starts.
    assert.doesNotMatch(block, /setInspireIdeaPreview\?\.\(null\)/)
    assert.match(block, /waitAfterPaint\(/)
    assert.match(block, /replaceTranscript\(/)
    assert.doesNotMatch(block, /await h\.appendTranscript\(\s*createImResult\('idea'/)
    assert.match(block, /setIdeaBusy\(false\)/)
    assert.match(hook, /invokeActionKeys: draft\?\.invokeActionKeys/)
    assert.match(block, /opts\?\.adoptSeed === true/)
    assert.match(block, /adoptMakeChoiceContent/)
    assert.match(block, /adoptAndMake/)
    assert.match(block, /kickAdoptMake/)
    assert.match(block, /skipConfirmTranscript:\s*true/)
    assert.match(block, /hostMake:\s*autoStart/)
    // Inspire adopt+make: one user bubble with body, then host-make (no idea card /「开始做」).
    assert.match(
      block,
      /confirmCreatePlan\(rt,\s*\{\s*ideaContent:\s*kickAdoptMake/,
    )
    // Mix-card start must not generate a new idea when adoptSeed is set.
    const adoptAt = block.indexOf("opts?.adoptSeed === true")
    assert.ok(adoptAt >= 0)
    const generateAt = block.indexOf('generateIdeaFromRequest(', adoptAt)
    assert.ok(generateAt > adoptAt)
    assert.match(
      block.slice(adoptAt, generateAt),
      /replaceTranscript|setInspireIdeaPreview|kickAdoptMake/,
    )
    assert.match(block.slice(adoptAt, generateAt), /else \{/)
    assert.match(block.slice(generateAt), /buildRequestIdeaMessage\(/)
    // Pure chat / asIdea / lucky call startCreateIdea without adoptSeed → still generate.
    assert.match(hook, /requireSessionActions\(host\.pluginHost\)\.startIdea\(display, typedDraftSnap\)/)
    assert.doesNotMatch(
      hook,
      /startIdea\(display, typedDraftSnap,\s*\{[^}]*adoptSeed:\s*true/,
    )
    // Dialogue suggest_idea posts an idea card with the open-idea action.
    assert.match(
      hook,
      /toolName === 'suggest_idea'[\s\S]{0,900}?appendTranscript\(\s*buildRequestIdeaMessage\(/,
    )
    const busyAt = block.lastIndexOf('setIdeaBusy(false)')
    const hintAt = block.indexOf('failHint', busyAt)
    assert.ok(hintAt > busyAt)
    const autoMakeAt = block.indexOf('confirmCreatePlan(', hintAt)
    assert.ok(autoMakeAt > hintAt)
    const narrative = readFileSync(
      new URL('../agent/toolNarrative.ts', import.meta.url),
      'utf8',
    )
    assert.match(narrative, /studio\.tool\.start\.suggestIdea/)
  })

  it('keeps create-im ask chips on the shared bar, not inside the bubble', () => {
    const transcript = readFileSync(
      new URL('../../views/studio/StudioImTranscript.tsx', import.meta.url),
      'utf8',
    )
    assert.match(transcript, /m\.kind === 'ask' \|\|/)
    assert.match(transcript, /StudioMessageActionRow/)
  })

  it('paints idea commands as primary, not dashed prompt chips', () => {
    const css = readStudioCss()
    const promptRule = css.match(
      /\.studio-create-im-actions \.btn\.is-prompt[\s\S]*?\{[^}]+\}/,
    )
    assert.equal(promptRule, null)
    assert.doesNotMatch(css, /\.btn\.is-prompt/)
    assert.doesNotMatch(
      css,
      /\.studio-create-im-actions[\s\S]{0,80}border-style:\s*dashed/,
    )
    assert.doesNotMatch(
      css,
      /\.studio-ask-options[\s\S]{0,80}border-style:\s*dashed/,
    )
    assert.doesNotMatch(css, /发给助手/)
    assert.doesNotMatch(css, /立即执行/)
    const ask = readFileSync(
      new URL('../../views/studio/StudioAskHud.tsx', import.meta.url),
      'utf8',
    )
    assert.match(ask, /data-kind=\{chip\.id === 'accept' \? 'command' : 'form'\}/)
    assert.doesNotMatch(ask, /is-prompt/)
  })
})

describe('replayNoToolsPhase', () => {
  it('splits intent / idea / brief instead of treating every no-tools call as brief', () => {
    assert.equal(
      replayNoToolsPhase([{ role: 'system', content: CREATE_IM_INTENT_SYSTEM }]),
      'intent',
    )
    assert.equal(
      replayNoToolsPhase([{ role: 'system', content: CREATE_IDEA_SYSTEM }]),
      'idea',
    )
    assert.equal(
      replayNoToolsPhase([{ role: 'system', content: CREATE_IDEA_SYSTEM_EN }]),
      'idea',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: MINICPM_CREATE_IDEA_SYSTEM_EN },
      ]),
      'idea',
    )
    assert.equal(
      replayNoToolsPhase([{ role: 'system', content: '对照后开始制作' }]),
      'brief',
    )
  })

  it('routes brainstorm keyword / mix / rewrite system prompts', () => {
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_KEYWORD_SYSTEM },
      ]),
      'brainstorm',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_MIX_IDEA_SYSTEM },
      ]),
      'brainstorm_mix',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_IDEA_REWRITE_SYSTEM },
      ]),
      'brainstorm_rewrite',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_KEYWORD_SYSTEM_EN },
      ]),
      'brainstorm',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_MIX_IDEA_SYSTEM_EN },
      ]),
      'brainstorm_mix',
    )
    assert.equal(
      replayNoToolsPhase([
        { role: 'system', content: BRAINSTORM_IDEA_REWRITE_SYSTEM_EN },
      ]),
      'brainstorm_rewrite',
    )
  })
})
