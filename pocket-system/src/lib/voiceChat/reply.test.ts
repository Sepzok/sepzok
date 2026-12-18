import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { ApiConfigError, ApiRequestError } from '../chatClient.ts'
import { CloudApiError } from '../cloud/commercial-core.ts'
import { PointsUnavailableError } from '../cloud/pointsSpendGuard.ts'
import { t } from '../i18n/runtime.ts'
import {
  buildVoiceChatMessages,
  generateVoiceChatReply,
  normalizeVoiceChatDisplayReply,
  sanitizeVoiceChatReplyForSpeech,
  voiceChatTurnsFromMessages,
} from './reply.ts'
import { carryOverPromptText } from './thread.ts'
import type { ChatMessage } from '../../types.ts'
import { toVoiceChatReplyError } from './replyErrors.ts'
import { resetVoiceChatForTests } from './store.ts'
import { resetVoiceChatTalkForTests } from './talk.ts'

const memory = new Map<string, string>()

before(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() {
        return memory.size
      },
      clear: () => memory.clear(),
      getItem: (k: string) => (memory.has(k) ? memory.get(k)! : null),
      key: (i: number) => [...memory.keys()][i] ?? null,
      removeItem: (k: string) => void memory.delete(k),
      setItem: (k: string, v: string) => void memory.set(k, String(v)),
    } satisfies Storage,
    configurable: true,
    writable: true,
  })
})

afterEach(() => {
  memory.clear()
  resetVoiceChatForTests()
  resetVoiceChatTalkForTests()
})

describe('voiceChat display vs speech sanitization', () => {
  it('keeps fenced code in display copy but strips it for speech', () => {
    const raw = '说明如下：\n```js\nconst x = 1\n```'
    assert.match(normalizeVoiceChatDisplayReply(raw), /```js/)
    assert.doesNotMatch(sanitizeVoiceChatReplyForSpeech(raw), /```/)
    assert.equal(sanitizeVoiceChatReplyForSpeech('**好** ```x```的'), '好 的')
  })
})

describe('toVoiceChatReplyError', () => {
  it('maps quota, login, region, upstream, timeout, and network differently', () => {
    const quota = toVoiceChatReplyError(
      new ApiRequestError(t('errors.soft.officialAiUserQuota'), 402, '{"error":"quota_exceeded"}'),
    )
    assert.equal(quota.reason, 'quota_exhausted')
    assert.equal(quota.message, t('errors.soft.officialAiUserQuota'))
    assert.equal(quota.action, 'quota')

    const login = toVoiceChatReplyError(
      new CloudApiError(t('errors.cloud.sessionExpired'), 401, 'unauthorized'),
    )
    assert.equal(login.reason, 'login_required')
    assert.equal(login.action, 'login')

    const needAi = toVoiceChatReplyError(
      new ApiConfigError(t('errors.soft.needAi')),
    )
    assert.equal(needAi.reason, 'need_ai')
    assert.equal(needAi.action, 'none')
    assert.equal(needAi.message, t('errors.soft.needAi'))
    assert.notEqual(needAi.reason, 'login_required')

    const region = toVoiceChatReplyError(
      new CloudApiError(t('errors.cloud.accountCloudUnavailable'), 403, 'region_unavailable'),
    )
    assert.equal(region.reason, 'region_unavailable')
    assert.equal(region.action, 'none')

    const upstream = toVoiceChatReplyError(
      new ApiRequestError(
        t('errors.soft.officialAiUpstreamQuota'),
        503,
        '{"error":"official_ai_upstream_quota"}',
      ),
    )
    assert.equal(upstream.reason, 'official_upstream_quota')

    const timeout = toVoiceChatReplyError(
      new CloudApiError(t('errors.soft.officialAiTimeout'), 504, 'official_ai_timeout'),
    )
    assert.equal(timeout.reason, 'official_timeout')
    assert.equal(timeout.action, 'retry')

    const network = toVoiceChatReplyError(
      new ApiRequestError(t('errors.soft.network'), 0, 'Failed to fetch'),
    )
    assert.equal(network.reason, 'network')
    assert.notEqual(network.message, t('voiceChat.reply.failed'))

    const rateLimited = toVoiceChatReplyError(
      new ApiRequestError(t('errors.chat.httpRateLimit'), 429, ''),
    )
    assert.equal(rateLimited.reason, 'official_unavailable')
    assert.equal(rateLimited.action, 'retry')
    assert.equal(rateLimited.message, t('errors.chat.httpRateLimit'))

    const upstream500 = toVoiceChatReplyError(
      new ApiRequestError('boom', 502, '<html>bad gateway</html>'),
    )
    assert.equal(upstream500.reason, 'official_unavailable')

    const unknown = toVoiceChatReplyError(new Error('weird'))
    assert.equal(unknown.reason, 'generic')
    assert.equal(unknown.message, t('voiceChat.reply.failed'))

    const points = toVoiceChatReplyError(
      new PointsUnavailableError({
        state: 'exhausted',
        localReady: false,
        action: 'getPoints',
        remaining: 0,
        lastSpend: null,
      }),
    )
    assert.equal(points.reason, 'quota_exhausted')
    assert.notEqual(points.message, t('voiceChat.reply.failed'))
  })
})

describe('generateVoiceChatReply', () => {
  it('accepts code-only official replies for display', async () => {
    const turns = voiceChatTurnsFromMessages([
      { id: '1', role: 'user', content: '写段代码', createdAt: 1 },
    ] as never)
    const out = await generateVoiceChatReply(turns, {
      officialReady: true,
      pinLocal: false,
      ready: false,
      officialChat: async () => '```typescript\nconst ok = true\n```',
    })
    assert.match(out.text, /```typescript/)
  })

  it('throws reply_empty with dedicated copy when the model returns blank', async () => {
    const turns = voiceChatTurnsFromMessages([
      { id: '1', role: 'user', content: '空', createdAt: 1 },
    ] as never)
    await assert.rejects(
      () =>
        generateVoiceChatReply(turns, {
          officialReady: true,
          pinLocal: false,
          ready: false,
          officialChat: async () => '   \n  ',
        }),
      (err: unknown) => {
        assert.equal(toVoiceChatReplyError(err).reason, 'reply_empty')
        assert.equal(toVoiceChatReplyError(err).message, t('voiceChat.reply.empty'))
        return true
      },
    )
  })

  it('does not collapse unknown failures to voiceChat.reply.failed', async () => {
    const turns = voiceChatTurnsFromMessages([
      { id: '1', role: 'user', content: '测', createdAt: 1 },
    ] as never)
    await assert.rejects(
      () =>
        generateVoiceChatReply(turns, {
          officialReady: true,
          pinLocal: false,
          ready: false,
          officialChat: async () => {
            throw new ApiRequestError(t('errors.soft.officialAiUpstreamQuota'), 503, '{"error":"official_ai_upstream_quota"}')
          },
        }),
      (err: unknown) => {
        const mapped = toVoiceChatReplyError(err)
        assert.equal(mapped.reason, 'official_upstream_quota')
        assert.notEqual(mapped.message, t('voiceChat.reply.failed'))
        return true
      },
    )
  })
})

describe('model context for the continuous thread', () => {
  it('handoff rows never become model turns', () => {
    const turns = voiceChatTurnsFromMessages([
      {
        id: '1',
        role: 'user',
        content: '你好',
        createdAt: 1,
        kind: 'chat',
      } as ChatMessage,
      {
        id: 'h',
        role: 'assistant',
        content: '',
        createdAt: 2,
        kind: 'handoff',
        handoffAppId: 'app-1',
      } as ChatMessage,
    ])
    assert.equal(turns.length, 1)
  })

  it('appends the carry-over to the system prompt when present', () => {
    const carry = carryOverPromptText({ lastUser: 'CARRY-Q', lastAssistant: 'CARRY-A' })
    const withCarry = buildVoiceChatMessages([], 'official', carry)
    assert.match(String(withCarry[0]?.content), /CARRY-Q/)
    const without = buildVoiceChatMessages([], 'official')
    assert.doesNotMatch(String(without[0]?.content), /CARRY-Q/)
  })
})