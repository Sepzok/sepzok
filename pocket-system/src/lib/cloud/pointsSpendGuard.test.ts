import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  derivePointsGate,
  POINTS_LOW_THRESHOLD,
} from './pointsGate.ts'
import {
  assertPointsAvailable,
  isPointsUnavailableError,
  PointsUnavailableError,
  shouldBlockOfficialSpend,
} from './pointsSpendGuard.ts'

const root = fileURLToPath(new URL('../../..', import.meta.url))
const srcRoot = join(root, 'src')

export const POINTS_SPEND_GUARD_SITES = [
  'src/lib/chatClient.ts',
  'src/lib/translate/online.ts',
  'src/lib/cloud/speech.ts',
  'src/lib/libraryAssistant/run.ts',
  'src/lib/hostAssistant/run.ts',
  'src/lib/harness/evolve.ts',
  'src/lib/harness/groom.ts',
  'src/lib/agent/endCheck.ts',
  'src/lib/llm/sidecarClassify.ts',
  'src/lib/llm/captionUserImages.ts',
  'src/lib/studio/createBrief.ts',
  'src/lib/createGuide/brainstormKeywords/llmFetch.ts',
  'src/lib/voiceChat/reply.ts',
  'src/lib/speech/hostSpeechTest.ts',
] as const

const SCAN_SKIP_DIRS = new Set(['__tests__'])

const ALREADY_GATED_REL = new Set([
  'src/lib/createGuide/generateIdea.ts',
  'src/lib/createGuide/discoverIdeaBatch.ts',
])

const INFRA_NO_SCAN = new Set([
  'src/lib/chatClient.ts',
  'src/lib/cloud/llm.ts',
  'src/lib/cloud/stub.ts',
])

// These sites delegate official requests to chatClient. The sole other
// completion path is a local replay, scoped to the current Studio app.
const refresh = 'src/lib/refreshNextSteps.ts'
const createSession = 'src/lib/studio/createSessionCompletions.ts'

function usesGuardedClient(rel: string, source: string): boolean {
  if (rel !== refresh && rel !== createSession) return false
  if (/\bcloudChatCompletions\b/.test(source)) return false
  const calls = source.match(/\bchatCompletions\s*\(/g)
  if (rel === refresh) {
    return calls?.length === 1 &&
      source.includes("import { chatCompletions } from './chatClient.ts'") &&
      /const res = await chatCompletions\(\{\s*usageSource: \{ kind: 'studio' \},\s*settings: loadSettings\(\),/.test(source)
  }
  return calls?.length === 3 &&
    /import \{[^}]*\bchatCompletions,[^}]*\} from '\.\.\/chatClient\.ts'/.test(source) &&
    /import \{[^}]*\bcreateReplayChatFacade,[^}]*\} from '\.\/replayChatRegistry\.ts'/.test(source) &&
    /const facade = createReplayChatFacade\(forAppId\)\s*if \(!facade\) \{\s*return chatCompletions\(\{ \.\.\.options, usageSource: \{ kind: 'studio' \} \}\)/.test(source) &&
    source.includes('await facade.chatCompletions({') &&
    source.includes("return chatCompletions({ ...chatOpts, usageSource: { kind: 'studio' } })")
}

function read(rel: string): string {
  return readFileSync(join(root, rel), 'utf8')
}

function walkTs(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name)
    const stat = statSync(abs)
    if (stat.isDirectory()) {
      if (!SCAN_SKIP_DIRS.has(name)) walkTs(abs, out)
      continue
    }
    if (/\.test\.(ts|tsx)$/.test(name)) continue
    if (!/\.(ts|tsx)$/.test(name)) continue
    out.push(abs.slice(srcRoot.length + 1).replaceAll('\\', '/'))
  }
  return out
}

function relFromSrc(absRel: string): string {
  return `src/${absRel}`
}

describe('shouldBlockOfficialSpend', () => {
  it('blocks exhausted and loggedOut', () => {
    assert.equal(
      shouldBlockOfficialSpend(
        derivePointsGate({
          loggedIn: true,
          remaining: 0,
          lastSpend: 1,
          localReady: true,
          surface: 'chat',
        }),
      ),
      true,
    )
    assert.equal(
      shouldBlockOfficialSpend(
        derivePointsGate({
          loggedIn: false,
          remaining: null,
          lastSpend: null,
          localReady: true,
          surface: 'chat',
        }),
      ),
      true,
    )
  })

  it('never blocks ok, low, or unknown', () => {
    assert.equal(
      shouldBlockOfficialSpend(
        derivePointsGate({
          loggedIn: true,
          remaining: POINTS_LOW_THRESHOLD,
          lastSpend: 1,
          localReady: false,
          surface: 'create',
        }),
      ),
      false,
    )
    assert.equal(
      shouldBlockOfficialSpend(
        derivePointsGate({
          loggedIn: true,
          remaining: POINTS_LOW_THRESHOLD - 1,
          lastSpend: 1,
          localReady: false,
          surface: 'create',
        }),
      ),
      false,
    )
    assert.equal(
      shouldBlockOfficialSpend(
        derivePointsGate({
          loggedIn: true,
          remaining: null,
          lastSpend: 1,
          localReady: false,
          surface: 'chat',
        }),
      ),
      false,
    )
  })
})

describe('assertPointsAvailable', () => {
  it('official:false never throws even when snapshot would block', () => {
    assert.doesNotThrow(() =>
      assertPointsAvailable({ official: false, surface: 'chat' }),
    )
  })

  it('PointsUnavailableError carries snapshot', () => {
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: 0,
      lastSpend: 500,
      localReady: false,
      surface: 'chat',
    })
    const err = new PointsUnavailableError(snap)
    assert.ok(isPointsUnavailableError(err))
    assert.equal(err.snapshot.state, 'exhausted')
  })
})

describe('points spend guard registry', () => {
  for (const rel of POINTS_SPEND_GUARD_SITES) {
    it(`${rel} calls assertPointsAvailable`, () => {
      const source = read(rel)
      assert.match(source, /assertPointsAvailable\s*\(/)
    })
  }
})

describe('official call-site scan', () => {
  it('checks official points before message preparation or transport', () => {
    const source = read('src/lib/chatClient.ts')
    assert.ok(source.includes("import { assertPointsAvailable } from './cloud/pointsSpendGuard.ts'"))
    const client = source.slice(source.indexOf('export async function chatCompletions('))
    const guard = client.search(/if \(aiTransport\(settings\) === 'pocket_proxy'\) \{\s*assertPointsAvailable\(\{\s*surface: capability === 'text' \? 'create' : 'chat',\s*official: true,\s*\}\)/)
    assert.ok(guard >= 0)
    assert.ok(client.indexOf('prepareMessagesForLlm(') > guard)
    assert.ok(client.indexOf('postChatCompletions(') > guard)
  })

  for (const rel of [refresh, createSession]) {
    it(`${rel} delegates only to the guarded client or local replay`, () => {
      const source = read(rel)
      assert.equal(usesGuardedClient(rel, source), true)
      assert.equal(usesGuardedClient(rel, source.replace('chatClient.ts', 'other.ts')), false)
      assert.equal(usesGuardedClient(rel, source + '\ncloudChatCompletions({})'), false)
      assert.equal(usesGuardedClient(rel, source + '\nother.chatCompletions({})'), false)
    })
  }

  it('no new chatCompletions / cloudChatCompletions without guard registration', () => {
    const allowed = new Set<string>([
      ...POINTS_SPEND_GUARD_SITES,
      ...INFRA_NO_SCAN,
      ...ALREADY_GATED_REL,
    ])
    const offenders: string[] = []
    for (const rel of walkTs(srcRoot)) {
      const path = relFromSrc(rel)
      const source = readFileSync(join(srcRoot, rel), 'utf8')
      if (!/\b(?:cloudChatCompletions|chatCompletions)\s*\(/.test(source)) continue
      if (allowed.has(path) || usesGuardedClient(path, source)) continue
      offenders.push(path)
    }
    assert.deepEqual(
      offenders,
      [],
      `Add assertPointsAvailable and register in pointsSpendGuard.test.ts: ${offenders.join(', ')}`,
    )
  })
})

describe('softErrorMessage PointsUnavailableError', () => {
  it('maps to officialAiUserQuota', async () => {
    const { softErrorMessage } = await import('../diagnostics/userFacingError.ts')
    const snap = derivePointsGate({
      loggedIn: true,
      remaining: 0,
      lastSpend: 1000,
      localReady: false,
      surface: 'chat',
    })
    const msg = softErrorMessage(new PointsUnavailableError(snap))
    const { t } = await import('../i18n/runtime.ts')
    assert.equal(msg, t('errors.soft.officialAiUserQuota'))
  })
})