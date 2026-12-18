import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import type { AgentRunResult } from '../agent/kernel/types.ts'
import type { AppFileMap } from '../../types.ts'
import type { CreatePlan } from './createPlan.ts'
import {
  createReplayRemainingTurns,
  createReplaySettings,
  promoEditPromptForReplay,
  installProductRemixReplayForApp,
  loadPromoReplayFixture,
  starterFilesForReplay,
  toolPhaseUserPrompt,
  uninstallCreateReplay,
} from './createReplay.ts'
import {
  pickCreateReplayToolPhase,
  replayToolPhaseNeedsHostMakeFirst,
} from './createReplayPhases.ts'
import { formatCreatePlanStartPrompt } from './createPlanOnApp.ts'
import { confirmCreatePlanAfterReplay } from '../../light-app/createSession.ts'
import { buildRuntimeDocument } from '../runtime.ts'

const PROMO_IDS = ['promo-s1-rest', 'promo-s2-whack', 'promo-s3-ledger', 'promo-s4-list'] as const
const LOCALES = ['zh-CN', 'en'] as const
const MAX_CHAINED_RUNS = 40

/** Node has no browser globals; the app shell reads location and localStorage. */
before(() => {
  if (typeof globalThis.location === 'undefined') {
    Object.defineProperty(globalThis, 'location', {
      value: { hostname: 'localhost', search: '' },
      configurable: true,
    })
  }
  const memory = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      get length() {
        return memory.size
      },
      clear: () => memory.clear(),
      getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
      key: (index: number) => [...memory.keys()][index] ?? null,
      removeItem: (key: string) => {
        memory.delete(key)
      },
      setItem: (key: string, value: string) => {
        memory.set(key, String(value))
      },
    },
    configurable: true,
  })
})

afterEach(() => {
  uninstallCreateReplay()
  setLocaleForTests('zh-CN')
})

/** Every tool call the host rejected in this run (toolLog rows start with ✗). */
function toolErrors(result: AgentRunResult): string[] {
  return result.toolLog.filter((row) => row.startsWith('✗'))
}

/** The app the product carries between runs: files plus the meta it hands back to the loop. */
interface PromoApp {
  files: AppFileMap
  name: string
  meta: { name: string; description: string }
  createPlan: CreatePlan | null
}

/**
 * One 做同款 session through the real runAppAgent loop, driven the way the
 * product drives it (runStudioAgentRunFinally): plan, host make / confirm,
 * layout continuation until the recorded layout turns are played, then each
 * recorded follow-up edit on the files the previous run left behind.
 */
async function playPromoTemplate(id: string, locale: (typeof LOCALES)[number]) {
  setLocaleForTests(locale)
  const loaded = await loadPromoReplayFixture(id)
  const appId = `e2e-${id}-${locale}`
  const fixture = installProductRemixReplayForApp(loaded, appId, id)
  const { runAppAgent } = await import('../agent/runners/app.ts')
  // rejected: host rejections the model corrected inside the same run (recorded sessions contain them).
  const runs: Array<{ label: string; result: AgentRunResult; rejected: string[] }> = []
  // The conversation the product carries between runs (the recording carried the same).
  let history: Array<{ role: 'user' | 'assistant'; content: string }> = []

  let app: PromoApp = {
    name: '新应用',
    files: starterFilesForReplay(),
    meta: { name: '新应用', description: '' },
    createPlan: null,
  }

  const run = async (label: string, prompt: string): Promise<void> => {
    let base = app
    const hydrated = base.createPlan
    if (
      prompt !== toolPhaseUserPrompt(fixture, 'plan') &&
      replayToolPhaseNeedsHostMakeFirst(base.files, hydrated, prompt)
    ) {
      base = confirmCreatePlanAfterReplay(base)
    }
    let result: AgentRunResult
    try {
      result = await runAppAgent({
        settings: createReplaySettings(),
        currentAppId: appId,
        userPrompt: prompt,
        history: history.map((message, i) => ({ ...message, id: String(i), createdAt: i })),
        files: base.files,
        meta: {
          ...base.meta,
          entry: 'index.html',
          createPlan: base.createPlan ?? undefined,
        },
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      throw new Error(`${id} ${locale} ${label}: ${message}`)
    }
    // A real recorded session holds host rejections the model then corrected; a run that
    // reaches finish is the bar. A rejection that ends the run is caught by endReason below.
    const rejected = toolErrors(result)
    assert.equal(
      result.endReason,
      'finished',
      `${id} ${locale} ${label}: run ended as ${result.endReason}: ${result.assistantSummary?.slice(0, 200)}\n` +
        result.toolLog.slice(-12).join('\n'),
    )
    runs.push({ label, result, rejected })
    history = [
      ...history,
      { role: 'user', content: prompt },
      { role: 'assistant', content: result.assistantSummary || '' },
    ]
    const meta = result.workspace.meta
    app = {
      name: meta.name,
      files: result.workspace.files,
      meta: { ...base.meta, ...meta },
      createPlan: (meta.createPlan as CreatePlan | undefined) ?? base.createPlan,
    }
  }

  const originalFetch = globalThis.fetch
  globalThis.fetch = () => {
    throw new Error('network disabled during replay (must work offline with 0 quota / no key)')
  }
  try {
    await run('plan', toolPhaseUserPrompt(fixture, 'plan'))

    // Layout continues until the recorded layout turns are all played. The
    // product chains these with formatCreatePlanStartPrompt after each finish.
    for (let chained = 0; (createReplayRemainingTurns()?.layout ?? 0) > 0; chained += 1) {
      assert.ok(chained < MAX_CHAINED_RUNS, `${id} ${locale}: layout never drained`)
      const prompt =
        chained === 0
          ? toolPhaseUserPrompt(fixture, 'layout')
          : formatCreatePlanStartPrompt(app.createPlan)
      assert.equal(pickCreateReplayToolPhase(prompt), 'layout', `${id}: layout continuation prompt`)
      await run(`layout#${chained}`, prompt)
    }

    for (const [index, edit] of (fixture.promo?.edits ?? []).entries()) {
      await run(`edit#${index}`, promoEditPromptForReplay(edit, locale))
    }
  } finally {
    globalThis.fetch = originalFetch
  }

  const remaining = createReplayRemainingTurns()
  assert.ok(remaining, `${id} ${locale}: cassette not installed`)
  for (const [phase, left] of Object.entries(remaining)) {
    assert.equal(left, 0, `${id} ${locale}: ${phase} left ${left} recorded turn(s) unplayed`)
  }
  return { app, runs }
}

describe('promo 做同款 end to end through runAppAgent', { concurrency: false }, () => {
  for (const locale of LOCALES) {
    for (const id of PROMO_IDS) {
      it(`${id} (${locale}) plays the whole recording to a finished app`, async () => {
        const { app, runs } = await playPromoTemplate(id, locale)
        assert.ok(runs.length > 0)
        assert.equal(runs[runs.length - 1]?.result.workspace.finished, true)
        assert.ok(app.files['index.html'], `${id} ${locale}: app shipped index.html`)
        for (const [filePath, body] of Object.entries(app.files)) {
          if (!filePath.endsWith('.js')) continue
          assert.doesNotThrow(
            () => new Function(body),
            `${id} ${locale}: ${filePath} must be valid JS`,
          )
        }
        const { srcdoc } = buildRuntimeDocument(app.files, 'index.html', {
          deviceBridge: false,
          clipboardBridge: false,
          connectionsBridge: false,
        })
        const scripts = [...srcdoc.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
        assert.ok(scripts.length > 0, `${id} ${locale}: built srcdoc must contain scripts`)
        for (const [idx, m] of scripts.entries()) {
          const attrs = m[1] || ''
          const typeMatch = /\btype\s*=\s*["']([^"']+)["']/i.exec(attrs)
          const t = typeMatch ? typeMatch[1].trim().toLowerCase() : ''
          if (t && t !== 'text/javascript' && t !== 'application/javascript') continue
          const body = m[2] || ''
          if (!body.trim()) continue
          assert.doesNotThrow(
            () => new Function(body),
            `${id} ${locale}: built srcdoc <script>#${idx} must be valid JS`,
          )
        }
      })
    }
  }

  it('zh and en rest timer both declare speech as optional', async () => {
    for (const locale of LOCALES) {
      const { runs } = await playPromoTemplate('promo-s1-rest', locale)
      const meta = runs.at(-1)?.result.workspace.meta as {
        requestedCapabilities?: Array<{ connectionId?: string; optional?: boolean }>
      }
      const speech = meta.requestedCapabilities?.find((row) => row.connectionId === 'sepzok-speech')
      assert.equal(speech?.optional, true, `${locale}: speech must be declared optional`)
    }
  })

  it('ledger keeps its quick action, package key and answering data port through every edit', async () => {
    for (const locale of LOCALES) {
      const { app, runs } = await playPromoTemplate('promo-s3-ledger', locale)
      const meta = runs.at(-1)?.result.workspace.meta
      assert.ok(meta)
      assert.equal(meta.packageKey, 'ledger.spend', `${locale}: packageKey`)
      const quick = meta.quickActions as Array<{ id?: string }> | undefined
      assert.equal(quick?.length, 1, `${locale}: exactly one quickAction must survive the edit chain`)
      const ports = meta.ports as
        | Array<{ id?: string; direction?: string; payloadType?: string; handler?: string }>
        | undefined
      const answers = (ports ?? []).filter(
        (row) => row.direction === 'input' && row.payloadType === 'data' && Boolean(row.handler),
      )
      assert.equal(answers.length, 1, `${locale}: exactly one answering data port must survive`)
      const handler = answers[0]?.handler || ''
      assert.ok(app.files[handler]?.trim(), `${locale}: answer port handler ${handler} must exist`)
    }
  })
})

it('English rest timer distinguishes an immediate pause from ready and resets the preset', async () => {
  const { app } = await playPromoTemplate('promo-s1-rest', 'en')
  const elements = new Map<string, { textContent: string }>()
  const document = {
    readyState: 'loading',
    addEventListener() {},
    getElementById(id: string) {
      const element = elements.get(id) ?? {
        textContent: '', style: {}, parentElement: { classList: { toggle() {} } },
      }
      elements.set(id, element)
      return element
    },
    createElement: () => ({ dataset: {}, addEventListener() {} }),
  }
  Object.assign(document.getElementById('picker'), { appendChild() {} })
  const timer = new Function('document', 'window', 'Date', 'localStorage',
    app.files['main.js'] + '\nreturn { start, pause, reset, chooseDuration }')(
    document, { setTimeout() {}, clearTimeout() {} }, { now: () => 100 }, { setItem() {} },
  )
  const text = (id: string) => document.getElementById(id).textContent
  timer.chooseDuration(60)
  timer.start()
  timer.pause()
  assert.equal(text('time'), '1:00')
  assert.equal(text('state'), 'Paused')
  assert.equal(text('mainBtn'), 'Resume')
  timer.start()
  assert.equal(text('state'), 'Resting')
  timer.pause()
  timer.reset()
  assert.equal(text('state'), 'Ready')
  assert.equal(text('mainBtn'), 'Start')
  timer.start()
  timer.pause()
  timer.chooseDuration(90)
  assert.equal(text('state'), 'Ready')
  assert.equal(text('time'), '1:30')
})
