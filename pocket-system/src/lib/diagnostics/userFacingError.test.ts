import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { t } from '../i18n/runtime.ts'
import { clearIssueJournal, listIssues } from './issueJournal.ts'
import {
  isUserQuotaSoftMessage,
  TECHNICAL_ERROR_DETAIL_MAX,
  recordAndKeepMessage,
  recordAndSoftMessage,
  recordAndSoftParts,
  softErrorMessage,
  technicalErrorDetail,
} from './userFacingError.ts'

describe('softErrorMessage', () => {
  it('maps abort to stopped', () => {
    const err = new DOMException('Aborted', 'AbortError')
    assert.match(softErrorMessage(err), /停止|Stopped/i)
  })

  it('maps connection abort to network, not stopped', () => {
    const msg = softErrorMessage(new Error('Software caused connection abort'))
    assert.match(msg, /网络|Network/i)
    assert.doesNotMatch(msg, /停止|Stopped/i)
    assert.doesNotMatch(msg, /Software caused/i)
    assert.match(
      softErrorMessage(new Error('unexpected end of stream')),
      /网络|Network/i,
    )
  })

  it('does not treat arbitrary abort-in-text as user stop', () => {
    const msg = softErrorMessage(new Error('operation aborted by peer reset'))
    assert.doesNotMatch(msg, /停止|Stopped/i)
  })

  it('maps official AI budget timeout to timeout, not stopped', () => {
    const msg = softErrorMessage(
      new Error('官方 AI 响应超时或中断，请稍后重试。'),
    )
    assert.match(msg, /官方 AI|Official AI/i)
    assert.match(msg, /超时|timeout|interrupted|中断/i)
    assert.doesNotMatch(msg, /停止|Stopped/i)
  })

  it('maps network-ish text', () => {
    assert.match(softErrorMessage(new Error('Failed to fetch')), /网络|Network/i)
    assert.match(
      softErrorMessage(new Error('CORS blocked by browser')),
      /网络|Network/i,
    )
    assert.match(
      softErrorMessage(new Error('gateway unreachable')),
      /网络|Network/i,
    )
    assert.match(
      softErrorMessage(new Error('API error (HTTP 503)')),
      /网络|Network/i,
    )
  })

  it('maps official LLM payload cap to officialAiPayloadTooLarge, not timeout or network', () => {
    for (const raw of [
      '官方 AI 请求过大。请新开一轮或删掉部分对话后再试。',
      'Official AI request is too large. Start a new thread or remove some chat, then retry.',
      'official_ai_payload_too_large',
      'EXCEED_MAX_PAYLOAD_SIZE',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /未能发送|could not be sent|没发出去|发送失败|did not go through/i, raw)
      assert.doesNotMatch(msg, /太长|too long|新开|new thread|上下文/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue|超时|timeout/i, raw)
    }
  })

  it('maps official AI missing JSON body to officialAiUnavailable, not network', () => {
    for (const raw of [
      'API 错误（HTTP 400）：{"error":"llm_error","message":"需要 JSON body"}',
      '需要 JSON body',
      'official_ai_bad_body',
      'API 错误（HTTP 503）：<html><head><title>503 Service Temporarily Unavailable</title></head></html>',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /官方 AI|Official AI/i, raw)
      assert.match(msg, /不可用|unavailable/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps PointsUnavailableError to officialAiUserQuota', async () => {
    const { PointsUnavailableError } = await import('../cloud/pointsSpendGuard.ts')
    const { derivePointsGate } = await import('../cloud/pointsGate.ts')
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: 0,
      lastSpend: 500,
      localReady: false,
      surface: 'chat',
    })
    assert.equal(
      softErrorMessage(new PointsUnavailableError(snap)),
      t('errors.soft.officialAiUserQuota'),
    )
  })

  it('maps Sepzok account quota to officialAiUserQuota, not generic or network', () => {
    for (const raw of [
      '当前账号的官方 AI 已用完。请在设置 → 用户中查看。',
      'Official AI on this account has been used up. Please check Settings → Account, or switch to Built-in AI.',
      '本月官方 AI 点数已用完。请在设置 → 用户中查看。',
      "This month's official AI points are used up. Please check Settings → Account, or switch to Built-in AI.",
      '你的官方 AI 已经用完了。可到设置 → 用户查看。',
      'You’ve used up official AI on this account. Check Settings → Account, or switch to Built-in AI.',
      '当前账号的官方 AI 额度已用完。可在设置 → 用户查看剩余额度。',
      'This account’s official AI quota is used up. Check remaining quota in Settings → Account, or switch to Bring-your-own AI.',
      'Sepzok LLM 额度不足',
      'API 错误（HTTP 402）：{"error":"quota_exceeded","message":"Sepzok LLM 额度不足"}',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(
        msg,
        /官方 AI 额度已用完|Official AI credits are used up/i,
        raw,
      )
      assert.doesNotMatch(msg, /出现问题|操作失败|An error occurred|Something went wrong|网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
      assert.doesNotMatch(msg, /并非当前账号已用完|not because your account/i, raw)
    }
  })

  it('maps sherpa / speech engine errors to speechEngineNotReady', () => {
    for (const raw of [
      'sherpa-onnx 尚未链接',
      '语音引擎尚未就绪，请重新下载',
      '还没有语音引擎，请先在设置里下载',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /本机语音引擎尚未就绪|On-device speech is not ready/i, raw)
      assert.doesNotMatch(msg, /sherpa-onnx/i, raw)
    }
  })

  it('does not map on-device image engine codes or copy to speech', () => {
    for (const raw of [
      '还没有出图引擎',
      '出图引擎加载失败，请重新下载',
      'img_native_not_installed',
      'img_native_missing',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.doesNotMatch(msg, /本机语音引擎尚未就绪|On-device speech is not ready/i, raw)
    }
  })

  it('maps official upstream quota to officialAiUpstreamQuota, not account quota or network', () => {
    for (const raw of [
      '官方 AI 暂时不可用，并非当前账号已用完。请稍后重试。',
      'Official AI is temporarily unavailable; this is not because your account has been used up. Please try again later, or switch to Built-in AI.',
      '是官方 AI 这边暂时用不了，不是你的账号用完了。请稍后再试。',
      'Official AI is unavailable on our side, not yours. Try again later, or switch to Built-in AI.',
      '官方 AI 服务暂时额度不足，请稍后重试。',
      'Official AI is temporarily out of service quota. Try again later, or switch to Bring-your-own AI.',
      'API 错误（HTTP 503）：{"error":"official_ai_upstream_quota"}',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /你的点数未受影响|your credits are not affected/i, raw)
      assert.doesNotMatch(msg, /当前账号的官方 AI 已用完|Official AI on this account has been used up/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps official LLM proxy disconnect to officialAiTimeout, not generic network', () => {
    for (const raw of [
      '无法连接 Sepzok LLM 代理 https://example.tcloudbase.com/pocket-api',
      'Cannot reach Sepzok LLM proxy https://example.tcloudbase.com/pocket-api',
      '无法连接官方 AI',
      'Cannot reach Official AI',
      'llmProxyConnectFailed',
      'official_ai_timeout',
      'API 错误（HTTP 504）：{"error":"official_ai_timeout"}',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /官方 AI|Official AI/i, raw)
      assert.match(msg, /超时|timeout|interrupted|中断/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps Sepzok session expiry to sign-in, not API Key or connect-AI', () => {
    for (const raw of [
      '会话无效或已过期',
      '登录已过期，请在设置里重新登录。',
      'Sign-in expired. Sign in again in Settings.',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /登录已过期|Sign-in expired/i, raw)
      assert.doesNotMatch(msg, /API Key|连接 AI|Connect AI/i, raw)
    }
  })

  it('maps AI / auth config to needAi without jargon', () => {
    const cases = [
      'Please configure an API key first.',
      '请先配置 API Key。',
      '请先在设置中填写 API Key。',
      '请先在设置中填写 API Base URL。',
      '认证失败（HTTP 401）。请检查 API Key 是否有效、是否有权限。',
      'unauthorized',
      'Please connect AI in Settings, then try again.',
      'Connect AI in Settings, then try again.',
      '请先在设置中连接 AI，然后重试。',
      '请先在设置里连上 AI，再试一次。',
      '已选择官方 AI，但线上服务未启用。请在设置 → 用户中登录。',
    ]
    for (const raw of cases) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /连接 AI|连上 AI|Connect AI/i, raw)
      assert.doesNotMatch(msg, /API Key|Base URL|CORS|HTTP\s*\d/i, raw)
    }
  })

  it('maps bridge / npm jargon to generic without leaking source', () => {
    const cases = [
      'SepzokAndroid.alertRpc unavailable',
      'npm install failed',
      'Missing host bridge token',
      'TypeError: x is not a function',
      'API error (HTTP 500): upstream boom',
      'CloudBase login failed: no accessToken',
    ]
    for (const raw of cases) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /操作失败|Something went wrong/i, raw)
      assert.doesNotMatch(
        msg,
        /SepzokAndroid|npm|HTTP\s*500|TypeError|token|CloudBase|设置|Settings/i,
        raw,
      )
    }
  })

  it('maps online download / cloud HTTP failures to network without jargon', () => {
    for (const raw of [
      '线上服务错误 HTTP 502',
      '下载失败 HTTP 503',
      '下载失败 HTTP 403',
      'Download failed HTTP 401',
      'gateway sync failed',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /网络|Network/i, raw)
      assert.doesNotMatch(msg, /HTTP\s*\d|gateway sync|下载失败|连接 AI|连上 AI|Connect AI/i, raw)
    }
  })

  it('falls back to generic', () => {
    const msg = softErrorMessage(new Error('TypeError: x is not a function'))
    assert.match(msg, /操作失败|Something went wrong/i)
    assert.doesNotMatch(msg, /TypeError|设置|Settings/)
  })

  it('keeps studio harness resolve copy', () => {
    const err = new Error('该应用指定的创作方式已不存在，请到设置中重新选择。')
    err.name = 'StudioHarnessResolveError'
    assert.equal(
      softErrorMessage(err),
      '该应用指定的创作方式已不存在，请到设置中重新选择。',
    )
    assert.equal(
      recordAndSoftMessage(err, { record: false }),
      '该应用指定的创作方式已不存在，请到设置中重新选择。',
    )
  })

  it('maps idea_parse to idea copy, not generic', () => {
    const err = new Error('idea_parse')
    err.stack = 'Error: idea_parse\n    at O$ (state-abc.js:1:1)'
    assert.match(softErrorMessage(err), /创意生成失败|usable copy/i)
    assert.doesNotMatch(softErrorMessage(err), /操作失败|Something went wrong/)
  })

  it('maps empty on-device replies and not_loaded headlines', () => {
    const empty = new Error('未生成回答，请重试。')
    empty.name = 'OnDeviceLlmError'
    assert.equal(softErrorMessage(empty), empty.message)
    assert.match(
      softErrorMessage(new Error('设备内模型还没准备好。')),
      /尚未就绪|not ready/i,
    )
  })

  it('maps missing app to notFound', () => {
    assert.match(
      softErrorMessage(new Error('app not found')),
      /未找到|找不到|could not be found/i,
    )
  })

  it('maps speech ASR payload cap to speechAsrTooLarge, not network', () => {
    for (const raw of [
      '语音识别请求过大。请说短一些再试。',
      'The speech request is too large. Try a shorter clip.',
      'speech_payload_too_large',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /语音过长|clip is too long/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps vision / image payload errors to imageTooLarge, not network', () => {
    for (const raw of [
      '图片过大（超过约 4MB）',
      '上游 LLM HTTP 413：payload too large',
      'Request Entity Too Large',
      '识图请求失败',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /图片过大|图片太大|smaller image|识图/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps diagnostic pack oversize to diagnosticTooLarge', () => {
    for (const raw of [
      '诊断包超过 2097152 字节上限',
      'diagnostic pack too large',
    ]) {
      const msg = softErrorMessage(new Error(raw))
      assert.match(msg, /诊断包过大|diagnostic pack is too large/i, raw)
      assert.doesNotMatch(msg, /网络不稳定|网络不太稳|The network is unstable|Network issue/i, raw)
    }
  })

  it('maps device storage quota to storageFull, not official AI quota', () => {
    const quota = new Error('The quota has been exceeded.')
    quota.name = 'QuotaExceededError'
    const msg = softErrorMessage(quota)
    assert.match(msg, /存储空间不足|out of storage/i)
    assert.doesNotMatch(msg, /官方 AI|Official AI|出现问题|An error occurred/i)
  })
})

describe('technicalErrorDetail', () => {
  it('prefers stack over message and caps length', () => {
    const err = new Error('boom')
    err.stack = 'Error: boom\n    at fake (test.js:1:1)'
    assert.match(technicalErrorDetail(err), /at fake/)
    const huge = 'x'.repeat(TECHNICAL_ERROR_DETAIL_MAX + 40)
    assert.equal(technicalErrorDetail(huge).length, TECHNICAL_ERROR_DETAIL_MAX)
  })

  it('prefers attached detail over a minified stack', () => {
    const err = new Error('idea_parse') as Error & { detail: string }
    err.detail = '{"title":"残局'
    err.stack = 'Error: idea_parse\n    at O$ (state-abc.js:1:1)'
    const detail = technicalErrorDetail(err)
    assert.match(detail, /残局/)
    assert.doesNotMatch(detail, /at O\$/)
  })
})

describe('recordAndSoftParts', () => {
  it('returns generic soft copy plus technical detail', () => {
    const err = new Error('TypeError: x is not a function')
    err.stack = 'TypeError: x is not a function\n    at run (agent.js:9:3)'
    const parts = recordAndSoftParts(err, { record: false })
    assert.match(parts.message, /操作失败|Something went wrong/i)
    assert.doesNotMatch(parts.message, /设置|Settings|运行记录|Activity log/i)
    assert.match(parts.detail, /at run/)
    assert.notEqual(parts.detail, parts.message)
  })
})

describe('recordAndSoftMessage', () => {
  const originalLocalStorage = globalThis.localStorage

  function mockLocalStorage() {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem(key: string) {
          return store.has(key) ? store.get(key)! : null
        },
        setItem(key: string, value: string) {
          store.set(key, String(value))
        },
        removeItem(key: string) {
          store.delete(key)
        },
        clear() {
          store.clear()
        },
      },
    })
  }

  it('journals empty errors so 运行记录 is not blank', () => {
    mockLocalStorage()
    clearIssueJournal()
    const msg = recordAndSoftMessage('', { kind: 'agent_loop', tags: ['agent-catch'] })
    assert.match(msg, /操作失败|Something went wrong/i)
    assert.doesNotMatch(msg, /设置|Settings/)
    assert.equal(listIssues().length, 1)
    assert.equal(listIssues()[0]!.message, 'unknown error')
    clearIssueJournal()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
  })
})

describe('recordAndKeepMessage', () => {
  const originalLocalStorage = globalThis.localStorage

  function mockLocalStorage() {
    const store = new Map<string, string>()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem(key: string) {
          return store.has(key) ? store.get(key)! : null
        },
        setItem(key: string, value: string) {
          store.set(key, String(value))
        },
        removeItem(key: string) {
          store.delete(key)
        },
        clear() {
          store.clear()
        },
      },
    })
  }

  it('journals technical text and keeps the UI string', () => {
    mockLocalStorage()
    clearIssueJournal()
    const msg = recordAndKeepMessage(new Error('ime_internal_error'), '输入法设置失败', {
      kind: 'host',
      tags: ['settings'],
      uiMessage: '输入法设置失败',
    })
    assert.equal(msg, '输入法设置失败')
    assert.equal(listIssues().length, 1)
    assert.equal(listIssues()[0]!.message, 'ime_internal_error')
    clearIssueJournal()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: originalLocalStorage,
    })
  })
})

describe('isUserQuotaSoftMessage', () => {
  it('is true only for the account points-used-up soft line', () => {
    assert.equal(isUserQuotaSoftMessage(softErrorMessage(new Error('{"error":"quota_exceeded"}'))), true)
    assert.equal(isUserQuotaSoftMessage(softErrorMessage(new Error('network failed'))), false)
  })
})
