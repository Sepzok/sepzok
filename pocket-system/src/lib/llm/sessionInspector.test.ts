import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage, PocketApp, TokenUsage } from '../../types'
import type { HarnessChatSession } from '../harness/types'
import { ONDEVICE_MODEL_MINICPM5_2B_ID, ONDEVICE_PROVIDER_ID } from './ondevice/ids.ts'
import {
  cacheHitRate,
  collectSessionInspectorRows,
  llmTraceCandidateIds,
  formatCacheHitRate,
  formatInspectorAppLabel,
  formatInspectorSessionTitle,
  inspectorAppPresence,
  resolveInspectorSessionTitle,
  inspectorProviderLabel,
  inspectorSessionListRows,
  inspectorShouldCollapseFileBody,
  recordedSessionId,
  rememberSessionModelList,
  rememberSessionModels,
  sessionIdentityFromDispatch,
  sumInspectorUsage,
  type SessionInspectorRow,
} from './sessionInspector.ts'

function usage(partial: Partial<TokenUsage> = {}): TokenUsage {
  return {
    promptTokens: 100,
    completionTokens: 20,
    totalTokens: 120,
    ...partial,
  }
}

function msg(
  role: ChatMessage['role'],
  content: string,
): ChatMessage {
  return {
    id: `${role}-${content}`,
    role,
    content,
    createdAt: 1,
    kind: 'chat',
  }
}

function app(partial: Partial<PocketApp>): PocketApp {
  return {
    id: 'app-1',
    name: '待办',
    description: '',
    files: {},
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 10,
    ...partial,
  }
}

function session(partial: Partial<HarnessChatSession>): HarnessChatSession {
  return {
    id: 'hs-1',
    source: 'studio',
    appId: 'app-1',
    title: '归档会话',
    messages: [{ role: 'user', content: '做一个待办' }],
    status: 'archived',
    createdAt: 1,
    updatedAt: 5,
    analyzedThrough: 1,
    ...partial,
  }
}

describe('llmTraceCandidateIds', () => {
  it('tries the row id, same-app harness ids, then live:appId', () => {
    assert.deepEqual(
      llmTraceCandidateIds(
        { id: 'live:app-1', appId: 'app-1' },
        ['hs-keep', 'live:app-1'],
      ),
      ['live:app-1', 'hs-keep'],
    )
    assert.deepEqual(llmTraceCandidateIds({ id: 'hs-1', appId: 'app-1' }), [
      'hs-1',
      'live:app-1',
    ])
  })
})

describe('recordedSessionId / inspectorProviderLabel', () => {
  it('treats empty or whitespace as missing', () => {
    assert.equal(recordedSessionId(undefined), undefined)
    assert.equal(recordedSessionId(''), undefined)
    assert.equal(recordedSessionId('   '), undefined)
    assert.equal(recordedSessionId('byok_deepseek'), 'byok_deepseek')
  })

  it('labels a recorded provider id without inventing a default', () => {
    const providers = [{ id: 'byok_deepseek', name: 'DeepSeek' }]
    assert.equal(inspectorProviderLabel(undefined, providers), '')
    assert.equal(inspectorProviderLabel('  ', providers), '')
    assert.equal(
      inspectorProviderLabel('byok_deepseek', providers),
      'DeepSeek',
    )
    assert.equal(
      inspectorProviderLabel('removed-provider', providers),
      'removed-provider',
    )
  })
})

describe('sessionIdentityFromDispatch', () => {
  it('records MiniCPM from dispatch and ignores empty returns', () => {
    const stamped = sessionIdentityFromDispatch(
      { sessionModel: 'qwen-plus', sessionModels: ['qwen-plus'], sessionProviderId: 'pocket_official' },
      { model: ONDEVICE_MODEL_MINICPM5_2B_ID, providerId: ONDEVICE_PROVIDER_ID },
    )
    assert.equal(stamped.sessionModel, ONDEVICE_MODEL_MINICPM5_2B_ID)
    assert.deepEqual(stamped.sessionModels, ['qwen-plus', ONDEVICE_MODEL_MINICPM5_2B_ID])
    assert.equal(stamped.sessionProviderId, ONDEVICE_PROVIDER_ID)
    const empty = sessionIdentityFromDispatch(stamped, { model: '', providerId: '  ' })
    assert.equal(empty.sessionModel, ONDEVICE_MODEL_MINICPM5_2B_ID)
    assert.equal(empty.sessionProviderId, ONDEVICE_PROVIDER_ID)
  })
})

describe('rememberSessionModels', () => {
  it('starts a list and moves last-used to the end', () => {
    assert.deepEqual(rememberSessionModels(undefined, 'flash'), ['flash'])
    assert.deepEqual(rememberSessionModels(['flash'], 'pro'), ['flash', 'pro'])
    assert.deepEqual(rememberSessionModels(['flash', 'pro'], 'flash'), [
      'pro',
      'flash',
    ])
    assert.deepEqual(rememberSessionModels(['flash'], 'flash'), ['flash'])
    assert.equal(rememberSessionModels(undefined, '  '), undefined)
  })

  it('rememberSessionModelList pins last-used at the end', () => {
    assert.deepEqual(
      rememberSessionModelList(['flash', 'pro'], ['pro', 'flash'], 'flash'),
      ['pro', 'flash'],
    )
    assert.deepEqual(
      rememberSessionModelList(['flash', 'pro'], undefined, 'flash'),
      ['pro', 'flash'],
    )
  })
})

describe('cacheHitRate', () => {
  it('returns null without cache fields', () => {
    assert.equal(cacheHitRate(usage()), null)
    assert.equal(formatCacheHitRate(usage()), null)
  })

  it('computes hit / (hit + miss)', () => {
    const u = usage({ cacheHitTokens: 80, cacheMissTokens: 20 })
    assert.equal(cacheHitRate(u), 0.8)
    assert.equal(formatCacheHitRate(u), '80%')
  })
})

describe('resolveInspectorSessionTitle', () => {
  it('uses the Session details app name instead of 未命名会话', () => {
    assert.equal(resolveInspectorSessionTitle('待办', '未命名会话'), '待办')
    assert.equal(resolveInspectorSessionTitle(' 记账 ', '做一个待办'), '记账')
    assert.equal(resolveInspectorSessionTitle('', '未命名会话'), '未命名会话')
    assert.equal(resolveInspectorSessionTitle('', '做一个待办'), '做一个待办')
  })
})

function labelT(
  key: string,
  params?: Record<string, string | number>,
): string {
  if (key === 'settings.sessions.appDeleted') return `${params?.name}（已删除）`
  if (key === 'settings.sessions.appDeletedUnknown') return '已删除'
  return key
}

describe('inspectorAppPresence / formatInspectorAppLabel', () => {
  it('marks a missing app deleted and never uses the app id as the name', () => {
    const presence = inspectorAppPresence(undefined, '做一个待办')
    assert.equal(presence.appDeleted, true)
    assert.equal(presence.appName, '做一个待办')
    assert.equal(
      formatInspectorAppLabel(presence.appName, presence.appDeleted, labelT),
      '做一个待办（已删除）',
    )
  })

  it('keeps the archived app name and marks it deleted', () => {
    const presence = inspectorAppPresence(
      { name: '待办', archivedAt: 10 },
      '未命名会话',
    )
    assert.equal(presence.appDeleted, true)
    assert.equal(presence.appName, '待办')
    assert.equal(
      formatInspectorSessionTitle(presence, '未命名会话', labelT),
      '待办（已删除）',
    )
  })

  it('leaves a live app unmarked', () => {
    const presence = inspectorAppPresence({ name: '待办' }, '做一个待办')
    assert.equal(presence.appDeleted, false)
    assert.equal(presence.appName, '待办')
    assert.equal(formatInspectorSessionTitle(presence, '做一个待办', labelT), '待办')
    assert.doesNotMatch(
      formatInspectorAppLabel(presence.appName, presence.appDeleted, labelT),
      /已删除/,
    )
  })

  it('keeps deleted-app sessions out of the default list', () => {
    const live = {
      id: 'live',
      appDeleted: false,
    } as SessionInspectorRow
    const gone = {
      id: 'gone',
      appDeleted: true,
    } as SessionInspectorRow
    assert.deepEqual(
      inspectorSessionListRows([live, gone], 'active').map((row) => row.id),
      ['live'],
    )
    assert.deepEqual(
      inspectorSessionListRows([live, gone], 'deleted').map((row) => row.id),
      ['gone'],
    )
  })

  it('uses 已删除 when the purged session has no useful title', () => {
    const presence = inspectorAppPresence(undefined, '未命名会话')
    assert.equal(presence.appDeleted, true)
    assert.equal(presence.appName, '')
    assert.equal(formatInspectorAppLabel('', true, labelT), '已删除')
  })
})

describe('collectSessionInspectorRows', () => {
  it('lists live apps and archived sessions, merging the same id', () => {
    const live = app({
      messages: [msg('user', '继续改样式'), msg('assistant', '好')],
      sessionUsage: usage({ promptTokens: 200, totalTokens: 220 }),
      sessionModel: 'deepseek-v4-flash',
      sessionProviderId: 'byok',
      harnessSession: { id: 'hs-1', analyzedThrough: 2 },
      updatedAt: 20,
    })
    const archived = session({
      usage: usage({ promptTokens: 50, totalTokens: 70 }),
      model: 'deepseek-v4-pro',
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [archived],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.id, 'hs-1')
    assert.equal(rows[0]?.status, 'current')
    assert.equal(rows[0]?.model, 'deepseek-v4-flash')
    assert.equal(rows[0]?.providerId, 'byok')
    assert.equal(rows[0]?.usage?.promptTokens, 200)
    assert.equal(rows[0]?.appName, '待办')
    assert.equal(rows[0]?.title, '待办')
    assert.equal(rows[0]?.appDeleted, false)
  })

  it('marks a purged app deleted and does not use the app id as the name', () => {
    const rows = collectSessionInspectorRows({
      apps: [],
      sessions: [session({ appId: 'gone-app', title: '做一个待办' })],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.appDeleted, true)
    assert.equal(rows[0]?.appName, '做一个待办')
    assert.notEqual(rows[0]?.appName, 'gone-app')
    assert.notEqual(rows[0]?.title, 'gone-app')
  })

  it('marks a recently deleted app deleted and keeps the name', () => {
    const rows = collectSessionInspectorRows({
      apps: [app({ archivedAt: 99 })],
      sessions: [session({ title: '未命名会话' })],
    })
    assert.equal(rows[0]?.appDeleted, true)
    assert.equal(rows[0]?.appName, '待办')
    assert.equal(rows[0]?.title, '待办')
  })

  it('titles archived sessions with the app name when the stored title is unnamed', () => {
    const rows = collectSessionInspectorRows({
      apps: [app({})],
      sessions: [session({ title: '未命名会话' })],
    })
    assert.equal(rows[0]?.title, '待办')
    assert.equal(rows[0]?.appName, '待办')
  })

  it('exposes archived model and provider when the session recorded them', () => {
    const rows = collectSessionInspectorRows({
      apps: [],
      sessions: [
        session({
          model: 'deepseek-v4-pro',
          models: ['deepseek-v4-flash', 'deepseek-v4-pro'],
          providerId: 'byok_deepseek',
        }),
      ],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.model, 'deepseek-v4-pro')
    assert.deepEqual(rows[0]?.models, ['deepseek-v4-flash', 'deepseek-v4-pro'])
    assert.equal(rows[0]?.providerId, 'byok_deepseek')
  })

  it('leaves model and provider unset on older archives that never recorded them', () => {
    const rows = collectSessionInspectorRows({
      apps: [],
      sessions: [session({ model: '  ', providerId: '' })],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.model, undefined)
    assert.equal(rows[0]?.providerId, undefined)
  })

  it('keeps a separate archive when the live app has a new pointer', () => {
    const live = app({
      messages: [msg('user', '新对话')],
      sessionUsage: usage(),
      sessionModel: 'deepseek-v4-flash',
      harnessSession: { id: 'hs-2', analyzedThrough: 0 },
      updatedAt: 30,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [session({ id: 'hs-1' })],
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.id, 'hs-2')
    assert.equal(rows[0]?.status, 'current')
    assert.equal(rows[1]?.id, 'hs-1')
    assert.equal(rows[1]?.status, 'archived')
  })

  it('merges pointerless live onto the latest completed session', () => {
    const live = app({
      messages: [msg('user', '继续改样式'), msg('assistant', '好')],
      sessionUsage: usage({ promptTokens: 200, totalTokens: 220 }),
      sessionModel: 'deepseek-v4-flash',
      updatedAt: 20,
    })
    const completed = session({
      id: 'hs-1',
      status: 'completed',
      usage: usage({ promptTokens: 200, totalTokens: 220 }),
      model: 'deepseek-v4-flash',
      updatedAt: 18,
    })
    const older = session({
      id: 'hs-0',
      status: 'completed',
      usage: usage({ promptTokens: 10, totalTokens: 12 }),
      updatedAt: 2,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [completed, older],
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.id, 'hs-1')
    assert.equal(rows[0]?.status, 'current')
    assert.equal(rows[0]?.usage?.promptTokens, 200)
    assert.equal(rows[1]?.id, 'hs-0')
    const sum = sumInspectorUsage(rows)
    assert.equal(sum?.promptTokens, 210)
  })

  it('does not merge pointerless live onto an archived session', () => {
    const live = app({
      messages: [msg('user', '新对话')],
      sessionUsage: usage({ promptTokens: 30, totalTokens: 40 }),
      sessionModel: 'deepseek-v4-flash',
      updatedAt: 30,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [session({ id: 'hs-1', status: 'archived' })],
    })
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.id, 'live:app-1')
    assert.equal(rows[0]?.status, 'current')
    assert.equal(rows[1]?.id, 'hs-1')
    assert.equal(rows[1]?.status, 'archived')
  })

  it('keeps archived provider when live has none', () => {
    const live = app({
      messages: [msg('user', '继续')],
      sessionModel: 'deepseek-v4-flash',
      harnessSession: { id: 'hs-1', analyzedThrough: 1 },
      updatedAt: 20,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [
        session({
          model: 'deepseek-v4-pro',
          providerId: 'byok_deepseek',
        }),
      ],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.model, 'deepseek-v4-flash')
    assert.equal(rows[0]?.providerId, 'byok_deepseek')
  })

  it('lists a live app that only recorded a provider', () => {
    const rows = collectSessionInspectorRows({
      apps: [app({ sessionProviderId: 'byok_deepseek', updatedAt: 12 })],
      sessions: [],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.providerId, 'byok_deepseek')
    assert.equal(rows[0]?.model, undefined)
  })

  it('skips empty apps with no usage', () => {
    const rows = collectSessionInspectorRows({
      apps: [app({ messages: [] })],
      sessions: [],
    })
    assert.deepEqual(rows, [])
  })

  it('keeps tool/status/ask rows and the continue stop reason', () => {
    const live = app({
      messages: [
        msg('user', '做一个待办'),
        {
          id: 'st',
          role: 'system',
          content: '回复被截断，已抢救 1 个调用',
          createdAt: 2,
          kind: 'status',
        },
        {
          id: 'tool',
          role: 'assistant',
          content: '没做成预览',
          createdAt: 3,
          kind: 'tool',
          detail: '工具 check_preview\n错误\nReferenceError: x is not defined',
        },
      ],
      pendingContinue: {
        reason: 'incomplete',
        lastUserPrompt: '做一个待办',
        lastAssistant: '预览还没过',
        stoppedAt: 20,
      },
      sessionDiagnostics: {
        stop: {
          reason: 'incomplete',
          message: '预览还没过',
          at: 20,
        },
        errors: [
          {
            at: 3,
            source: 'tool',
            text: '没做成预览',
            raw: 'ReferenceError: x is not defined',
          },
        ],
      },
      updatedAt: 20,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [],
    })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.diagnostics?.stop?.reason, 'incomplete')
    assert.ok((rows[0]?.errorCount ?? 0) >= 1)
    assert.equal(rows[0]?.messages.some((m) => m.kind === 'tool' && m.error), true)
    assert.equal(rows[0]?.messages.some((m) => m.kind === 'status'), true)
    assert.ok(
      rows[0]?.diagnostics?.errors.some((e) =>
        /ReferenceError/.test(`${e.raw || ''} ${e.text}`),
      ),
    )
  })

  it('rebuilds errors from live messages even when a snapshot already exists', () => {
    const live = app({
      messages: [
        msg('user', '做一个待办'),
        {
          id: 'tool',
          role: 'assistant',
          content: '没做成预览',
          createdAt: 3,
          kind: 'tool',
          detail: '工具 check_preview\n错误\nReferenceError: x is not defined',
        },
      ],
      sessionDiagnostics: {
        stop: { reason: 'incomplete', message: '还没做完', at: 10 },
        errors: [],
      },
      updatedAt: 20,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [],
    })
    assert.equal(rows[0]?.diagnostics?.stop?.reason, 'incomplete')
    assert.equal(rows[0]?.errorCount, 1)
    assert.match(rows[0]?.diagnostics?.errors[0]?.raw || '', /ReferenceError/)
  })

  it('folds matching journal errors into the session', () => {
    const live = app({
      messages: [msg('user', '做一个待办')],
      sessionModel: 'deepseek-v4-flash',
      createdAt: 10,
      updatedAt: 20,
    })
    const rows = collectSessionInspectorRows({
      apps: [live],
      sessions: [],
      issues: [
        {
          id: 'j1',
          ts: 15,
          kind: 'agent_loop',
          level: 'error',
          appId: 'app-1',
          message: 'HTTP 503 from provider',
          tags: ['agent'],
          count: 1,
        },
      ],
    })
    assert.equal(rows[0]?.errorCount, 1)
    assert.equal(rows[0]?.diagnostics?.errors[0]?.source, 'agent')
    assert.match(rows[0]?.diagnostics?.errors[0]?.text || '', /HTTP 503/)
  })
})

describe('sumInspectorUsage', () => {
  it('adds usage across rows and ignores missing', () => {
    const sum = sumInspectorUsage([
      { usage: usage({ promptTokens: 10, completionTokens: 2, totalTokens: 12 }) },
      { usage: undefined },
      { usage: usage({ promptTokens: 5, completionTokens: 3, totalTokens: 8 }) },
    ])
    assert.equal(sum?.promptTokens, 15)
    assert.equal(sum?.completionTokens, 5)
    assert.equal(sum?.totalTokens, 20)
  })
})

describe('inspectorShouldCollapseFileBody', () => {
  it('collapses read/write/edit file dumps', () => {
    assert.equal(
      inspectorShouldCollapseFileBody('工具 read_file\n结果\nconst x = 1'),
      true,
    )
    assert.equal(
      inspectorShouldCollapseFileBody(
        '工具 write_file\n参数 {"path":"a.js","content":"x"}',
      ),
      true,
    )
    assert.equal(
      inspectorShouldCollapseFileBody('Tool edit_file\nArgs {"path":"a.js"}'),
      true,
    )
    assert.equal(
      inspectorShouldCollapseFileBody('syntax dump', 'write_file'),
      true,
    )
  })

  it('leaves other tool dumps open', () => {
    assert.equal(
      inspectorShouldCollapseFileBody(
        '工具 check_preview\n错误\nReferenceError: x',
      ),
      false,
    )
    assert.equal(inspectorShouldCollapseFileBody('工具 grep_file\n结果\na:1'), false)
    assert.equal(inspectorShouldCollapseFileBody(''), false)
    assert.equal(inspectorShouldCollapseFileBody(undefined), false)
  })
})
