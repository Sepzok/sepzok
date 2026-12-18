import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  buildAskResumePrompt,
  buildLiveAskInjectPrompt,
  formatLiveAnswersUserContent,
  planAskAnswer,
  pulledLiveAnswersUserMessage,
  resolveAskChips,
  resolveAskPurpose,
  shouldPromoteUnansweredLiveAsk,
} from './askResume.ts'

describe('askResume layout sidecar', () => {
  it('does not classify layout answers with a sidecar', () => {
    const src = readFileSync(new URL('./askResume.ts', import.meta.url), 'utf8')
    assert.doesNotMatch(src, /sidecarClassifyEnum/)
    assert.doesNotMatch(src, /classifyLayoutContinueIntent/)
  })
})

describe('resolveAskPurpose', () => {
  it('honors an explicit purpose', () => {
    assert.equal(
      resolveAskPurpose({
        purpose: 'choice',
        mutatedThisRun: true,
        previewReady: true,
      }),
      'choice',
    )
    assert.equal(
      resolveAskPurpose({
        purpose: 'feedback',
        mutatedThisRun: false,
        previewReady: false,
      }),
      'feedback',
    )
    assert.equal(
      resolveAskPurpose({
        purpose: 'plan',
        mutatedThisRun: false,
        previewReady: false,
        hasOptions: true,
      }),
      'plan',
    )
  })

  it('does not infer feedback from mutate + preview', () => {
    assert.equal(
      resolveAskPurpose({
        mutatedThisRun: true,
        previewReady: true,
      }),
      'choice',
    )
    assert.equal(
      resolveAskPurpose({
        mutatedThisRun: true,
        previewReady: true,
        hasOptions: false,
      }),
      'choice',
    )
  })

  it('keeps options as choice when purpose is omitted after mutate', () => {
    assert.equal(
      resolveAskPurpose({
        mutatedThisRun: true,
        previewReady: true,
        hasOptions: true,
      }),
      'choice',
    )
  })

  it('keeps clarifications as choice', () => {
    assert.equal(
      resolveAskPurpose({
        mutatedThisRun: false,
        previewReady: false,
      }),
      'choice',
    )
    assert.equal(
      resolveAskPurpose({
        mutatedThisRun: true,
        previewReady: false,
      }),
      'choice',
    )
  })
})

describe('resolveAskChips', () => {
  const labels = { accept: '就这样', continueEdit: '继续说要改的' }

  it('uses host chips for feedback and ignores agent options', () => {
    assert.deepEqual(
      resolveAskChips(
        { purpose: 'feedback', options: ['先这样', '红', '蓝'] },
        labels,
      ),
      [
        { id: 'accept', label: '就这样' },
        { id: 'focus_composer', label: '继续说要改的' },
      ],
    )
  })

  it('uses agent options as resume chips for plan', () => {
    assert.deepEqual(
      resolveAskChips(
        { purpose: 'plan', options: ['浅色', '深色'] },
        labels,
      ),
      [
        { id: 'resume', label: '浅色' },
        { id: 'resume', label: '深色' },
      ],
    )
  })

  it('uses agent options as resume chips for choice', () => {
    assert.deepEqual(
      resolveAskChips(
        { purpose: 'choice', options: ['客户名称', '公司简称'] },
        labels,
      ),
      [
        { id: 'resume', label: '客户名称' },
        { id: 'resume', label: '公司简称' },
      ],
    )
  })
})

describe('planAskAnswer', () => {
  const feedback = {
    question: '先看看预览，还要改什么？',
    purpose: 'feedback' as const,
    acceptLabel: '就这样',
  }

  it('accepts only the accept chip or the exact host label', async () => {
    assert.deepEqual(await planAskAnswer(feedback, '就这样', { chipId: 'accept' }), {
      action: 'accept_local',
    })
    assert.deepEqual(await planAskAnswer(feedback, '就这样'), { action: 'accept_local' })
  })

  it('accept chip ends locally even if a leftover layoutAsk flag is set', async () => {
    assert.deepEqual(
      await planAskAnswer(
        {
          question: '先看看这一版版面，还要改什么？',
          purpose: 'feedback',
          acceptLabel: '可以，接着做',
          layoutAsk: true,
        },
        '可以，接着做',
        { chipId: 'accept', layoutAsk: true },
      ),
      { action: 'accept_local' },
    )
  })

  it('focuses composer when typed text matches continueEdit label', async () => {
    assert.deepEqual(
      await planAskAnswer(
        { ...feedback, continueEditLabel: '继续说要改的' },
        '继续说要改的',
      ),
      { action: 'focus_composer' },
    )
  })

  it('does not classify non-layout ask answers', async () => {
    const typed = await planAskAnswer(feedback, '按钮改成红色')
    assert.equal(typed.action, 'resume')
    if (typed.action === 'resume') {
      assert.equal(typed.prompt, '按钮改成红色')
    }
  })

  it('resumes on typed feedback, choice answers, and resume chip', async () => {
    const typed = await planAskAnswer(feedback, '按钮改成红色')
    assert.equal(typed.action, 'resume')
    if (typed.action === 'resume') {
      assert.equal(typed.prompt, '按钮改成红色')
      assert.doesNotMatch(typed.prompt, /【用户回答】/)
      assert.doesNotMatch(typed.prompt, /只改版面/)
    }

    const choice = await planAskAnswer(
      { question: '显示哪个？', purpose: 'choice', options: ['客户名称'] },
      '就这样',
    )
    assert.equal(choice.action, 'resume')
    assert.equal(
      (
        await planAskAnswer(
          { question: '显示哪个？', purpose: 'choice' },
          '就这样',
          { chipId: 'accept' },
        )
      ).action,
      'resume',
    )
  })
})

describe('buildAskResumePrompt', () => {
  it('sends the raw answer without wrapping', () => {
    const out = buildAskResumePrompt(
      { question: '列表显示客户名称还是公司简称？', options: ['客户名称', '公司简称'] },
      '客户名称',
    )
    assert.equal(out, '客户名称')
    assert.doesNotMatch(out, /【用户回答】/)
    assert.doesNotMatch(out, /不要当作全新需求/)
  })

  it('keeps a free-text answer as-is', () => {
    const out = buildAskResumePrompt(
      { question: '要按什么状态筛选？', options: ['待上门', '进行中'] },
      '都要',
    )
    assert.equal(out, '都要')
    assert.doesNotMatch(out, /待上门/)
  })
})

describe('live ask inject', () => {
  it('injects at the message tail without rewriting system', () => {
    const system = '你是 Sepzok 的轻应用开发 Agent'
    const messages: Array<{ role: string; content: unknown }> = [
      { role: 'system', content: system },
      { role: 'user', content: '做个记账本' },
    ]
    const workspace = {
      liveAsk: { question: '用浅色还是深色？' },
    }
    const injected = pulledLiveAnswersUserMessage(workspace, () => [
      { question: '用浅色还是深色？', answer: '浅色', options: ['浅色', '深色'] },
    ])
    assert.ok(injected)
    messages.push(injected)
    assert.equal(messages[0]?.content, system)
    assert.equal(messages[messages.length - 1]?.role, 'user')
    assert.equal(messages[messages.length - 1]?.content, '浅色')
    assert.doesNotMatch(String(messages[messages.length - 1]?.content), /【用户回答】/)
    assert.equal(workspace.liveAsk, null)
    assert.equal(
      buildLiveAskInjectPrompt({ question: '密一点还是疏一点？' }, '疏一点'),
      '疏一点',
    )
    assert.equal(
      formatLiveAnswersUserContent([
        { question: '密一点还是疏一点？', answer: '疏一点' },
      ]),
      '疏一点',
    )
  })

  it('leaves messages unchanged when pullLiveAnswers is empty', () => {
    const system = 'stable system prefix'
    const messages: Array<{ role: string; content: unknown }> = [
      { role: 'system', content: system },
    ]
    const workspace = { liveAsk: { question: '还要这块吗？' } }
    assert.equal(pulledLiveAnswersUserMessage(workspace, () => []), null)
    assert.equal(pulledLiveAnswersUserMessage(workspace), null)
    assert.equal(messages.length, 1)
    assert.equal(messages[0]?.content, system)
    assert.equal(workspace.liveAsk?.question, '还要这块吗？')
  })

  it('runToolLoop pulls live answers before the next completion', () => {
    const src = readFileSync(
      new URL('./kernel/runToolLoop.ts', import.meta.url),
      'utf8',
    )
    const loopStart = src.indexOf('for (let turn = 1')
    const pullAt = src.indexOf('pulledLiveAnswersUserMessage', loopStart)
    const completeAt = src.indexOf('agentChatCompletions', loopStart)
    assert.ok(loopStart > 0)
    assert.ok(pullAt > loopStart)
    assert.ok(completeAt > pullAt)
  })

  it('promotes unanswered plan asks only on cap or incomplete', () => {
    assert.equal(
      shouldPromoteUnansweredLiveAsk({
        finishedViaFinish: false,
        awaitingUser: false,
        endReason: 'effort_cap',
      }),
      true,
    )
    assert.equal(
      shouldPromoteUnansweredLiveAsk({
        finishedViaFinish: false,
        awaitingUser: false,
        endReason: 'incomplete',
      }),
      true,
    )
    assert.equal(
      shouldPromoteUnansweredLiveAsk({
        finishedViaFinish: true,
        awaitingUser: false,
        endReason: 'finished',
      }),
      false,
    )
    assert.equal(
      shouldPromoteUnansweredLiveAsk({
        finishedViaFinish: false,
        awaitingUser: true,
        endReason: 'awaiting_user',
      }),
      false,
    )
  })
})
