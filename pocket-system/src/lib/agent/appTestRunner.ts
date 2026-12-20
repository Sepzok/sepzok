import { PERSONAL_WEB, PERSONAL_SANDBOX, PERSONAL_PERMISSIONS } from '../personalWeb.ts'
import { previewStore } from './previewStore.ts'
import type { AppFileMap, PocketApp } from '../../types.ts'
import { getCloudApiBase } from '../cloud/index.ts'
import {
  runtimeInvokeCapability,
  runtimeInvokeCapabilityStream,
  runtimeListCapabilities,
} from '../gateway/agent.ts'
import { isGatewayPaired } from '../gateway/client.ts'
import {
  buildRuntimeDocument,
  buildUnitTestDocument,
  isAppTestAssetPath,
  isAppTestMessage,
  isCapabilityBridgeRequest,
  isRuntimeMessage,
  type AppTestDonePayload,
  type CapabilityBridgeRequest,
} from '../runtime.ts'
import {
  LLM_IMAGE_MAX_BYTES,
  LLM_IMAGE_MAX_COUNT,
  estimateDataUrlBytes,
} from '../llm/messageContent.ts'
import { HIDDEN_PROBE_FRAME_STYLE } from './hiddenFrame.ts'

export const DEFAULT_APP_TEST_WAIT_MS = 5000
export const MAX_APP_TEST_WAIT_MS = 8000
/** Circuit breaker only — a few fail/fix/rerun cycles is normal. */
export const MAX_RUN_TESTS_PER_RUN = 20

export type AppTestSuite = 'ui' | 'unit' | 'all'
export type CapabilityTestMode = 'stub' | 'live'

export interface AppTestOptions {
  files: AppFileMap
  recordContractVersion?: PocketApp['recordContractVersion']
  requestedCapabilities?: PocketApp['requestedCapabilities']
  entry: string
  suite?: AppTestSuite
  waitMs?: number
  capabilityMode?: CapabilityTestMode
  /** Required for live capability invokes (Studio app id). */
  appId?: string
}

export interface AppTestCaseResult {
  ok: boolean
  name: string
  detail: string
}

export interface AppTestScreenshot {
  label: string
  dataUrl: string
}

export interface AppTestResult {
  ok: boolean
  waitMs: number
  unsupported?: boolean
  empty?: boolean
  bootError?: string
  suite: AppTestSuite
  capabilityMode: CapabilityTestMode
  results: AppTestCaseResult[]
  screenshots: AppTestScreenshot[]
  runtimeErrors: string[]
  message?: string
}

export type AppTestRunner = (
  options: AppTestOptions & { waitMs: number; suite: AppTestSuite },
) => Promise<AppTestResult>

let injectedRunner: AppTestRunner | null = null

export function setAppTestRunner(runner: AppTestRunner | null): void {
  injectedRunner = runner
}

export function clampAppTestWaitMs(raw?: number): number {
  if (raw === undefined || Number.isNaN(raw)) return DEFAULT_APP_TEST_WAIT_MS
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n) || n < 0) return DEFAULT_APP_TEST_WAIT_MS
  return Math.min(MAX_APP_TEST_WAIT_MS, n)
}

const UI_TEST_RE = /^tests\/ui(?:-[^/]+)?\.js$/
const UNIT_TEST_RE = /^tests\/unit(?:-[^/]+)?\.js$/

export function listUiTestPaths(files: AppFileMap): string[] {
  return Object.keys(files)
    .filter((p) => UI_TEST_RE.test(normalizePath(p)))
    .sort()
}

export function listUnitTestPaths(files: AppFileMap): string[] {
  return Object.keys(files)
    .filter((p) => UNIT_TEST_RE.test(normalizePath(p)))
    .sort()
}

/** Paths that trigger the finish semi-hard gate. */
export function hasRunnableAppTests(files: AppFileMap): boolean {
  return listUiTestPaths(files).length > 0 || listUnitTestPaths(files).length > 0
}

const UI_WALK_RE =
  /\b(?:suyzoyTest|sepzapTest|zaogetTest|pocketTest)\.(?:click|fill|expectText)\s*\(/

/**
 * True when UI tests exist but have no click, fill, or expectText. Only
 * expectVisible alone is a thin test; any of the other three counts as walking
 * the main path.
 */
export function uiTestLacksMainPath(source: string): boolean {
  return !UI_WALK_RE.test(source)
}

export function thinUiTestRejectMessage(files: AppFileMap): string | null {
  const paths = listUiTestPaths(files)
  if (paths.length === 0) return null
  const combined = paths.map((p) => files[p] || '').join('\n')
  if (!uiTestLacksMainPath(combined)) return null
  return 'tests/ui.js 必须点按或核对主路径文本（click / fill / expectText），不能只 expectVisible。'
}

export type StudioRequireTests = 'never' | 'if_present' | 'always' | 'after_usable'

export function testsRequirePresent(
  requireTests: StudioRequireTests | undefined,
  startedUsable: boolean,
): boolean {
  if (requireTests === 'always') return true
  if (requireTests === 'after_usable' && startedUsable) return true
  return false
}

export function testsRequireUi(
  requireTests: StudioRequireTests | undefined,
  startedUsable: boolean,
): boolean {
  return requireTests === 'after_usable' && startedUsable
}

/** Pure suite coverage vs which suite types exist in the workspace. */
export function suiteCoversPresentSuites(
  suite: AppTestSuite | undefined,
  present: { ui: boolean; unit: boolean },
): boolean {
  if (!suite) return false
  if (!present.ui && !present.unit) return true
  if (suite === 'all') return true
  if (suite === 'ui') return present.ui && !present.unit
  if (suite === 'unit') return present.unit && !present.ui
  return false
}

/**
 * Whether a successful run_tests covers every present suite type.
 * Partial suite (ui-only while unit files exist) does not satisfy finish.
 */
export function runTestsCoversPresentSuites(
  files: AppFileMap,
  suite: AppTestSuite | undefined,
): boolean {
  return suiteCoversPresentSuites(suite, {
    ui: listUiTestPaths(files).length > 0,
    unit: listUnitTestPaths(files).length > 0,
  })
}

export type AppTestsGateInput = {
  lastRunTestsOk: boolean
  lastRunTestsUnsupported: boolean
  lastRunTestsSuite?: AppTestSuite
  /** Mutate runs must write tests; missing files do not satisfy the gate. */
  requirePresent?: boolean
  /** after_usable: tests/ui.js must exist (unit-only is not enough). */
  requireUi?: boolean
} & (
  | { files: AppFileMap; present?: never }
  | { present: { ui: boolean; unit: boolean }; files?: never }
)

/** Finish / endCheck: tests present ⇒ last run ok, non-empty, and covers all suites. */
export function appTestsGateSatisfied(options: AppTestsGateInput): boolean {
  const present =
    options.present ??
    ({
      ui: listUiTestPaths(options.files).length > 0,
      unit: listUnitTestPaths(options.files).length > 0,
    } as { ui: boolean; unit: boolean })
  if (options.requireUi && !present.ui) return false
  if (!present.ui && !present.unit) return options.requirePresent !== true
  if (options.lastRunTestsUnsupported) return true
  if (!options.lastRunTestsOk) return false
  return suiteCoversPresentSuites(options.lastRunTestsSuite, present)
}

/** Assign lastRunTestsOk after a run_tests tool result (shared empty/partial/covered rules). */
export function evaluateRunTestsOk(options: {
  result: Pick<AppTestResult, 'ok' | 'empty' | 'unsupported'>
  files: AppFileMap
  suite: AppTestSuite
}): boolean {
  const covered = runTestsCoversPresentSuites(options.files, options.suite)
  return (
    !options.result.unsupported &&
    ((Boolean(options.result.empty) && !hasRunnableAppTests(options.files)) ||
      (options.result.ok && !options.result.empty && covered))
  )
}

function normalizePath(path: string): string {
  let p = path.trim()
  if (p.startsWith('./')) p = p.slice(2)
  if (p.startsWith('/')) p = p.slice(1)
  return p
}

const INCLUDE_RE = /^\s*\/\/\s*@pocket-test-include:\s*(.+)$/m

export function parseUnitIncludes(unitSource: string): string[] {
  const m = unitSource.match(INCLUDE_RE)
  if (!m) return []
  return m[1]
    .split(',')
    .map((s) => normalizePath(s.trim()))
    .filter(Boolean)
}

export interface CapabilityFixture {
  connectionId: string
  name: string
  arguments?: unknown
  result?: unknown
  error?: string
  stream?: { deltas?: string[]; doneText?: string }
}

export function parseCapabilityFixtures(
  files: AppFileMap,
): CapabilityFixture[] | { error: string } {
  const raw = files['tests/capability.fixtures.json']
  if (raw == null || !String(raw).trim()) return []
  try {
    const parsed = JSON.parse(String(raw)) as {
      fixtures?: CapabilityFixture[]
    }
    if (!parsed || !Array.isArray(parsed.fixtures)) {
      return { error: 'tests/capability.fixtures.json 须为 { fixtures: [...] }' }
    }
    return parsed.fixtures.map((f) => ({
      connectionId: String(f.connectionId || ''),
      name: String(f.name || ''),
      arguments: f.arguments,
      result: f.result,
      error: f.error != null ? String(f.error) : undefined,
      stream: f.stream,
    }))
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return { error: `capability fixtures JSON 无效：${msg}` }
  }
}

function argsKey(args: unknown): string {
  try {
    return JSON.stringify(args ?? {})
  } catch {
    return ''
  }
}

export function matchCapabilityFixture(
  fixtures: CapabilityFixture[],
  connectionId: string,
  name: string,
  args: unknown,
): { fixture?: CapabilityFixture; error?: string } {
  const exact = fixtures.filter(
    (f) =>
      f.connectionId === connectionId &&
      f.name === name &&
      f.arguments !== undefined &&
      argsKey(f.arguments) === argsKey(args),
  )
  if (exact.length > 1) {
    return {
      error: `capability fixture 歧义：${connectionId}/${name}（exact arguments 多条）`,
    }
  }
  if (exact.length === 1) return { fixture: exact[0] }

  const wild = fixtures.filter(
    (f) =>
      f.connectionId === connectionId &&
      f.name === name &&
      f.arguments === undefined,
  )
  if (wild.length > 1) {
    return {
      error: `capability fixture 歧义：${connectionId}/${name}（通配多条）`,
    }
  }
  if (wild.length === 1) return { fixture: wild[0] }
  return {
    error: `无匹配 capability fixture：${connectionId}/${name}`,
  }
}

function clipScreenshots(shots: AppTestScreenshot[]): AppTestScreenshot[] {
  const out: AppTestScreenshot[] = []
  for (const s of shots) {
    if (out.length >= LLM_IMAGE_MAX_COUNT) break
    if (!s.dataUrl?.startsWith('data:image/')) continue
    if (estimateDataUrlBytes(s.dataUrl) > LLM_IMAGE_MAX_BYTES) continue
    out.push(s)
  }
  return out
}

function buildUiSrcdoc(files: AppFileMap, entry: string, storeBridge: boolean): string {
  const uiPaths = listUiTestPaths(files)
  const appendScripts = uiPaths.map((p) => files[p] || '')
  return buildRuntimeDocument(files, entry, {
    storageSnapshot: {},
    capabilityBridge: true,
    cloudApiBase: getCloudApiBase(),
    storeBridge,
    testHarness: true,
    appendScripts,
  }).srcdoc
}

function buildUnitSrcdoc(files: AppFileMap): string {
  const unitPaths = listUnitTestPaths(files)
  const includeSet = new Set<string>()
  for (const p of unitPaths) {
    for (const inc of parseUnitIncludes(files[p] || '')) {
      if (!isAppTestAssetPath(inc) && files[inc] != null) includeSet.add(inc)
    }
  }
  const includeScripts = [...includeSet]
    .sort()
    .map((p) => [p, files[p]!] as [string, string])
  const testScripts = unitPaths.map((p) => files[p] || '')
  return buildUnitTestDocument({
    includeScripts,
    testScripts,
    storageSnapshot: {},
  }).srcdoc
}

async function runIframeSuite(options: {
  store?: ReturnType<typeof previewStore>
  srcdoc: string
  waitMs: number
  suiteLabel: AppTestSuite
  capabilityMode: CapabilityTestMode
  appId?: string
  fixtures: CapabilityFixture[]
}): Promise<AppTestResult> {
  const {
    srcdoc,
    waitMs,
    suiteLabel,
    capabilityMode,
    appId,
    fixtures,
  } = options

  if (typeof document === 'undefined') {
    return {
      ok: false,
      waitMs,
      unsupported: true,
      suite: suiteLabel,
      capabilityMode,
      results: [],
      screenshots: [],
      runtimeErrors: [],
    }
  }

  return new Promise((resolve) => {
    let settled = false
    const runtimeErrors: string[] = []
    let screenshots: AppTestScreenshot[] = []
    let settleTimer: number | undefined
    const liveStreams = new Map<number, { cancel: () => void }>()

    const iframe = document.createElement('iframe')
    if (PERSONAL_WEB) iframe.setAttribute('allow', PERSONAL_PERMISSIONS)
    iframe.setAttribute(
      'sandbox',
      PERSONAL_WEB ? PERSONAL_SANDBOX : 'allow-scripts allow-forms allow-modals allow-popups',
    )
    iframe.setAttribute('aria-hidden', 'true')
    iframe.title = 'pocket-app-tests'
    iframe.style.cssText = HIDDEN_PROBE_FRAME_STYLE

    const cancelLiveStreams = () => {
      for (const handle of liveStreams.values()) {
        try {
          handle.cancel()
        } catch {
          /* ignore */
        }
      }
      liveStreams.clear()
    }

    const finish = (partial: Partial<AppTestResult>) => {
      if (settled) return
      settled = true
      window.clearTimeout(settleTimer)
      window.removeEventListener('message', onMessage)
      cancelLiveStreams()
      iframe.remove()
      const shots = clipScreenshots(
        partial.screenshots?.length ? partial.screenshots : screenshots,
      )
      resolve({
        ok: false,
        waitMs,
        suite: suiteLabel,
        capabilityMode,
        results: [],
        runtimeErrors,
        ...partial,
        screenshots: shots,
      })
    }

    const replyCapability = (
      source: MessageEventSource | null,
      id: number,
      result: unknown,
      error?: string,
    ) => {
      if (!source || !('postMessage' in source)) return
      ;(source as Window).postMessage(
        {
          source: 'sepzap-capability',
          type: 'response',
          id,
          result,
          error,
        },
        '*',
      )
    }

    const postStream = (
      source: MessageEventSource | null,
      id: number,
      payload: {
        event: 'delta' | 'done' | 'error'
        text?: string
        error?: string
        status?: number
      },
    ) => {
      if (!source || !('postMessage' in source)) return
      ;(source as Window).postMessage(
        {
          source: 'sepzap-capability',
          type: 'stream',
          id,
          ...payload,
        },
        '*',
      )
    }

    const handleCapability = (event: MessageEvent, req: CapabilityBridgeRequest) => {
      const source = event.source
      if (capabilityMode === 'live') {
        const id = appId?.trim() || ''
        if (!id) {
          replyCapability(source, req.id, undefined, 'live 模式缺少 appId')
          return
        }
        if (!isGatewayPaired()) {
          replyCapability(
            source,
            req.id,
            undefined,
            '网关未配对，无法 live 调用 capability（不会回退 stub）',
          )
          return
        }
        void (async () => {
          try {
            if (req.method === 'listCapabilities') {
              replyCapability(source, req.id, await runtimeListCapabilities(id))
              return
            }
            if (req.method === 'invoke') {
              const connectionId = String(req.params?.connectionId || '')
              const name = String(req.params?.name || '')
              const args = req.params?.arguments ?? {}
              const result = await runtimeInvokeCapability(
                id,
                connectionId,
                name,
                args,
                { kind: 'studio' },
              )
              replyCapability(source, req.id, result)
              return
            }
            if (req.method === 'invokeStream') {
              const connectionId = String(req.params?.connectionId || '')
              const name = String(req.params?.name || '')
              const args = req.params?.arguments ?? {}
              replyCapability(source, req.id, { ok: true, streaming: true })
              const handle = runtimeInvokeCapabilityStream(
                id,
                connectionId,
                name,
                args,
                {
                  onDelta: (text) =>
                    postStream(source, req.id, { event: 'delta', text }),
                  onDone: (payload) => {
                    liveStreams.delete(req.id)
                    postStream(source, req.id, {
                      event: 'done',
                      text: payload.text,
                      status: payload.status,
                    })
                  },
                  onError: (message) => {
                    liveStreams.delete(req.id)
                    postStream(source, req.id, {
                      event: 'error',
                      error: message,
                    })
                  },
                },
                { kind: 'studio' },
              )
              liveStreams.set(req.id, handle)
              void handle.done.finally(() => {
                liveStreams.delete(req.id)
              })
              return
            }
            if (req.method === 'cancelStream') {
              const streamRequestId = Number(req.params?.streamRequestId)
              const handle = liveStreams.get(streamRequestId)
              if (!handle) {
                replyCapability(
                  source,
                  req.id,
                  undefined,
                  `无可取消的流：${streamRequestId || req.id}`,
                )
                return
              }
              handle.cancel()
              liveStreams.delete(streamRequestId)
              replyCapability(source, req.id, { ok: true })
              return
            }
            replyCapability(source, req.id, undefined, `未知方法：${req.method}`)
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err)
            replyCapability(source, req.id, undefined, msg)
          }
        })()
        return
      }

      // stub
      void (async () => {
        try {
          if (req.method === 'listCapabilities') {
            const caps = fixtures.map((f) => ({
              connectionId: f.connectionId,
              name: f.name,
              connectionLabel: f.connectionId,
            }))
            replyCapability(source, req.id, caps)
            return
          }
          if (req.method === 'cancelStream') {
            replyCapability(source, req.id, { ok: true })
            return
          }
          const connectionId = String(req.params?.connectionId || '')
          const name = String(req.params?.name || '')
          const args = req.params?.arguments ?? {}
          const matched = matchCapabilityFixture(
            fixtures,
            connectionId,
            name,
            args,
          )
          if (matched.error || !matched.fixture) {
            if (req.method === 'invokeStream') {
              replyCapability(source, req.id, { ok: true, streaming: true })
              postStream(source, req.id, {
                event: 'error',
                error: matched.error || '无 fixture',
              })
              return
            }
            replyCapability(source, req.id, undefined, matched.error)
            return
          }
          const fx = matched.fixture
          if (req.method === 'invoke') {
            if (fx.error) replyCapability(source, req.id, undefined, fx.error)
            else replyCapability(source, req.id, fx.result)
            return
          }
          if (req.method === 'invokeStream') {
            replyCapability(source, req.id, { ok: true, streaming: true })
            if (fx.error) {
              postStream(source, req.id, { event: 'error', error: fx.error })
              return
            }
            const deltas = fx.stream?.deltas || []
            for (const d of deltas) {
              postStream(source, req.id, { event: 'delta', text: d })
            }
            postStream(source, req.id, {
              event: 'done',
              text: fx.stream?.doneText ?? '',
            })
            return
          }
          replyCapability(source, req.id, undefined, `未知方法：${req.method}`)
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          replyCapability(source, req.id, undefined, msg)
        }
      })()
    }

    const onMessage = (event: MessageEvent) => {
      if (iframe.contentWindow && event.source !== iframe.contentWindow) return
      options.store?.(iframe.contentWindow, event)

      if (!PERSONAL_WEB && isCapabilityBridgeRequest(event.data)) {
        handleCapability(event, event.data)
        return
      }

      if (isRuntimeMessage(event.data)) {
        if (event.data.payload.type !== 'console') {
          runtimeErrors.push(event.data.payload.message)
        }
        return
      }

      if (!isAppTestMessage(event.data)) return

      if (event.data.type === 'screenshot') {
        const p = event.data.payload as { label: string; dataUrl: string }
        if (p?.dataUrl) {
          screenshots.push({
            label: p.label || `shot-${screenshots.length + 1}`,
            dataUrl: p.dataUrl,
          })
        }
        return
      }

      if (event.data.type === 'done') {
        const payload = event.data.payload as AppTestDonePayload
        const caseResults = (payload.results || []).map((r) => ({
          ok: !!r.ok,
          name: String(r.name || ''),
          detail: String(r.detail || ''),
        }))
        const shots = (payload.screenshots || []).map((s) => ({
          label: s.label || 'shot',
          dataUrl: s.dataUrl,
        }))
        const ok =
          !!payload.ok &&
          caseResults.every((r) => r.ok) &&
          runtimeErrors.length === 0
        finish({
          ok,
          results: caseResults,
          screenshots: shots.length ? shots : screenshots,
          message: payload.message,
          runtimeErrors,
        })
      }
    }

    window.addEventListener('message', onMessage)
    document.body.appendChild(iframe)
    iframe.srcdoc = srcdoc
    settleTimer = window.setTimeout(() => {
      finish({
        ok: false,
        message:
          '测试超时：未收到 pocketTest.run/done 结果。UI 须调用 pocketTest.run(...)；unit 须 run 或 done。',
        runtimeErrors,
      })
    }, waitMs)
  })
}

export async function runAppTests(
  options: AppTestOptions,
): Promise<AppTestResult> {
  const waitMs = clampAppTestWaitMs(options.waitMs)
  const suite: AppTestSuite = options.suite || 'all'
  const capabilityMode: CapabilityTestMode =
    options.capabilityMode === 'live' ? 'live' : 'stub'
  const opts = { ...options, waitMs, suite }

  if (injectedRunner) {
    return injectedRunner(opts)
  }

  const uiPaths = listUiTestPaths(options.files)
  const unitPaths = listUnitTestPaths(options.files)
  const wantUi = suite === 'ui' || suite === 'all'
  const wantUnit = suite === 'unit' || suite === 'all'
  const hasAny = uiPaths.length > 0 || unitPaths.length > 0

  if (!hasAny) {
    return {
      ok: true,
      waitMs,
      empty: true,
      suite,
      capabilityMode,
      results: [],
      screenshots: [],
      runtimeErrors: [],
      message: '未找到可跑测试文件（tests/ui.js / tests/unit.js 等）',
    }
  }

  // Requested suite missing while other suites exist → fail (do not fake-pass finish gate)
  if (suite === 'ui' && !uiPaths.length) {
    return {
      ok: false,
      waitMs,
      suite,
      capabilityMode,
      results: [
        {
          ok: false,
          name: 'suite',
          detail:
            '指定 suite=ui 但没有 tests/ui*.js；请改 suite=unit|all，或补 UI 测试',
        },
      ],
      screenshots: [],
      runtimeErrors: [],
      message: 'suite=ui 无对应测试文件',
    }
  }
  if (suite === 'unit' && !unitPaths.length) {
    return {
      ok: false,
      waitMs,
      suite,
      capabilityMode,
      results: [
        {
          ok: false,
          name: 'suite',
          detail:
            '指定 suite=unit 但没有 tests/unit*.js；请改 suite=ui|all，或补 unit 测试',
        },
      ],
      screenshots: [],
      runtimeErrors: [],
      message: 'suite=unit 无对应测试文件',
    }
  }

  const fixturesParsed = parseCapabilityFixtures(options.files)
  if ('error' in fixturesParsed) {
    return {
      ok: false,
      waitMs,
      suite,
      capabilityMode,
      results: [
        {
          ok: false,
          name: 'capability.fixtures',
          detail: fixturesParsed.error,
        },
      ],
      screenshots: [],
      runtimeErrors: [],
      bootError: fixturesParsed.error,
    }
  }

  const merged: AppTestResult = {
    ok: true,
    waitMs,
    suite,
    capabilityMode,
    results: [],
    screenshots: [],
    runtimeErrors: [],
  }

  if (wantUi && uiPaths.length) {
    const store = previewStore(options.files, options.requestedCapabilities, options.recordContractVersion)
    let srcdoc: string
    try {
      srcdoc = buildUiSrcdoc(options.files, options.entry || 'index.html', Boolean(store))
    } catch (err) {
      const bootError = err instanceof Error ? err.message : String(err)
      return {
        ok: false,
        waitMs,
        suite,
        capabilityMode,
        bootError,
        results: [{ ok: false, name: 'ui-boot', detail: bootError }],
        screenshots: [],
        runtimeErrors: [],
      }
    }
    const uiResult = await runIframeSuite({
      srcdoc,
      waitMs,
      suiteLabel: 'ui',
      store,
      capabilityMode,
      appId: options.appId,
      fixtures: fixturesParsed,
    })
    if (uiResult.unsupported) return { ...uiResult, suite }
    merged.ok = merged.ok && uiResult.ok
    merged.results.push(
      ...uiResult.results.map((r) => ({
        ...r,
        name: r.name ? `ui:${r.name}` : 'ui',
      })),
    )
    merged.screenshots.push(...uiResult.screenshots)
    merged.runtimeErrors.push(...uiResult.runtimeErrors)
    if (uiResult.message) merged.message = uiResult.message
    if (uiResult.bootError) merged.bootError = uiResult.bootError
  }

  if (wantUnit && unitPaths.length) {
    let srcdoc: string
    try {
      srcdoc = buildUnitSrcdoc(options.files)
    } catch (err) {
      const bootError = err instanceof Error ? err.message : String(err)
      return {
        ok: false,
        waitMs,
        suite,
        capabilityMode,
        bootError,
        results: [
          ...merged.results,
          { ok: false, name: 'unit-boot', detail: bootError },
        ],
        screenshots: merged.screenshots,
        runtimeErrors: merged.runtimeErrors,
      }
    }
    const unitResult = await runIframeSuite({
      srcdoc,
      waitMs,
      suiteLabel: 'unit',
      capabilityMode: 'stub',
      fixtures: [],
    })
    if (unitResult.unsupported) {
      return { ...unitResult, suite, results: merged.results }
    }
    merged.ok = merged.ok && unitResult.ok
    merged.results.push(
      ...unitResult.results.map((r) => ({
        ...r,
        name: r.name ? `unit:${r.name}` : 'unit',
      })),
    )
    if (unitResult.message && !merged.message) merged.message = unitResult.message
    merged.runtimeErrors.push(...unitResult.runtimeErrors)
  }

  if (merged.runtimeErrors.length) merged.ok = false
  merged.screenshots = clipScreenshots(merged.screenshots)
  return merged
}

export function formatAppTestContent(
  result: AppTestResult,
  checkCount: number,
  maxPerRun: number | null = MAX_RUN_TESTS_PER_RUN,
): string {
  const limitNote =
    maxPerRun == null
      ? `本轮 run_tests 第 ${checkCount} 次（不限）`
      : `本轮 run_tests ${checkCount}/${maxPerRun}`

  if (result.unsupported) {
    return [
      '当前环境无法运行应用测试（无 DOM）。',
      '在安装版随造里再试；Node 单测请注入 setAppTestRunner。',
      limitNote,
    ].join('\n')
  }

  if (result.empty) {
    return [result.message || '无测试文件', limitNote].join('\n')
  }

  if (result.bootError) {
    return [`测试启动失败：${result.bootError}`, limitNote].join('\n')
  }

  const lines: string[] = []
  lines.push(
    result.ok
      ? `应用测试通过（suite=${result.suite}, capability=${result.capabilityMode}）`
      : `应用测试失败（suite=${result.suite}, capability=${result.capabilityMode}）`,
  )
  if (result.message) lines.push(result.message)

  for (const r of result.results.slice(0, 20)) {
    lines.push(`${r.ok ? '✓' : '✗'} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`)
  }
  if (result.runtimeErrors.length) {
    lines.push('运行时错误：')
    for (const e of result.runtimeErrors.slice(0, 5)) lines.push(`- ${e}`)
  }
  if (result.screenshots.length) {
    lines.push(
      `已附 ${result.screenshots.length} 张截图，请根据截图目视检查 UI 是否符合需求（非像素基线比对）。`,
    )
  }
  lines.push(limitNote)
  return lines.join('\n')
}
