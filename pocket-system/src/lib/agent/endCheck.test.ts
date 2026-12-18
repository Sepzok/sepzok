import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import '../llm/aiProviders.ts'
import {
  APP_FINISH_NOW_HINT,
  APP_INCOMPLETE_HINT,
  applyEndCheckHeuristics,
  incompleteHint,
  looksLikeUserQuestion,
  shouldSkipEndCheck,
} from './endCheck.ts'
import { FINISH_NOW_HINT_EN } from './kernel/loopDecide.ts'

describe('looksLikeUserQuestion', () => {
  it('detects Chinese question marks and choice phrases', () => {
    assert.equal(looksLikeUserQuestion('要显示客户名称还是公司简称？'), true)
    assert.equal(looksLikeUserQuestion('请选择一种布局'), true)
    assert.equal(looksLikeUserQuestion('已经改好列表了'), false)
  })
})

describe('applyEndCheckHeuristics', () => {
  it('blocks complete when mutated without preview', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: false,
          lastPreviewUnsupported: false,
          assistantText: '差不多了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('routes questioning prose to awaiting_user when mutated without preview', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: false,
          lastPreviewUnsupported: false,
          assistantText: '要横屏还是竖屏？',
        },
        'complete',
      ),
      'awaiting_user',
    )
  })

  it('blocks complete after mutate even when preview and tests ok', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          hasRunnableTests: true,
          hasUiTests: true,
          lastRunTestsOk: true,
          lastRunTestsUnsupported: false,
          lastRunTestsSuite: 'ui',
          assistantText: '列表做好了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('blocks complete after mutate even when preview ok and no tests', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          assistantText: '列表做好了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('keeps non-app complete when preview ok without finish', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'skin',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          assistantText: '这一轮好了',
        },
        'complete',
      ),
      'complete',
    )
  })

  it('blocks complete when tests exist but run_tests not ok', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          hasRunnableTests: true,
          hasUiTests: true,
          lastRunTestsOk: false,
          lastRunTestsUnsupported: false,
          assistantText: '列表做好了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('blocks complete when only partial suite ran', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          hasRunnableTests: true,
          hasUiTests: true,
          hasUnitTests: true,
          lastRunTestsOk: true,
          lastRunTestsUnsupported: false,
          lastRunTestsSuite: 'ui',
          assistantText: '列表做好了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('still blocks complete when tests ok with suite=all until finish', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          hasRunnableTests: true,
          hasUiTests: true,
          hasUnitTests: true,
          lastRunTestsOk: true,
          lastRunTestsUnsupported: false,
          lastRunTestsSuite: 'all',
          assistantText: '列表做好了',
        },
        'complete',
      ),
      'incomplete',
    )
  })

  it('routes a question to awaiting_user even after preview passed', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: true,
          lastPreviewCheckOk: true,
          lastPreviewUnsupported: false,
          assistantText: '要横屏还是竖屏？',
        },
        'complete',
      ),
      'awaiting_user',
    )
  })

  it('allows complete for unmutated Q&A', () => {
    assert.equal(
      applyEndCheckHeuristics(
        {
          studioMode: 'app',
          workspaceMutated: false,
          lastPreviewCheckOk: false,
          lastPreviewUnsupported: false,
          assistantText: '用本地存储即可',
        },
        'complete',
      ),
      'complete',
    )
  })
})

describe('incompleteHint', () => {
  it('asks for finish immediately when preview already passed', () => {
    assert.equal(incompleteHint('app', true, false), APP_FINISH_NOW_HINT)
    assert.match(APP_FINISH_NOW_HINT, /立刻调用 finish/)
    assert.doesNotMatch(APP_FINISH_NOW_HINT, /须 check_preview/)
    assert.doesNotMatch(APP_FINISH_NOW_HINT, /点「改应用」|下次怎么改|Edit app/)
    assert.doesNotMatch(FINISH_NOW_HINT_EN, /Edit app|how to change it next/)
  })

  it('keeps preview-then-finish copy when preview is not ready', () => {
    assert.equal(incompleteHint('app', false, false), APP_INCOMPLETE_HINT)
    assert.match(APP_INCOMPLETE_HINT, /todo\/doing 未关不能 finish/)
  })

  it('does not ask for finish-now when tests still block', () => {
    assert.equal(incompleteHint('app', true, true), APP_INCOMPLETE_HINT)
  })
})

describe('shouldSkipEndCheck', () => {
  it('skips pure Q&A and finish/ask paths', () => {
    assert.equal(
      shouldSkipEndCheck({
        workspaceMutated: false,
        hasAssistantText: true,
        finishedViaFinishTool: false,
        awaitingUser: false,
      }),
      true,
    )
    assert.equal(
      shouldSkipEndCheck({
        workspaceMutated: true,
        hasAssistantText: true,
        finishedViaFinishTool: true,
        awaitingUser: false,
      }),
      true,
    )
    assert.equal(
      shouldSkipEndCheck({
        workspaceMutated: true,
        hasAssistantText: false,
        finishedViaFinishTool: false,
        awaitingUser: false,
      }),
      false,
    )
  })
})

describe('after_usable copy', () => {
  it('tells the checker first version may omit tests', () => {
    const src = readFileSync(new URL('./endCheck.ts', import.meta.url), 'utf8')
    assert.match(src, /空白起始页做出第一版可以不写测试/)
    assert.match(src, /本轮开始已是可用应用/)
    assert.equal(incompleteHint('app', true, false), APP_FINISH_NOW_HINT)
    assert.equal(incompleteHint('app', true, true), APP_INCOMPLETE_HINT)
  })
})
