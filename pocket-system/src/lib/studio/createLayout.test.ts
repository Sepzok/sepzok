import { readStudioAgentRunSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { appWorkHint } from '../agent/runners/hints.ts'
import type { WorkspaceState } from '../agent/tools/types.ts'
import { setLocaleForTests, t } from '../i18n/runtime.ts'
import {
  applyHostFeedbackAsk,
  contentHasPersistLogic,
  dispatchEmptyCreateSend,
  hasPreviewableCreateLayout,
  hostAskNameCandidates,
  isCreateLayoutOnly,
  isPlaceholderCreateAppName,
  planEmptyCreateGates,
  resolveHostFeedbackAppName,
  resolveHostFeedbackQuestion,
  shouldHoldCreateBrief,
  titleFromCreateHtml,
  upsertHostFeedbackAskMessage,
} from './createLayout.ts'

describe('host feedback copy', () => {
  it('keeps the agent question and does not rewrite it into a layout ask', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      resolveHostFeedbackQuestion({
        purpose: 'feedback',
        agentQuestion: '先看看这一版版面，还要改什么？',
        appName: '记花销',
      }),
      '先看看这一版版面，还要改什么？',
    )
    assert.equal(
      resolveHostFeedbackQuestion({
        purpose: 'choice',
        agentQuestion: '红还是蓝？',
      }),
      '红还是蓝？',
    )
    const fallback = resolveHostFeedbackQuestion({
      purpose: 'feedback',
      appName: '记花销',
    })
    assert.equal(fallback, t('studio.ask.previewQuestion', { name: '记花销' }))
    setLocaleForTests('en')
    const enOwn = resolveHostFeedbackQuestion({
      purpose: 'feedback',
      appName: 'Focus tomato',
      agentQuestion: '版面可以吗？',
    })
    assert.equal(enOwn, '版面可以吗？')
    assert.doesNotMatch(enOwn, /Take a look/)
    setLocaleForTests('zh-CN')
  })

  it('stamps host accept labels without a layoutAsk flag', () => {
    setLocaleForTests('zh-CN')
    const ask = applyHostFeedbackAsk(
      { question: '先看看预览，还要改什么？', purpose: 'feedback' },
      {
        accept: '就这样',
        continueEdit: '继续说要改的',
        appName: '记花销',
        tr: t,
      },
    )
    assert.equal(ask.acceptLabel, '就这样')
    assert.equal(ask.continueEditLabel, '继续说要改的')
    assert.equal(ask.question, '先看看预览，还要改什么？')
    assert.equal('layoutAsk' in ask, false)
    setLocaleForTests('zh-CN')
  })
})

describe('resolveHostFeedbackAppName', () => {
  it('skips untitled placeholders and uses the html title or idea', () => {
    setLocaleForTests('zh-CN')
    assert.equal(isPlaceholderCreateAppName('未命名应用', t), true)
    assert.equal(isPlaceholderCreateAppName('Untitled app', t), true)
    assert.equal(isPlaceholderCreateAppName('记花销', t), false)
    assert.equal(
      resolveHostFeedbackAppName({ names: ['未命名应用'], tr: t }),
      t('studio.ask.appFallback'),
    )
    assert.equal(
      titleFromCreateHtml({
        'index.html': '<main><h1>记花销</h1></main>',
      }),
      '记花销',
    )
    assert.deepEqual(
      hostAskNameCandidates({
        name: '未命名应用',
        files: { 'index.html': '<main><h1>记花销</h1></main>' },
        messages: [
          { role: 'assistant', kind: 'idea', content: '记花销\n能加一笔和看合计' },
        ],
      }),
      ['未命名应用', '记花销', '记花销'],
    )
    setLocaleForTests('en')
    assert.equal(
      resolveHostFeedbackAppName({ names: ['Untitled app'], tr: t }),
      t('studio.ask.appFallback'),
    )
    setLocaleForTests('zh-CN')
  })
})

describe('upsertHostFeedbackAskMessage', () => {
  it('rewrites only this turn’s improvised agent ask', () => {
    const agent = {
      kind: 'ask',
      content: '先看看这个单位转换器的预览，还要改什么吗？',
    }
    const next = upsertHostFeedbackAskMessage([agent], {
      agentQuestion: agent.content,
      displayQuestion: '先试试「单位转换器」。可以就留下，要改直接说。',
      append: (question) => ({ kind: 'ask', content: question }),
    })
    assert.equal(next.length, 1)
    assert.equal(
      next[0]?.content,
      '先试试「单位转换器」。可以就留下，要改直接说。',
    )
  })

  it('appends when the last ask is a different question', () => {
    const earlier = {
      kind: 'ask',
      content: '标题用红还是蓝？',
    }
    const next = upsertHostFeedbackAskMessage([earlier], {
      agentQuestion: '先看看预览，还要改什么？',
      displayQuestion: '先试试「单位转换器」。可以就留下，要改直接说。',
      append: (question) => ({ kind: 'ask', content: question }),
    })
    assert.equal(next.length, 2)
    assert.equal(next[0]?.content, earlier.content)
    assert.equal(
      next[1]?.content,
      '先试试「单位转换器」。可以就留下，要改直接说。',
    )
  })
})

describe('persist helpers are not write gates', () => {
  const layoutFiles = {
    'index.html': '<main id="board"><h1>记花销</h1><p>还没有记录</p></main>',
    'styles.css': 'body{}',
    'main.js': 'function renderEmpty() {}',
  }

  it('detects persist tokens without rejecting writes', () => {
    assert.equal(contentHasPersistLogic('localStorage.setItem("a", "1")'), true)
    assert.equal(contentHasPersistLogic('const db = indexedDB'), false)
    assert.equal(contentHasPersistLogic('IndexedDB'), true)
    assert.equal(contentHasPersistLogic("import './store.js'"), true)
    assert.equal(contentHasPersistLogic('<main>还没有记录</main>'), false)
    assert.equal(isCreateLayoutOnly(layoutFiles), true)
    assert.equal(
      isCreateLayoutOnly({
        'index.html': '<main>记花销</main>',
        'main.js': 'localStorage.setItem("pocket.expense", "[]")',
      }),
      false,
    )
  })

  it('workHint asks for a usable first version, not a layout stay', () => {
    const hint = appWorkHint(
      {
        files: layoutFiles,
        meta: { name: '记花销', description: '', entry: 'index.html' },
      } as unknown as WorkspaceState,
      2048,
    )
    assert.match(hint, /一轮做完/)
    assert.doesNotMatch(hint, /版面未确认/)
    assert.doesNotMatch(hint, /只写 HTML\/CSS/)
    assert.doesNotMatch(hint, /CREATE_LAYOUT_STAY_HINT|空应用第一轮只/)
    assert.doesNotMatch(hint, /LAYOUT_PERSIST_WRITE_REJECTED/)
  })

  it('treats a non-starter html as previewable', () => {
    assert.equal(hasPreviewableCreateLayout(undefined), false)
    assert.equal(hasPreviewableCreateLayout({}), false)
    assert.equal(
      hasPreviewableCreateLayout({
        'index.html':
          '<main id="app" data-pocket-empty-starter="1"><h1>x</h1><p>hint</p></main>',
      }),
      false,
    )
    assert.equal(
      hasPreviewableCreateLayout({
        'index.html': '<main id="app"><h1>记花销</h1><button>开始</button></main>',
      }),
      true,
    )
  })
})

describe('planEmptyCreateGates', () => {
  it('turns off wrap, brief, guide, layout, and prefs for asIdea', () => {
    const idea = planEmptyCreateGates({
      asIdea: true,
      skipBrief: true,
      skipCustomWrap: true,
      emptyFirstCreate: true,
    })
    assert.deepEqual(idea, {
      skipBrief: true,
      skipCustomWrap: true,
      attachGuide: false,
      skipGuide: true,
      stampLayout: false,
      injectEmptyPrefs: false,
    })
  })

  it('does not stamp a layout gate when skipBrief is set without asIdea', () => {
    const start = planEmptyCreateGates({
      skipBrief: true,
      skipCustomWrap: true,
      emptyFirstCreate: true,
    })
    assert.deepEqual(start, {
      skipBrief: true,
      skipCustomWrap: true,
      attachGuide: true,
      skipGuide: false,
      stampLayout: false,
      injectEmptyPrefs: true,
    })
  })

  it('does not attach guide or prefs on a typed empty-create send', () => {
    const typed = planEmptyCreateGates({
      emptyFirstCreate: true,
    })
    assert.deepEqual(typed, {
      skipBrief: true,
      skipCustomWrap: true,
      attachGuide: false,
      skipGuide: false,
      stampLayout: false,
      injectEmptyPrefs: false,
    })
  })

  it('does not treat skipBrief alone as asIdea', () => {
    const idea = planEmptyCreateGates({
      asIdea: true,
      emptyFirstCreate: true,
    })
    const start = planEmptyCreateGates({
      skipBrief: true,
      emptyFirstCreate: true,
    })
    assert.equal(idea.attachGuide, false)
    assert.equal(start.attachGuide, true)
    assert.equal(idea.stampLayout, false)
    assert.equal(start.stampLayout, false)
    assert.notDeepEqual(idea, start)
  })
})

describe('empty create send', () => {
  it('never holds a brief card for typed send', () => {
    assert.equal(
      shouldHoldCreateBrief({
        emptyCreate: true,
        briefDone: false,
      }),
      false,
    )
    assert.equal(
      shouldHoldCreateBrief({
        emptyCreate: true,
        skipBrief: true,
        briefDone: false,
      }),
      false,
    )
    let brief = 0
    let agent = 0
    assert.equal(
      dispatchEmptyCreateSend({
        emptyCreate: true,
        briefDone: false,
        onBrief: () => {
          brief += 1
        },
        onAgent: () => {
          agent += 1
        },
      }),
      'agent',
    )
    assert.equal(
      dispatchEmptyCreateSend({
        emptyCreate: true,
        skipBrief: true,
        briefDone: false,
        onBrief: () => {
          brief += 1
        },
        onAgent: () => {
          agent += 1
        },
      }),
      'agent',
    )
    assert.equal(brief, 0)
    assert.equal(agent, 2)
  })
})

describe('removed layout gates', () => {
  it('does not reintroduce write reject, confirm_layout, or stay hints', () => {
    const layout = readFileSync(new URL('./createLayout.ts', import.meta.url), 'utf8')
    const hints = readFileSync(
      new URL('../agent/runners/hints.ts', import.meta.url),
      'utf8',
    )
    const appAgent = readFileSync(
      new URL('../agent/prompts/appAgent.ts', import.meta.url),
      'utf8',
    )
    const run = readStudioAgentRunSource()
    for (const src of [layout, hints, appAgent, run]) {
      assert.doesNotMatch(src, /LAYOUT_PERSIST_WRITE_REJECTED/)
      assert.doesNotMatch(src, /CREATE_LAYOUT_STAY_HINT/)
      assert.doesNotMatch(src, /空应用第一轮只/)
      assert.doesNotMatch(src, /confirmCreateLayout/)
      assert.doesNotMatch(src, /assertLayoutAllowsWrite/)
      assert.doesNotMatch(src, /ensureCreateLayoutAsk/)
      assert.doesNotMatch(src, /resolveLayoutGateOnSend/)
    }
    assert.match(run, /planEmptyCreateGates\(/)
    assert.match(run, /onDeviceModelId: runModel/)
    assert.match(run, /resolveStudioRunModel\(/)
    assert.match(run, /settingsForLocalAppCreate\(/)
    assert.match(run, /withResolvedModel\(/)
    assert.match(run, /sessionIdentityFromDispatch\(/)
    assert.ok(
      run.indexOf('sessionIdentityFromDispatch') < run.indexOf('await harness.run'),
    )
    assert.doesNotMatch(run, /result\.model\?\.trim\(\) \|\| current\.sessionModel/)
    assert.doesNotMatch(run, /rememberSessionModels\(\s*current\.sessionModels,\s*result\.model/)
    assert.match(run, /prefsForStandaloneHtml\(/)
    assert.match(run, /!override\?\.asIdea/)
    assert.match(run, /gates\.skipGuide/)
    assert.doesNotMatch(run, /gates\.stampLayout\s*=\s*true/)
    assert.doesNotMatch(run, /sidecarClassifyEnum/)
    assert.doesNotMatch(run, /installLayoutWakeAsk/)
    const desktop = readFileSync(
      new URL('../../../scripts/lib/sepzok-data-studio-prompt.md', import.meta.url),
      'utf8',
    )
    assert.doesNotMatch(desktop, /空应用第一轮只/)
    assert.doesNotMatch(desktop, /确认版面后再/)
  })
})
