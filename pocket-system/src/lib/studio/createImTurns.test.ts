import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LUCKY_AGAIN_I18N_KEYS } from '../createGuide/generateIdea.ts'
import { studioEn } from '../i18n/locales/en/studio.ts'
import { studioZh } from '../i18n/locales/zh-CN/studio.ts'
import {
  buildBriefCardText,
  buildIdeaCardText,
  createChoiceMessage,
  applyPrefsChoiceWrite,
  formatPrefsDeltaLine,
  formatPrefsSnapshotChips,
  planPrefsChoiceWrite,
  planUseIdeaSend,
  planChoiceSnapshotWrite,
  planScopeSnapshotWrite,
  resolveUseIdeaMessage,
  resolveUseIdeaFromComposer,
  looksLikeAdoptIdeaText,
  isUseIdeaTranscript,
  hasIdeaAdoptAfter,
  titleFromUseIdeaTranscript,
  formatUseIdeaWithBodyTranscript,
  adoptMakeChoiceContent,
  rememberTypedCreateBrief,
  recallTypedCreateBrief,
  retargetTypedCreateBrief,
  shouldKeepTypedCreateBrief,
  briefFollowUpsDetail,
  categoryPickUserLabel,
  createImCascadeParentLabel,
  createImHint,
  resolveCreateImCategoryCascade,
  createImOpUser,
  createImResult,
  resolveCategoryPick,
  hasCreateConversationProgress,
  hasUserChatTurns,
  shouldAppendCreateHint,
  collectIdeaUserNotes,
  collectPriorIdeaExclusions,
  ideaLuckyScopeKey,
  shouldResetIdeaLuckyFreshness,
  isIdeaHistorySkipLabel,
  ideaGoalFromCard,
  ideaOpinionContent,
  ideaTitleFromCard,
  uniqueIdeaFollowUpChat,
  ideaCardPostedAfterLastUser,
  isIdeaCardPlaceholder,
  isCompletedIdeaCard,
  hasCompletedIdeaCard,
  ideaPlaceholderTitle,
  paintIdeaPlaceholder,
  paintStudioUserChat,
  dropLastMatchingUserChat,
  shouldPaintStudioSendUserChat,
  paintStudioPlanChoice,
  dropIdeaPlaceholder,
  isCreateImActionTarget,
  parseBriefFollowUps,
  shouldAppendUserChat,
  shouldSeedCreateCategoryAsk,
  canFireLucky,
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
  shouldShowCreateLuckyLanding,
  shouldShowChatInspireEntry,
  shouldHideCreateIdeaBar,
  shouldShowCreateImActionBar,
  shouldMatchCreateImIntentOnSend,
  resolveLuckyTap,
  shouldClearIdeaScopeOnDraft,
  shouldCloseIdeaScopeAfterIdea,
  shouldCloseIdeaScopeOnIntent,
  shouldRecordScopePick,
  toggleSelectedId,
  applyScopePick,
  collapseScopeSelection,
  collapseIdeaScopeSelection,
  pruneTopicIdsForCategories,
} from './createImTurns.ts'

describe('createImTurns', () => {
  it('uses typed opinion or the empty-label operation', () => {
    assert.equal(ideaOpinionContent('  只要提醒  ', '出个点子'), '只要提醒')
    assert.equal(ideaOpinionContent('   ', '出个点子'), '出个点子')
  })

  it('only treats assistant result bubbles as action-bar targets', () => {
    const idea = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    const user = createImOpUser('idea', '出个点子')
    const prefs = createImResult('prefs', '浅色 · 简洁')
    const brief = createImResult('brief', '做轻应用：喝水。\n大约 2–4 分钟')
    assert.equal(isCreateImActionTarget(idea, 'idea'), true)
    assert.equal(isCreateImActionTarget(user, 'idea'), false)
    assert.equal(isCreateImActionTarget(prefs, 'prefs'), true)
    assert.equal(isCreateImActionTarget(user, 'prefs'), false)
    assert.equal(isCreateImActionTarget(brief, 'brief'), true)
    assert.equal(
      isCreateImActionTarget(createImOpUser('brief', '开始制作'), 'brief'),
      false,
    )
  })

  it('treats user create-IM turns as discussion progress, not first-send chat', () => {
    assert.equal(hasCreateConversationProgress([]), false)
    assert.equal(
      hasCreateConversationProgress([createImResult('category', '想做什么')]),
      false,
    )
    assert.equal(
      hasCreateConversationProgress([createImHint('先选一个方向')]),
      false,
    )
    assert.equal(
      hasCreateConversationProgress([createImOpUser('category', '财经 · 收支')]),
      true,
    )
    assert.equal(
      hasCreateConversationProgress([createImOpUser('prefs', '选偏好')]),
      true,
    )
    assert.equal(
      hasCreateConversationProgress([createImOpUser('idea', '出个点子')]),
      true,
    )
    assert.equal(
      hasCreateConversationProgress([createImOpUser('brief', '开始制作')]),
      true,
    )
    assert.equal(
      hasCreateConversationProgress([
        {
          role: 'user',
          kind: 'chat',
        },
      ]),
      true,
    )
    assert.equal(hasUserChatTurns([createImOpUser('category', '财经 · 收支')]), false)
    assert.equal(
      hasUserChatTurns([
        createChoiceMessage({
          source: 'prefs',
          content: '浅色 简洁',
          snapshot: [
            { id: 'surface', label: '浅色' },
            { id: 'motion', label: '轻量' },
          ],
        }),
      ]),
      false,
    )
    assert.equal(
      hasCreateConversationProgress([
        createChoiceMessage({ source: 'category', content: '财经 · 收支' }),
      ]),
      true,
    )
  })

  it('counts only user chat turns for first-create gates', () => {
    assert.equal(hasUserChatTurns([]), false)
    assert.equal(
      hasUserChatTurns([createImOpUser('idea', '出个点子')]),
      false,
    )
    assert.equal(
      hasUserChatTurns([createImOpUser('prefs', '选偏好')]),
      false,
    )
    assert.equal(
      hasUserChatTurns([createImOpUser('brief', '开始制作')]),
      false,
    )
    assert.equal(
      hasUserChatTurns([
        createImOpUser('idea', '出个点子'),
        {
          id: 'u',
          role: 'user',
          content: '做个提醒',
          createdAt: 1,
          kind: 'chat',
        },
      ]),
      true,
    )
    assert.equal(
      hasUserChatTurns([{ role: 'user' }]),
      true,
    )
  })

  it('skips a duplicate user chat with the same body', () => {
    const messages = [
      {
        id: 'u',
        role: 'user' as const,
        content: '做个喝水提醒',
        createdAt: 1,
        kind: 'chat' as const,
      },
    ]
    assert.equal(shouldAppendUserChat(messages, '做个喝水提醒'), false)
    assert.equal(shouldAppendUserChat(messages, '换一句'), true)
    assert.equal(shouldAppendUserChat([], '做个喝水提醒'), true)
  })

  it('paints a follow-up user chat without duplicating the same body', () => {
    const empty = { messages: [] as import('../../types.ts').ChatMessage[] }
    const first = paintStudioUserChat(empty, '按钮改成绿色')
    assert.equal(first.messages.length, 1)
    assert.equal(first.messages[0]?.role, 'user')
    assert.equal(first.messages[0]?.kind, 'chat')
    assert.equal(first.messages[0]?.content, '按钮改成绿色')
    const same = paintStudioUserChat(first, '按钮改成绿色')
    assert.equal(same, first)
    const next = paintStudioUserChat(first, '字再大一点', [
      { id: 'img', mime: 'image/png', dataUrl: 'data:image/png;base64,xx' },
    ])
    assert.equal(next.messages.length, 2)
    assert.equal(next.messages[1]?.content, '字再大一点')
    assert.equal(next.messages[1]?.attachments?.[0]?.id, 'img')
    assert.notEqual(next, first)
  })

  it('upserts a plan-page edit as a user choice without a second card', () => {
    const empty = { messages: [] as import('../../types.ts').ChatMessage[] }
    const first = paintStudioPlanChoice(empty, '记花销\n记一笔')
    assert.equal(first.messages.length, 1)
    assert.equal(first.messages[0]?.role, 'user')
    assert.equal(first.messages[0]?.kind, 'choice')
    assert.equal(first.messages[0]?.choiceSource, 'plan')
    assert.match(first.messages[0]?.content || '', /记一笔/)
    const same = paintStudioPlanChoice(first, '记花销\n记一笔')
    assert.equal(same, first)
    const next = paintStudioPlanChoice(first, '记花销\n按月查看')
    assert.equal(next.messages.length, 1)
    assert.equal(next.messages[0]?.id, first.messages[0]?.id)
    assert.match(next.messages[0]?.content || '', /按月查看/)
  })

  it('paints a send user chat only for agent turns', () => {
    assert.equal(
      shouldPaintStudioSendUserChat({ kind: 'agent' }),
      true,
    )
    assert.equal(
      shouldPaintStudioSendUserChat({ kind: 'ask' }),
      false,
    )
    assert.equal(
      shouldPaintStudioSendUserChat({ kind: 'empty' }),
      false,
    )
    assert.equal(
      shouldPaintStudioSendUserChat({ kind: 'agent', asIdea: true }),
      false,
    )
    assert.equal(
      shouldPaintStudioSendUserChat({ kind: 'agent', skipUserMessage: true }),
      false,
    )
  })

  it('drops only the last matching optimistic user chat', () => {
    const first = paintStudioUserChat({ messages: [] }, '按钮改成绿色')
    const next = paintStudioUserChat(first, '字再大一点')
    const rolled = dropLastMatchingUserChat(next, '字再大一点')
    assert.equal(rolled.messages.length, 1)
    assert.equal(rolled.messages[0]?.content, '按钮改成绿色')
    assert.equal(dropLastMatchingUserChat(next, '别的'), next)
    assert.equal(dropLastMatchingUserChat(first, '按钮改成绿色').messages.length, 0)
  })

  it('paints Studio follow-up user chat before runAgent awaits', () => {
    const run = readStudioAgentRunSource()
    const paintAt = run.indexOf('paintStudioUserChat(')
    const liveAt = run.indexOf('await requestStudioLiveLimitConfirm')
    const chainAt = run.indexOf('await persistChain.current')
    const commitAt = run.indexOf('await commitPendingIfNeeded')
    const keepAt = run.indexOf('await ensureTaskKeepAliveNotificationPermission')
    assert.ok(paintAt >= 0)
    assert.ok(liveAt > paintAt)
    assert.ok(chainAt > paintAt)
    assert.ok(commitAt > paintAt)
    assert.ok(keepAt > paintAt)
    const sendAt = run.indexOf('const send = async')
    const sendEnd = run.indexOf('return { send, persistLiveApp', sendAt)
    const sendSlice = run.slice(sendAt, sendEnd > sendAt ? sendEnd : undefined)
    const sendDraft = sendSlice.indexOf("h.setDraft('')")
    const sendPaint = sendSlice.indexOf('paintStudioUserChat(')
    const sendWait = sendSlice.indexOf('await waitAfterPaint()')
    const sendClassify = sendSlice.indexOf('await classifyBusyBarge')
    const sendRun = sendSlice.indexOf('await runAgent(display')
    const latePaint = sendSlice.lastIndexOf('paintStudioUserChat(')
    const lateDraft = sendSlice.lastIndexOf("h.setDraft('')", latePaint)
    assert.ok(sendDraft >= 0 && sendPaint > sendDraft)
    assert.ok(sendWait > sendPaint)
    assert.ok(sendClassify > sendWait)
    assert.doesNotMatch(sendSlice, /await resolveCreateQuotaRemaining/)
    assert.ok(sendRun > sendClassify)
    assert.ok(latePaint >= sendPaint && sendRun > latePaint && lateDraft >= 0 && lateDraft < latePaint)
    assert.match(sendSlice, /shouldPaintStudioSendUserChat\(/)
    assert.match(sendSlice, /dropLastMatchingUserChat\(/)
    assert.match(sendSlice, /persistLiveApp\(/)
    assert.match(run, /keepCreateExecuteOnApp\(/)
    assert.doesNotMatch(sendSlice, /void send\(next\)/)
    assert.doesNotMatch(sendSlice, /void persist\(/)
    const supplementAt = sendSlice.indexOf("busyAction === 'supplement'")
    const supplementEnd = sendSlice.indexOf("if (busyAction === 'hard_fork')", supplementAt)
    const forkEnd = sendSlice.indexOf("if (busyAction === 'stop' || busyAction === 'redirect')", supplementEnd)
    const redirectSlice = sendSlice.slice(
      sendSlice.indexOf("busyAction === 'stop' || busyAction === 'redirect'"),
      sendSlice.indexOf('const { text, display, attachGuide'),
    )
    assert.ok(supplementAt >= 0 && supplementEnd > supplementAt)
    assert.match(sendSlice.slice(supplementAt, supplementEnd), /persistStudioUserChatTurn\(/)
    assert.match(sendSlice.slice(supplementEnd, forkEnd), /persistStudioUserChatTurn\(/)
    assert.match(redirectSlice, /persistStudioUserChatTurn\(/)
    assert.doesNotMatch(sendSlice, /createSurface/)
    assert.doesNotMatch(
      run.slice(0, paintAt),
      /newMsg\(\s*'user',\s*userContent/,
    )
  })

  it('persists capability hints without feeding chat', () => {
    const hint = createImHint('先下载语音，就能说话', {
      detail: '先下载语音，就能说话',
    })
    assert.equal(hint.kind, 'hint')
    assert.equal(hint.role, 'assistant')
    assert.equal(hint.detail, undefined)
    assert.equal(hasUserChatTurns([hint]), false)
    assert.equal(shouldAppendCreateHint([], '先下载语音，就能说话'), true)
    assert.equal(
      shouldAppendCreateHint(
        [createImHint('先下载语音，就能说话')],
        '先下载语音，就能说话',
      ),
      false,
    )
    assert.equal(shouldAppendCreateHint([hint], ''), false)
    assert.equal(
      shouldAppendCreateHint(
        [{ kind: 'status', content: '先下载语音，就能说话' }],
        '先下载语音，就能说话',
      ),
      false,
    )
  })

  it('nests topic chips under the selected parent category', () => {
    assert.equal(createImCascadeParentLabel('  财经  ', 'Finance'), '财经')
    assert.equal(createImCascadeParentLabel('   ', '财经'), '财经')
    assert.equal(createImCascadeParentLabel('', '工具'), '工具')
    assert.equal(createImCascadeParentLabel('', ''), '')
    assert.deepEqual(
      resolveCreateImCategoryCascade({
        showParent: true,
        topicCount: 0,
        parentLabel: '',
      }),
      { showParent: true, showChild: false, childCategory: null },
    )
    assert.deepEqual(
      resolveCreateImCategoryCascade({
        showParent: true,
        topicCount: 4,
        parentLabel: '财经',
      }),
      { showParent: true, showChild: true, childCategory: '财经' },
    )
    assert.deepEqual(
      resolveCreateImCategoryCascade({
        showParent: true,
        topicCount: 3,
        parentLabel: '工具',
      }),
      { showParent: true, showChild: true, childCategory: '工具' },
    )
    assert.deepEqual(
      resolveCreateImCategoryCascade({
        showParent: true,
        topicCount: 3,
        parentLabel: '  ',
      }),
      { showParent: true, showChild: true, childCategory: null },
    )
  })

  it('commits category picks only when category and topic are both chosen', () => {
    assert.equal(categoryPickUserLabel('财经', '收支'), '财经 · 收支')
    assert.equal(categoryPickUserLabel('其他', '其他'), '其他')
    assert.equal(categoryPickUserLabel('财经', '其他'), '财经 · 其他')
    assert.equal(
      resolveCategoryPick({
        intent: 'pick_category',
        categoryId: 'finance',
      }).commit,
      false,
    )
    assert.equal(
      resolveCategoryPick({
        intent: 'pick_category',
        categoryId: 'custom',
      }).commit,
      true,
    )
    assert.equal(
      resolveCategoryPick({
        intent: 'pick_topic',
        categoryId: 'finance',
        topicId: 'ledger',
        currentCategoryId: 'finance',
      }).commit,
      true,
    )
    assert.equal(
      resolveCategoryPick({
        intent: 'other',
        topicId: 'custom',
        currentCategoryId: 'finance',
      }).commit,
      true,
    )
  })

  it('sends the idea card to the agent and names the title in the transcript', () => {
    const idea = buildIdeaCardText(
      'System Snapshot',
      'Take a one-click snapshot of your device.',
    )
    const planned = planUseIdeaSend({
      ideaContent: idea,
      useIdeaLabel: '就用这个',
    })
    assert.equal(planned.transcript, '就用这个：System Snapshot')
    assert.match(planned.agentText, /用户选定下面这个想法做应用/)
    assert.match(planned.agentText, /System Snapshot/)
    assert.match(planned.agentText, /Take a one-click snapshot of your device/)
    assert.doesNotMatch(planned.transcript, /Take a one-click/)
    assert.notEqual(planned.transcript, '就用这个')
    const en = planUseIdeaSend({
      ideaContent: idea,
      useIdeaLabel: 'Use this idea',
      locale: 'en',
    })
    assert.equal(en.transcript, 'Use this idea: System Snapshot')
    assert.match(en.agentText, /The user chose this idea/)
    assert.equal(isUseIdeaTranscript(planned.transcript), true)
    assert.equal(isUseIdeaTranscript('就用这个'), true)
    assert.equal(isUseIdeaTranscript('出个点子'), false)
    assert.equal(
      isUseIdeaTranscript('就用这个：单任务倒计时\n请先写出任务计划'),
      true,
    )
  })

  it('keeps wrap-up after an idea card and drops the restated title', () => {
    const idea = buildIdeaCardText(
      '呼吸节奏计时',
      '选择舒缓、专注或提神三种节奏。应用用呼吸圈动画和提示音带你跟随吸气、屏息、呼气，时长自动累计，全部在本地运行。',
    )
    const restated = [
      '给你换了一条：',
      '',
      '**呼吸节奏计时** — 选舒缓/专注/提神三种节奏，跟着呼吸圈动画和提示音做吸气、屏息、呼气，时长自动累计。',
      '',
      '还是计时类工具，但比单纯倒计时更有陪伴感。要这条的话说一声，我就按它重写计划；想再换一条也行。',
    ].join('\n')
    const follow = uniqueIdeaFollowUpChat(idea, restated)
    assert.match(follow, /还是计时类工具/)
    assert.match(follow, /想再换一条也行/)
    assert.doesNotMatch(follow, /呼吸节奏计时/)
    assert.doesNotMatch(follow, /给你换了一条/)
    assert.equal(
      uniqueIdeaFollowUpChat(idea, '要这条就说一声，再换也行。'),
      '要这条就说一声，再换也行。',
    )
    assert.equal(uniqueIdeaFollowUpChat(idea, '**呼吸节奏计时**'), '')
    const older = createImResult('idea', idea)
    const user = {
      id: 'u-swap',
      role: 'user' as const,
      content: '换个点子',
      createdAt: 2,
      kind: 'chat' as const,
    }
    const newer = createImResult(
      'idea',
      '呼吸节奏计时\n选择舒缓、专注或提神三种节奏。',
    )
    assert.equal(
      ideaCardPostedAfterLastUser([older, user, newer])?.content,
      newer.content,
    )
    assert.equal(ideaCardPostedAfterLastUser([older, user])?.content, undefined)
  })

  it('resolves a selected earlier idea instead of the latest card', () => {
    const first = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    const later = createImResult('idea', '记账本\n记下每天花销')
    const chat = {
      id: 'u-switch',
      role: 'user' as const,
      content: '换一个',
      createdAt: 2,
      kind: 'chat' as const,
    }
    const rows = [first, chat, later]
    assert.equal(resolveUseIdeaMessage(rows, first.id)?.id, first.id)
    assert.equal(resolveUseIdeaMessage(rows, null)?.id, later.id)
    assert.equal(
      resolveUseIdeaFromComposer(rows, null, '就用这个')?.id,
      later.id,
    )
    assert.equal(
      resolveUseIdeaFromComposer(rows, null, '用第一张做')?.id,
      first.id,
    )
    assert.equal(
      resolveUseIdeaFromComposer(rows, null, '就用最新这个')?.id,
      later.id,
    )
    assert.equal(
      resolveUseIdeaFromComposer(rows, null, '就用喝水提醒做')?.id,
      first.id,
    )
    assert.equal(looksLikeAdoptIdeaText('就用喝水提醒做'), true)
    assert.equal(looksLikeAdoptIdeaText('记一笔花销'), false)
    const adopted = createChoiceMessage({
      source: 'idea',
      content: '就用这个：记账本',
    })
    assert.equal(
      resolveUseIdeaMessage([...rows, adopted], first.id)?.id,
      later.id,
    )
  })

  it('formats inspire adopt+make user bubble with title and body', () => {
    const text = formatUseIdeaWithBodyTranscript(
      '就用这个',
      '等车+点按+限时\n等公交时盯住屏幕上的车灯，灯亮就点按。',
      'zh-CN',
    )
    assert.equal(text, '就用这个：等车+点按+限时\n等公交时盯住屏幕上的车灯，灯亮就点按。')
    assert.equal(
      formatUseIdeaWithBodyTranscript('就用这个', '只有标题', 'zh-CN'),
      '就用这个：只有标题',
    )
  })

  it('counts inspire adoptSeed bubble before the idea card as already adopted', () => {
    assert.equal(titleFromUseIdeaTranscript('就用这个：指尖弹球闯关'), '指尖弹球闯关')
    assert.equal(
      titleFromUseIdeaTranscript('Use this idea: Pinball\nStart making'),
      'Pinball',
    )
    const idea = createImResult(
      'idea',
      '指尖弹球闯关\n在竖屏里用手指滑动弹出小球',
    )
    const adoptBefore = createChoiceMessage({
      source: 'idea',
      content: '就用这个：指尖弹球闯关',
    })
    assert.equal(hasIdeaAdoptAfter([adoptBefore, idea], idea.id), true)
    assert.equal(hasIdeaAdoptAfter([idea, adoptBefore], idea.id), true)
    const otherAdopt = createChoiceMessage({
      source: 'idea',
      content: '就用这个：别的点子',
    })
    assert.equal(hasIdeaAdoptAfter([otherAdopt, idea], idea.id), false)
  })

  it('upserts purpose and capability snapshots like prefs', () => {
    const purpose = planChoiceSnapshotWrite([], {
      source: 'category',
      snapshot: [{ id: 'cat:finance', label: '财经 · 收支', dimLabel: '用途' }],
    })
    assert.equal(purpose.action, 'append')
    if (purpose.action !== 'append') throw new Error('expected append')
    const again = planChoiceSnapshotWrite([purpose.message], {
      source: 'category',
      snapshot: [{ id: 'cat:finance', label: '财经 · 收支', dimLabel: '用途' }],
    })
    assert.equal(again.action, 'skip')
    const caps = planChoiceSnapshotWrite([purpose.message], {
      source: 'capability',
      snapshot: [{ id: 'cap:ocr', label: '文字识别', dimLabel: '能力' }],
    })
    assert.equal(caps.action, 'append')
    assert.equal(planChoiceSnapshotWrite([], { source: 'capability', snapshot: [] }).action, 'skip')
  })

  it('writes purpose, capability, and prefs as one scope card', () => {
    const snapshot = [
      { id: 'cat:finance', label: '财经 · 收支', dimLabel: '用途' },
      { id: 'cap:ocr', label: '文字识别', dimLabel: '能力' },
      { id: 'surface', label: '浅色', dimLabel: '配色' },
    ]
    const first = planScopeSnapshotWrite([], { snapshot })
    assert.equal(first.action, 'append')
    if (first.action !== 'append') throw new Error('expected append')
    assert.equal(first.message.choiceSource, 'scope')
    assert.equal(first.message.choiceSnapshot?.length, 3)
    const idea = createImResult('idea', '记花销\n能加一笔')
    assert.equal(
      planScopeSnapshotWrite([first.message, idea], { snapshot }).action,
      'skip',
    )
    const changed = planScopeSnapshotWrite([first.message, idea], {
      snapshot: [...snapshot, { id: 'motion', label: '轻量', dimLabel: '动效' }],
    })
    assert.equal(changed.action, 'append')
    assert.equal(planScopeSnapshotWrite([], { snapshot: [] }).action, 'skip')
  })

  it('keeps two dims distinct when both labels are 简洁', () => {
    const chips = [
      { id: 'input', label: '简洁', dimLabel: '输入' },
      { id: 'density', label: '简洁', dimLabel: '信息量' },
    ]
    const text = formatPrefsSnapshotChips(chips)
    assert.match(text, /输入：简洁/)
    assert.match(text, /信息量：简洁/)
    assert.notEqual(
      formatPrefsDeltaLine(chips[0]!),
      formatPrefsDeltaLine(chips[1]!),
    )
    const written = planPrefsChoiceWrite([], { snapshot: chips })
    assert.equal(written.action, 'append')
    if (written.action !== 'append') throw new Error('expected append')
    assert.match(written.message.content, /输入：简洁/)
    assert.match(written.message.content, /信息量：简洁/)
  })

  it('upserts consecutive prefs and only appends a delta after other chat', () => {
    const chipsA = [
      { id: 'surface', label: '浅色', dimLabel: '配色' },
      { id: 'motion', label: '轻量', dimLabel: '动效' },
    ]
    const first = planPrefsChoiceWrite([], { snapshot: chipsA })
    assert.equal(first.action, 'append')
    assert.equal(first.message.choiceMode, 'snapshot')
    const hint = createImHint('先选一个方向')
    const upsert = planPrefsChoiceWrite(
      [first.message, hint],
      {
        snapshot: [
          { id: 'surface', label: '深色', dimLabel: '配色' },
          { id: 'motion', label: '轻量', dimLabel: '动效' },
        ],
        delta: { id: 'surface', label: '深色', dimLabel: '配色' },
      },
    )
    assert.equal(upsert.action, 'upsert')
    if (upsert.action === 'upsert') {
      assert.equal(upsert.id, first.message.id)
      assert.equal(upsert.message.content.includes('浅色'), false)
      assert.match(upsert.message.content, /深色/)
      assert.match(upsert.message.content, /轻量/)
    }
    const afterChat = planPrefsChoiceWrite(
      [
        first.message,
        {
          id: 'u',
          role: 'user',
          content: '做个记账',
          createdAt: 1,
          kind: 'chat',
        },
      ],
      {
        snapshot: [
          { id: 'surface', label: '深色', dimLabel: '配色' },
          { id: 'motion', label: '轻量', dimLabel: '动效' },
        ],
        delta: { id: 'surface', label: '深色', dimLabel: '配色' },
      },
    )
    assert.equal(afterChat.action, 'append')
    assert.equal(afterChat.message.choiceMode, 'delta')
    assert.equal(afterChat.message.content, '配色：深色')
    assert.doesNotMatch(afterChat.message.content, /轻量/)
  })

  it('applies a second consecutive prefs write onto the same card', () => {
    const first = applyPrefsChoiceWrite([], {
      snapshot: [
        { id: 'surface', label: '浅色', dimLabel: '配色' },
        { id: 'motion', label: '轻量', dimLabel: '动效' },
      ],
    })
    const second = applyPrefsChoiceWrite(first, {
      snapshot: [
        { id: 'surface', label: '深色', dimLabel: '配色' },
        { id: 'motion', label: '轻量', dimLabel: '动效' },
      ],
      delta: { id: 'surface', label: '深色', dimLabel: '配色' },
    })
    assert.equal(second.length, 1)
    assert.equal(second[0]?.id, first[0]?.id)
    assert.match(second[0]?.content || '', /深色/)
    assert.doesNotMatch(second[0]?.content || '', /浅色/)
  })

  it('builds idea and brief card text', () => {
    assert.equal(buildIdeaCardText('喝水提醒', '每两小时提醒喝水'), '喝水提醒\n每两小时提醒喝水')
    assert.equal(ideaTitleFromCard('喝水提醒\n每两小时提醒喝水'), '喝水提醒')
    assert.equal(ideaGoalFromCard('喝水提醒\n每两小时提醒喝水'), '每两小时提醒喝水')
    assert.equal(isIdeaCardPlaceholder('正在出点子…'), true)
    assert.equal(isIdeaCardPlaceholder('正在想…'), true)
    assert.equal(isIdeaCardPlaceholder('Getting an idea…'), true)
    assert.equal(isIdeaCardPlaceholder(ideaPlaceholderTitle('zh-CN')), true)
    assert.equal(isIdeaCardPlaceholder(ideaPlaceholderTitle('en')), true)
    assert.equal(isIdeaCardPlaceholder('喝水提醒\n每两小时提醒喝水'), false)
    const placeholderCard = createImResult('idea', ideaPlaceholderTitle('zh-CN'))
    const realCard = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    assert.equal(isCompletedIdeaCard(placeholderCard), false)
    assert.equal(isCompletedIdeaCard(realCard), true)
    assert.equal(hasCompletedIdeaCard([placeholderCard]), false)
    assert.equal(hasCompletedIdeaCard([placeholderCard, realCard]), true)
    assert.deepEqual(
      collectPriorIdeaExclusions([
        createImResult('idea', '正在出点子…'),
        createImResult('idea', '喝水提醒\n每两小时提醒喝水'),
        createImOpUser('idea', '再出个点子'),
      ]),
      { titles: ['喝水提醒'], goals: ['每两小时提醒喝水'] },
    )
    const older = createImResult('idea', '旧点子\n旧做法')
    const newer = createImResult('idea', '新点子\n新做法')
    older.createdAt = 10
    newer.createdAt = 30
    assert.deepEqual(collectPriorIdeaExclusions([older, newer], 20), {
      titles: ['新点子'],
      goals: ['新做法'],
    })
    assert.deepEqual(collectPriorIdeaExclusions([older, newer], 0), {
      titles: ['旧点子', '新点子'],
      goals: ['旧做法', '新做法'],
    })
    assert.equal(
      ideaLuckyScopeKey({ categoryId: 'tools', topicId: 'focus' }),
      ideaLuckyScopeKey({
        categoryIds: ['tools'],
        topicIds: ['focus'],
      }),
    )
    assert.notEqual(
      ideaLuckyScopeKey({ categoryId: 'tools', topicId: 'focus' }),
      ideaLuckyScopeKey({ categoryId: 'life', topicId: 'daily' }),
    )
    assert.equal(
      shouldResetIdeaLuckyFreshness(
        ideaLuckyScopeKey({ topicId: 'focus' }),
        ideaLuckyScopeKey({ topicId: 'daily' }),
      ),
      true,
    )
    assert.equal(
      shouldResetIdeaLuckyFreshness(
        ideaLuckyScopeKey({ topicId: 'focus' }),
        ideaLuckyScopeKey({ topicId: 'focus' }),
      ),
      false,
    )
    assert.equal(isIdeaHistorySkipLabel('出一个'), true)
    assert.equal(isIdeaHistorySkipLabel('再出一个'), true)
    assert.equal(isIdeaHistorySkipLabel('出个点子'), true)
    assert.equal(isIdeaHistorySkipLabel('帮我想一个'), true)
    assert.equal(isIdeaHistorySkipLabel('再想一个'), true)
    assert.equal(isIdeaHistorySkipLabel('换个角度'), true)
    assert.equal(isIdeaHistorySkipLabel('再大胆一点'), true)
    assert.equal(isIdeaHistorySkipLabel('One idea'), true)
    assert.equal(isIdeaHistorySkipLabel('Get an idea'), true)
    assert.equal(isIdeaHistorySkipLabel('Another'), true)
    assert.equal(isIdeaHistorySkipLabel('Another idea'), true)
    assert.equal(isIdeaHistorySkipLabel('Another angle'), true)
    assert.equal(isIdeaHistorySkipLabel('Something bolder'), true)
    for (const key of LUCKY_AGAIN_I18N_KEYS) {
      assert.equal(isIdeaHistorySkipLabel(studioZh[key]), true, key)
      assert.equal(isIdeaHistorySkipLabel(studioEn[key]), true, key)
    }
    assert.equal(isIdeaHistorySkipLabel('Use this idea'), true)
    assert.equal(isIdeaHistorySkipLabel('就用这个'), true)
    assert.deepEqual(
      collectIdeaUserNotes([
        { role: 'user', kind: 'chat', content: '只要提醒' },
        createImOpUser('category', '财经 · 收支'),
        createImOpUser('idea', '出个点子'),
        createImResult('idea', '喝水提醒\n每两小时提醒喝水'),
        createImOpUser('prefs', '浅色 · 简洁'),
        createImOpUser('brief', '开始制作'),
      ]),
      ['只要提醒', '财经 · 收支', '浅色 · 简洁'],
    )
    assert.equal(
      buildBriefCardText('做轻应用：喝水。', '大约 2–4 分钟'),
      '做轻应用：喝水。\n大约 2–4 分钟',
    )
    assert.deepEqual(parseBriefFollowUps(briefFollowUpsDetail(['motion', 'surface'])), [
      'motion',
      'surface',
    ])
    assert.deepEqual(parseBriefFollowUps(undefined), [])
  })

  it('never seeds a category ask on empty create', () => {
    const emptyCreate = {
      showCreateSheet: true,
      intent: 'new' as const,
      hasMessages: false,
      alreadySeeded: false,
    }
    assert.equal(shouldSeedCreateCategoryAsk(emptyCreate), false)
    assert.equal(
      shouldSeedCreateCategoryAsk({ ...emptyCreate, intent: 'draft' }),
      false,
    )
    assert.equal(
      shouldSeedCreateCategoryAsk({ ...emptyCreate, autoSubmit: true }),
      false,
    )
    assert.equal(
      shouldSeedCreateCategoryAsk({ ...emptyCreate, hasMessages: true }),
      false,
    )
    assert.equal(
      shouldSeedCreateCategoryAsk({ ...emptyCreate, intent: 'edit' }),
      false,
    )
  })

  it('paints the idea placeholder before any persist settles', () => {
    let persistSettled = false
    const persist = Promise.resolve().then(() => {
      persistSettled = true
    })
    const { messages, card } = paintIdeaPlaceholder([], 'zh-CN')
    assert.equal(isIdeaCardPlaceholder(card.content), true)
    assert.equal(messages.some((row) => row.id === card.id), true)
    assert.equal(persistSettled, false)
    assert.deepEqual(dropIdeaPlaceholder(messages, card.id), [])
    void persist
  })

  it('opens the idea panel on the first tap and fires only with a category', () => {
    assert.equal(
      resolveLuckyTap({ ideaScopeOpen: false, canFire: false }),
      'open',
    )
    assert.equal(
      resolveLuckyTap({ ideaScopeOpen: true, canFire: false }),
      'idle',
    )
    assert.equal(
      resolveLuckyTap({ ideaScopeOpen: true, canFire: true }),
      'fire',
    )
    assert.equal(
      resolveLuckyTap({
        ideaScopeOpen: false,
        canFire: false,
        hasIdeaCard: true,
      }),
      'fire',
    )
    assert.equal(canFireLucky({ categoryIds: [] }), false)
    assert.equal(canFireLucky({ sparkPicks: ['夜跑'] }), true)
    assert.equal(canFireLucky({ sparkPicks: ['  '] }), false)
    assert.equal(canFireLucky({ capabilityIds: ['ocr'] }), true)
    assert.equal(canFireLucky({ capabilityIds: [] }), false)
    assert.equal(canFireLucky({ categoryId: null }), false)
    assert.equal(
      canFireLucky({
        categoryIds: ['finance'],
      }),
      true,
    )
    assert.equal(
      canFireLucky({
        categoryId: 'finance',
        topicId: null,
      }),
      true,
    )
    assert.equal(
      canFireLucky({
        categoryIds: ['finance', 'life'],
        topicId: null,
      }),
      true,
    )
    assert.equal(
      canFireLucky({
        categoryIds: ['custom'],
        categoryId: 'custom',
      }),
      false,
    )
    assert.deepEqual(
      ideaCategoryIdsFromDraft({ categoryIds: [], categoryId: 'finance' }),
      [],
    )
    assert.deepEqual(ideaCategoryIdsFromDraft({ categoryId: 'finance' }), [
      'finance',
    ])
    assert.deepEqual(
      ideaTopicIdsFromDraft({ topicIds: [], topicId: 'ledger' }),
      [],
    )
    assert.deepEqual(ideaTopicIdsFromDraft({ topicId: 'ledger' }), ['ledger'])
    assert.equal(
      toggleSelectedId(['finance'], 'life').sort().join(','),
      'finance,life',
    )
    assert.deepEqual(toggleSelectedId(['finance', 'life'], 'finance'), ['life'])
    assert.deepEqual(applyScopePick([], 'finance', false), ['finance'])
    assert.deepEqual(applyScopePick(['life'], 'finance', false), ['finance'])
    assert.deepEqual(applyScopePick(['finance'], 'finance', false), ['finance'])
    assert.deepEqual(applyScopePick(['finance'], 'life', true), [
      'finance',
      'life',
    ])
    assert.deepEqual(applyScopePick(['finance', 'life'], 'finance', true), [
      'life',
    ])
    assert.deepEqual(collapseScopeSelection(['finance', 'life', 'work']), [
      'work',
    ])
    assert.deepEqual(collapseScopeSelection(['finance']), ['finance'])
    assert.deepEqual(collapseScopeSelection([]), [])
    assert.deepEqual(
      collapseIdeaScopeSelection({
        categoryIds: ['finance', 'life'],
        topicIds: ['ledger', 'habit'],
      }),
      // Legacy topic ids are pruned when the direction catalog no longer lists them.
      { categoryIds: ['life'], topicIds: [] },
    )
    assert.deepEqual(
      pruneTopicIdsForCategories(['ledger', 'habit'], ['finance']),
      // Legacy topic ids drop out when the direction catalog no longer lists them.
      [],
    )
    assert.deepEqual(
      pruneTopicIdsForCategories(['voxel-world', 'casual'], ['games']),
      [],
    )
    assert.ok(
      Array.isArray(
        pruneTopicIdsForCategories(['voxel-world', 'casual'], ['games'], {
          allowVoxel: true,
        }),
      ),
    )
    assert.equal(shouldRecordScopePick(true), false)
    assert.equal(shouldRecordScopePick(false), true)
    assert.deepEqual(
      resolveCreateImCategoryCascade({
        showParent: true,
        topicCount: 3,
        parentLabel: '财经',
      }),
      { showParent: true, showChild: true, childCategory: '财经' },
    )
  })

  it('shows chat inspire entry on blank conversation; hides once progress or inspire opens', () => {
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
      }),
      true,
    )
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: false,
        hasProgress: false,
        ideaScopeOpen: false,
      }),
      false,
    )
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: true,
        hasProgress: true,
        ideaScopeOpen: false,
      }),
      false,
    )
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: true,
      }),
      false,
    )
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
        autoSubmit: true,
      }),
      false,
    )
    assert.equal(
      shouldShowChatInspireEntry({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
        iterateScope: true,
      }),
      false,
    )
  })

  it('never shows a lucky landing; idea page is the default entry', () => {
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: true,
        ideaScopeOpen: false,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
        autoSubmit: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
        hasIdeaCard: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateLuckyLanding({
        showCreateSheet: true,
        hasProgress: false,
        ideaScopeOpen: false,
        ideaBusy: true,
      }),
      false,
    )
    assert.equal(
      shouldHideCreateIdeaBar({
        working: true,
        ideaBusy: true,
        barKind: 'idea',
      }),
      false,
    )
    assert.equal(
      shouldHideCreateIdeaBar({
        working: true,
        ideaBusy: false,
        barKind: 'idea',
      }),
      true,
    )
    assert.equal(
      shouldHideCreateIdeaBar({
        working: true,
        ideaBusy: false,
        barKind: 'empty',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: true,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'idea',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: true,
        hideWhileWorking: false,
        ideaScopeOpen: true,
        luckyLanding: true,
        barKind: 'idea',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: true,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'idea',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'idea',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'empty',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: true,
        barKind: 'empty',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'idea',
        hasWorkingPreview: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: true,
        luckyLanding: false,
        barKind: 'idea',
        hasWorkingPreview: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'prompt',
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: true,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'prompt',
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: true,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'empty',
        iterateScope: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'empty',
        iterateScope: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: true,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'empty',
        iterateScope: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: false,
        luckyLanding: false,
        barKind: 'empty',
        iterateScope: true,
        busy: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateImActionBar({
        previewCoversList: false,
        hideWhileWorking: false,
        ideaScopeOpen: true,
        luckyLanding: false,
        barKind: 'empty',
        iterateScope: true,
        busy: true,
      }),
      true,
    )
    assert.equal(
      shouldMatchCreateImIntentOnSend({ iterateScope: true }),
      false,
    )
    assert.equal(
      shouldMatchCreateImIntentOnSend({ iterateScope: false }),
      true,
    )
    assert.equal(
      shouldClearIdeaScopeOnDraft({
        ideaScopeOpen: true,
        hasIdeaCard: false,
        draft: '做一个提醒',
        prevDraft: '',
      }),
      true,
    )
    assert.equal(
      shouldClearIdeaScopeOnDraft({
        ideaScopeOpen: true,
        hasIdeaCard: false,
        draft: '做一个提醒',
        prevDraft: '做一个提醒',
      }),
      false,
    )
    assert.equal(
      shouldClearIdeaScopeOnDraft({
        ideaScopeOpen: true,
        hasIdeaCard: true,
        draft: '做一个提醒',
        prevDraft: '',
      }),
      false,
    )
    assert.equal(shouldCloseIdeaScopeOnIntent('use_idea'), true)
    assert.equal(shouldCloseIdeaScopeOnIntent('fork_idea'), true)
    assert.equal(shouldCloseIdeaScopeOnIntent('start_making'), true)
    assert.equal(shouldCloseIdeaScopeOnIntent('lucky'), false)
    assert.equal(shouldCloseIdeaScopeOnIntent('pick_topic'), false)
    assert.equal(shouldCloseIdeaScopeOnIntent('pick_capability'), false)
    assert.equal(shouldCloseIdeaScopeOnIntent('reselect_scope'), false)
    assert.equal(
      shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard: true,
        ideaScopeOpen: true,
        ideaBusy: false,
        wasIdeaBusy: false,
      }),
      false,
    )
    assert.equal(
      shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard: true,
        ideaScopeOpen: true,
        ideaBusy: false,
        wasIdeaBusy: true,
      }),
      true,
    )
    assert.equal(
      shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard: true,
        ideaScopeOpen: true,
        ideaBusy: true,
        wasIdeaBusy: true,
      }),
      false,
    )
    assert.equal(
      shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard: false,
        ideaScopeOpen: true,
        ideaBusy: false,
        wasIdeaBusy: true,
      }),
      false,
    )
    assert.equal(
      shouldCloseIdeaScopeAfterIdea({
        hasIdeaCard: true,
        ideaScopeOpen: false,
        ideaBusy: false,
        wasIdeaBusy: true,
      }),
      false,
    )
  })
})

describe('typed create brief memory', () => {
  it('recalls the same app and a recent brief after the id changes', () => {
    rememberTypedCreateBrief('app-a', '记花销，能加一笔和看合计')
    assert.equal(
      recallTypedCreateBrief('app-a'),
      '记花销，能加一笔和看合计',
    )
    assert.equal(recallTypedCreateBrief('app-b'), '')
    assert.equal(
      recallTypedCreateBrief('app-b', { allowRecent: true }),
      '记花销，能加一笔和看合计',
    )
    retargetTypedCreateBrief('app-a', 'app-b')
    assert.equal(
      recallTypedCreateBrief('app-b'),
      '记花销，能加一笔和看合计',
    )
  })

  it('keeps a brief typed before the app id exists', () => {
    rememberTypedCreateBrief('', '记花销，能加一笔和看合计')
    assert.equal(
      recallTypedCreateBrief('app-new', { allowRecent: true }),
      '记花销，能加一笔和看合计',
    )
    retargetTypedCreateBrief('pending', 'app-new')
    assert.equal(
      recallTypedCreateBrief('app-new'),
      '记花销，能加一笔和看合计',
    )
  })

  it('keeps the typed brief when the only other user row is a choice', () => {
    const brief = '记花销，能加一笔和看合计'
    assert.equal(
      shouldKeepTypedCreateBrief(
        [
          { role: 'user', kind: 'chat', content: brief },
          {
            role: 'user',
            kind: 'choice',
            content: '开始制作：记花销\n能加一笔和看合计',
          },
        ],
        brief,
      ),
      true,
    )
    assert.equal(
      shouldKeepTypedCreateBrief(
        [{ role: 'user', kind: 'chat', content: '另一件事' }],
        brief,
      ),
      false,
    )
  })

  it('appends the typed brief under the idea choice', () => {
    const choice = adoptMakeChoiceContent({
      label: 'Start making',
      ideaContent: '记花销\n能加一笔和看合计',
      locale: 'en',
      notes: '记花销，能加一笔和看合计',
    })
    assert.match(choice, /^Start making: 记花销/)
    assert.match(choice, /记花销，能加一笔和看合计/)
    const again = adoptMakeChoiceContent({
      label: 'Start making',
      ideaContent: '记花销\n能加一笔和看合计',
      locale: 'en',
      notes: '记花销',
    })
    assert.equal(again.includes('记花销\n记花销'), false)
  })
})
