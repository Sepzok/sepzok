import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import {
  HARNESS_RULES_SESSION_ID,
  buildHarnessRulesSnapshotPayload,
  buildSessionStatPayload,
  canIncludeSessionContent,
  canReportSessionStat,
  firstUserExcerpt,
  liveSessionIdForApp,
  parseSessionStatUsage,
  sessionIdForApp,
  shouldAttachSessionStatBody,
} from './sessionStats.ts'
import {
  saveCloudUiPrefs,
  setCloudSessionToken,
  setStoredDiagnosticConsentToken,
  setStoredSessionDetailsConsentToken,
} from './prefs.ts'
import {
  saveServiceState,
  setExperienceImproveEnabled,
  setLegalAccepted,
  setSessionDetailsEnabled,
} from './serviceProfile.ts'

function enableFullSessionUpload() {
  setStoredDiagnosticConsentToken('consent-1')
  setStoredSessionDetailsConsentToken('details-1')
  saveServiceState({
    profile: 'selfhost',
    selfhostApiBase: 'https://example.test',
    selfhostServers: [],
    activeSelfhostId: null,
    legalAcceptedVersion: null,
    experienceImprove: true,
    autoUpload: false,
    sessionDetails: true,
    sessionDetailsScope: 'full-v1',
  })
}

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

afterEach(() => {
  memory.clear()
})

describe('session stats payload', () => {
  it('omits excerpt when experience-improve is off', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    saveServiceState({
      profile: 'official',
      selfhostApiBase: '',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: false,
      autoUpload: false,
      sessionDetails: false,
    })
    setStoredDiagnosticConsentToken(null)
    assert.equal(canIncludeSessionContent(), false)
    assert.equal(canReportSessionStat(), false)
    const payload = buildSessionStatPayload({
      sessionId: 'hsess_1',
      appId: 'app_1',
      status: 'current',
      model: 'deepseek-v4-flash',
      usage: { promptTokens: 1, completionTokens: 2, totalTokens: 3 },
      messages: [{ role: 'user', content: 'secret prompt' }],
    })
    assert.equal(payload.includeContent, false)
    assert.equal(payload.excerpt, undefined)
    assert.equal(payload.consentToken, undefined)
    assert.equal(payload.messages, undefined)
    assert.equal(payload.rules, undefined)
    assert.equal(payload.model, 'deepseek-v4-flash')
    assert.equal(payload.usage?.totalTokens, 3)
    assert.equal(payload.messageCount, 1)
  })

  it('adds a short excerpt only when consent and experience-improve are on', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    enableFullSessionUpload()
    assert.equal(canIncludeSessionContent(), true)
    const payload = buildSessionStatPayload({
      sessionId: 'hsess_2',
      appId: 'app_1',
      status: 'archived',
      messages: [{ role: 'user', content: 'please build a timer' }],
    })
    assert.equal(payload.includeContent, true)
    assert.equal(payload.excerpt, 'please build a timer')
    assert.equal(payload.consentToken, 'consent-1')
    assert.equal(payload.sessionDetailsConsentToken, 'details-1')
    assert.ok(payload.messages?.length)
    assert.equal(payload.messages?.[0]?.content, 'please build a timer')
  })

  it('keeps current live reports metadata-only even when content is allowed', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    enableFullSessionUpload()
    const payload = buildSessionStatPayload({
      sessionId: 'hsess_live',
      appId: 'app_1',
      status: 'current',
      messages: [{ role: 'user', content: 'still drafting' }],
      inspectorMessages: [{ role: 'user', content: 'still drafting' }],
      rules: [
        {
          id: 'r1',
          title: '短动词',
          body: '优先用中文短动词',
          enabled: true,
          sourceSessionIds: ['hsess_live'],
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    })
    assert.equal(shouldAttachSessionStatBody('current', 'hsess_live'), false)
    assert.equal(payload.excerpt, 'still drafting')
    assert.equal(payload.messages, undefined)
    assert.equal(payload.rules, undefined)
  })

  it('attaches full rules snapshot for the harness-rules session id', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    enableFullSessionUpload()
    const payload = buildHarnessRulesSnapshotPayload([
      {
        id: 'r1',
        title: '短动词',
        body: '优先用中文短动词',
        enabled: true,
        sourceSessionIds: ['hsess_2'],
        createdAt: 1,
        updatedAt: 1,
      },
    ])
    assert.equal(payload.sessionId, HARNESS_RULES_SESSION_ID)
    assert.equal(payload.status, 'current')
    assert.equal(payload.rules?.[0]?.body, '优先用中文短动词')
    assert.equal(payload.messages, undefined)
  })

  it('redacts secrets and drops file-tool dumps from uploaded details', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    enableFullSessionUpload()
    const payload = buildSessionStatPayload({
      sessionId: 'hsess_3',
      appId: 'app_1',
      status: 'completed',
      inspectorMessages: [
        {
          role: 'assistant',
          kind: 'tool',
          content: '已读文件',
          detail: '工具 read_file\nsecret file body',
        },
      ],
      rules: [
        {
          id: 'r2',
          title: 'key',
          body: 'api_key=sk-abcdefghijklmnopqrst',
          enabled: true,
          sourceSessionIds: [],
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    })
    assert.equal(payload.messages?.[0]?.detail, undefined)
    assert.match(payload.rules?.[0]?.body || '', /\[REDACTED\]/)
  })

  it('does not treat experience-improve or legal accept as session-details opt-in', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    setStoredDiagnosticConsentToken('consent-1')
    saveCloudUiPrefs({
      enabled: true,
      privacyAccepted: true,
      userMode: 'standard',
    })
    saveServiceState({
      profile: 'selfhost',
      selfhostApiBase: 'https://example.test',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: false,
      autoUpload: false,
      sessionDetails: false,
    })
    setLegalAccepted(true)
    setExperienceImproveEnabled(true)
    assert.equal(canIncludeSessionContent(), false)
    assert.equal(canReportSessionStat(), true)
    setSessionDetailsEnabled(true)
    assert.equal(canIncludeSessionContent(), false)
    setStoredSessionDetailsConsentToken('details-1')
    assert.equal(canIncludeSessionContent(), true)
    assert.equal(canReportSessionStat(), true)
  })

  it('does not treat a pre-full-upload session-details opt-in as consent', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    setStoredDiagnosticConsentToken('consent-1')
    setStoredSessionDetailsConsentToken('details-1')
    saveServiceState({
      profile: 'selfhost',
      selfhostApiBase: 'https://example.test',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: true,
      autoUpload: false,
      sessionDetails: true,
    })
    assert.equal(canIncludeSessionContent(), false)
    assert.equal(canReportSessionStat(), false)
    const payload = buildSessionStatPayload({
      sessionId: 'hsess_stale',
      appId: 'app_1',
      status: 'archived',
      messages: [{ role: 'user', content: 'old opt-in' }],
    })
    assert.equal(payload.includeContent, false)
    assert.equal(payload.messages, undefined)
  })

  it('needs both consent tokens before attaching a body', () => {
    installLocalStorageMock()
    setCloudSessionToken('tok')
    saveServiceState({
      profile: 'selfhost',
      selfhostApiBase: 'https://example.test',
      selfhostServers: [],
      activeSelfhostId: null,
      legalAcceptedVersion: null,
      experienceImprove: true,
      autoUpload: false,
      sessionDetails: true,
      sessionDetailsScope: 'full-v1',
    })
    setStoredDiagnosticConsentToken('consent-1')
    setStoredSessionDetailsConsentToken(null)
    assert.equal(canIncludeSessionContent(), false)
    setStoredSessionDetailsConsentToken('details-1')
    assert.equal(canIncludeSessionContent(), true)
  })

  it('uses harness id when present', () => {
    assert.equal(
      sessionIdForApp({
        id: 'app_1',
        harnessSession: { id: 'hsess_x', analyzedThrough: 0 },
      } as never),
      'hsess_x',
    )
    assert.equal(sessionIdForApp({ id: 'app_1' } as never), liveSessionIdForApp('app_1'))
    assert.equal(liveSessionIdForApp('app_1'), 'live:app_1')
    assert.deepEqual(
      parseSessionStatUsage({ promptTokens: 2, completionTokens: 3, totalTokens: 5 }),
      { promptTokens: 2, completionTokens: 3, totalTokens: 5 },
    )
    assert.deepEqual(
      parseSessionStatUsage({
        promptTokens: 0,
        completionTokens: 20,
        totalTokens: 20,
        completionMs: 2000,
        promptUnknown: true,
      }),
      {
        promptTokens: 0,
        completionTokens: 20,
        totalTokens: 20,
        completionMs: 2000,
        promptUnknown: true,
      },
    )
    assert.equal(parseSessionStatUsage(null), undefined)
    assert.equal(
      firstUserExcerpt([{ role: 'assistant', content: 'hi' }]),
      '',
    )
  })
})
