import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  buildContinueResumePrompt,
  continueHintKey,
  findLastUserTaskPrompt,
  isBareContinue,
  isContinueIntent,
  isShortTaskConfirmation,
  lastUsefulAssistantText,
  resolveContinueUserPrompt,
  shouldOfferContinueBar,
  stripContinuePrefix,
  synthesizePendingContinue,
} from './continueResume.ts'

describe('continueHintKey', () => {
  it('maps each stop reason to a specific hint key', () => {
    assert.equal(continueHintKey('incomplete'), 'studio.continue.hint.incomplete')
    assert.equal(continueHintKey('effort_cap'), 'studio.continue.hint.effort_cap')
    assert.equal(continueHintKey('aborted'), 'studio.continue.hint.aborted')
    assert.equal(continueHintKey('error'), 'studio.continue.hint.error')
  })

  it('offers a continue chip after an error stop', () => {
    assert.equal(shouldOfferContinueBar('error'), true)
    assert.equal(shouldOfferContinueBar(null), false)
    assert.equal(shouldOfferContinueBar('incomplete'), true)
    assert.equal(shouldOfferContinueBar('effort_cap'), true)
    assert.equal(shouldOfferContinueBar('aborted'), true)
  })

  it('shows the Studio continue bar when the last stop was an error', () => {
    const src = readFileSync(
      fileURLToPath(
        new URL('../../views/studio/StudioContinueBar.tsx', import.meta.url),
      ),
      'utf8',
    )
    assert.match(src, /shouldOfferContinueBar\(pending\.reason\)/)
    assert.match(src, /return null/)
  })
})

describe('isContinueIntent', () => {
  it('recognizes bare continue phrases', () => {
    assert.equal(isContinueIntent('继续'), true)
    assert.equal(isContinueIntent('继续。'), true)
    assert.equal(isContinueIntent('接着做'), true)
    assert.equal(isContinueIntent('continue'), true)
    assert.equal(isBareContinue('继续'), true)
  })

  it('recognizes continue plus a short extra note', () => {
    assert.equal(isContinueIntent('继续，把标题改大'), true)
    assert.equal(stripContinuePrefix('继续，把标题改大'), '把标题改大')
  })

  it('rejects a new request', () => {
    assert.equal(isContinueIntent('把按钮改成绿色'), false)
    assert.equal(isContinueIntent(''), false)
    assert.equal(isContinueIntent('先这样'), false)
  })
})

describe('findLastUserTaskPrompt / resolveContinueUserPrompt', () => {
  it('skips bare continue rows', () => {
    const messages = [
      { role: 'user', content: '做一个本地待办' },
      { role: 'assistant', content: '还没做完' },
      { role: 'user', content: '继续' },
    ]
    assert.equal(findLastUserTaskPrompt(messages), '做一个本地待办')
  })

  it('does not treat a capability choice as the last task', () => {
    assert.equal(
      findLastUserTaskPrompt([
        { role: 'user', content: '做一个本地待办', kind: 'chat' },
        {
          role: 'user',
          content: '文字识别',
          kind: 'choice',
          choiceSource: 'capability',
        },
      ]),
      '做一个本地待办',
    )
    assert.equal(
      findLastUserTaskPrompt([
        { role: 'user', content: '做一个本地待办', kind: 'chat' },
        {
          role: 'user',
          content: '财经 · 收支 浅色',
          kind: 'choice',
          choiceSource: 'scope',
        },
      ]),
      '做一个本地待办',
    )
  })

  it('does not treat a prefs choice as the last task', () => {
    assert.equal(
      findLastUserTaskPrompt([
        { role: 'user', content: '做一个本地待办', kind: 'chat' },
        {
          role: 'user',
          content: '浅色 简洁',
          kind: 'choice',
          choiceSource: 'prefs',
        },
      ]),
      '做一个本地待办',
    )
  })

  it('does not treat an official repair send as the last task', () => {
    assert.equal(
      findLastUserTaskPrompt([
        { role: 'user', content: '做一个本地待办', kind: 'chat' },
        {
          role: 'user',
          content: '送修：保存后空白',
          kind: 'chat',
          detail: 'repair:sent:diag_x',
        },
      ]),
      '做一个本地待办',
    )
  })

  it('keeps the prior goal when this turn is continue', () => {
    const out = resolveContinueUserPrompt(
      '继续',
      { reason: 'aborted', lastUserPrompt: '做一个本地待办', stoppedAt: 1 },
      [{ role: 'user', content: '继续' }],
    )
    assert.equal(out, '做一个本地待办')
  })

  it('prefers the latest user task over an older pending goal', () => {
    const out = resolveContinueUserPrompt(
      '继续',
      { reason: 'incomplete', lastUserPrompt: '做记账', stoppedAt: 1 },
      [
        { role: 'user', content: '做记账' },
        { role: 'assistant', content: '先搭骨架' },
        { role: 'user', content: '改成待办' },
      ],
    )
    assert.equal(out, '改成待办')
  })
})

describe('buildContinueResumePrompt', () => {
  it('binds to the prior task and forbids a fresh start', () => {
    const out = buildContinueResumePrompt({
      reason: 'aborted',
      lastUserPrompt: '做一个本地待办',
      lastAssistant: '已停止 Agent',
      taskBrief: '目标：待办列表',
      stoppedAt: 1,
    })
    assert.match(out, /继续未完成的任务/)
    assert.match(out, /当前需求：/)
    assert.match(out, /做一个本地待办/)
    assert.doesNotMatch(out, /原需求：/)
    assert.match(out, /待办列表/)
    assert.match(out, /不要当作全新需求/)
    assert.match(out, /不要从零重做/)
    assert.match(out, /todo\/doing 未关不能 finish/)
    assert.match(out, /ask_user/)
    assert.match(out, /finish/)
    assert.doesNotMatch(out, /purpose=feedback/)
    assert.doesNotMatch(out, /点「改应用」/)
  })

  it('includes extra user notes after a continue prefix', () => {
    const out = buildContinueResumePrompt(
      {
        reason: 'incomplete',
        lastUserPrompt: '做一个本地待办',
        stoppedAt: 1,
      },
      '继续，列表要能勾选',
    )
    assert.match(out, /用户补充/)
    assert.match(out, /列表要能勾选/)
    assert.doesNotMatch(out, /用户补充：\n继续/)
  })

  it('lists the latest request as current and the first as earlier', () => {
    const out = buildContinueResumePrompt(
      {
        reason: 'incomplete',
        lastUserPrompt: '做记账',
        stoppedAt: 1,
      },
      undefined,
      {
        messages: [
          { role: 'user', content: '做记账' },
          { role: 'user', content: '改成待办' },
          { role: 'user', content: '继续' },
        ],
      },
    )
    const currentAt = out.indexOf('当前需求：')
    const earlierAt = out.indexOf('更早要求')
    const currentBlock = out.slice(currentAt, earlierAt > 0 ? earlierAt : undefined)
    assert.match(currentBlock, /改成待办/)
    assert.doesNotMatch(currentBlock, /做记账/)
    assert.match(out, /更早要求/)
    assert.match(out, /做记账/)
    assert.ok(currentAt < earlierAt)
  })

  it('pins a short confirmation to the earlier idea', () => {
    assert.equal(isShortTaskConfirmation('就用这个'), true)
    const messages = [
      {
        role: 'user',
        content: '光影涂鸦板\n长按快门画光轨',
        kind: 'choice',
        choiceSource: 'idea',
      },
      { role: 'assistant', content: '光影涂鸦板：长按快门画光轨', kind: 'chat' },
      { role: 'user', content: '就用这个' },
      {
        role: 'assistant',
        content: '本月官方 AI 点数已用完。请在设置 → 用户中查看，或改用自备密钥。',
        kind: 'hint',
      },
    ]
    const out = buildContinueResumePrompt(
      {
        reason: 'error',
        lastUserPrompt: '出个点子',
        lastAssistant: lastUsefulAssistantText(messages),
        taskBrief: '目标：光影涂鸦板',
        stoppedAt: 1,
      },
      undefined,
      { messages },
    )
    assert.match(out, /当前需求：/)
    assert.match(out, /光影涂鸦板/)
    assert.doesNotMatch(out, /就用这个（采纳：出个点子）/)
    assert.match(out, /任务计划：/)
    assert.match(out, /目标：光影涂鸦板/)
    assert.match(out, /上一轮说明：/)
    assert.match(out, /长按快门画光轨/)
    assert.doesNotMatch(out, /点数已用完/)
  })
})

describe('synthesizePendingContinue', () => {
  it('prefers chat history over the lease prompt', () => {
    const pending = synthesizePendingContinue({
      messages: [{ role: 'user', content: '改成待办' }],
      leaseLastUserPrompt: '做记账',
    })
    assert.equal(pending.lastUserPrompt, '改成待办')
    assert.equal(pending.reason, 'aborted')
  })

  it('Studio runAgent seeds follow-up history and does not wrap continue prompts', () => {
    const src = readStudioAgentRunSource()
    assert.match(src, /export async function executeStudioAgentRun/)
    assert.match(src, /historyForStudioRun\(/)
    assert.match(src, /history: historyForRun/)
    assert.match(src, /files: latestBase.files/)
    assert.match(src, /reloadAppFiles\(current\.id\)/)
    assert.match(src, /mergeDiskAndLiveWorkingSet\(/)
    assert.doesNotMatch(src, /files: nativeId\s*\?\s*current\.files/)
    assert.match(src, /emptyStarter: isEmptyStarterApp\(latestBase.files\)/)
    assert.doesNotMatch(src, /wrapContinueAgentPrompt/)
    assert.doesNotMatch(src, /messages: historyForRun/)
    assert.match(src, /synthesizePendingContinue\(/)
    assert.match(src, /leaseLastUserPrompt: leaseForApp\?\.lastUserPrompt/)
    assert.match(
      src,
      /lastUserPrompt: resolveContinueUserPrompt\(/,
    )
    assert.match(src, /waitingForCreatePlanConfirm\(/)
    assert.match(src, /ownStudioLeaseNativeRunId\(\s*readStudioRunLease\(\)/)
    assert.doesNotMatch(src, /readStudioRunLease\(\)\?\.nativeRunId/)
    const continueAt = src.indexOf('const continueRun = useCallback')
    const continueFn = src.slice(
      continueAt,
      src.indexOf('const setBriefActive', continueAt),
    )
    assert.match(continueFn, /if \(!pending\) return/)
    assert.match(continueFn, /if \(busy\) \{[\s\S]*?emitHostContinue\(/)
    assert.match(continueFn, /emitHostContinue\(/)
    assert.doesNotMatch(continueFn, /wrapContinueAgentPrompt/)
    assert.doesNotMatch(continueFn, /buildContinueResumePrompt/)
  })

  it('native foreground follow reloads disk files into the working set', () => {
    const src = readStudioAgentRunSource()
    const followAt = src.indexOf('void followStudioAgentNative({')
    assert.ok(followAt >= 0)
    const followFn = src.slice(followAt, followAt + 3600)
    assert.match(followFn, /reloadAppFiles\(appRef\.current\.id\)/)
    assert.match(followFn, /mergeDiskAndLiveWorkingSet\(/)
    assert.doesNotMatch(followFn, /files:\s*appRef\.current\.files/)
    assert.match(followFn, /setPreviewFiles\(stamped\.files\)/)
  })
})

describe('lastUsefulAssistantText', () => {
  it('skips quota hints and tool rows', () => {
    const text = lastUsefulAssistantText([
      { role: 'assistant', content: '先写相机取景和快门。', kind: 'chat' },
      { role: 'assistant', content: '已读取 main.js', kind: 'tool' },
      {
        role: 'assistant',
        content: '本月官方 AI 点数已用完。请在设置 → 用户中查看，或改用自备密钥。',
        kind: 'hint',
      },
    ])
    assert.equal(text, '先写相机取景和快门。')
  })

  it('skips the quota-exhausted message in both wordings, even as a chat row', () => {
    for (const quota of [
      '本月官方 AI 点数已用完。请在设置 → 用户中查看，或改用自备密钥。',
      '官方 AI 额度已用完。可以获取额度。',
    ]) {
      const text = lastUsefulAssistantText([
        { role: 'assistant', content: '先写相机取景和快门。', kind: 'chat' },
        { role: 'assistant', content: quota, kind: 'chat' },
      ])
      assert.equal(text, '先写相机取景和快门。', quota)
    }
  })

  it('error continue in Studio uses lastUsefulAssistant and live task brief', () => {
    const src = readStudioAgentRunSource()
    assert.match(src, /lastUsefulAssistantText\(withErrorMsg\.messages\)/)
    assert.match(src, /liveTaskBriefRef\.current/)
    assert.match(src, /event\.toolName === 'update_task_brief'/)
    assert.doesNotMatch(
      src,
      /lastAssistant: message\.slice\(0, 400\)/,
    )
  })
})
