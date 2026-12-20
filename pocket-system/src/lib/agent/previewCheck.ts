import { PERSONAL_WEB, PERSONAL_SANDBOX, PERSONAL_PERMISSIONS } from '../personalWeb.ts'
import { previewStore } from './previewStore.ts'
import type { PocketApp } from '../../types.ts'
import type { AppFileMap, RuntimeErrorPayload } from '../../types.ts'
import { getCloudApiBase } from '../cloud/index.ts'
import { tZh } from '../i18n/runtime.ts'
import { collectClassicRuntimeErrors } from './syntaxGate.ts'
import { htmlIdPreserveError } from './htmlIdPreserve.ts'
import {
  listUnresolvedWorkspaceRefs,
  type UnresolvedWorkspaceRef,
} from '../runtime/assembleWorkspace.mjs'
import {
  buildRuntimeDocument,
  formatRuntimeErrors,
  isRuntimeMessage,
} from '../runtime.ts'
import { HIDDEN_PROBE_FRAME_STYLE } from './hiddenFrame.ts'

export type { UnresolvedWorkspaceRef }

export const DEFAULT_PREVIEW_WAIT_MS = 500
export const MAX_PREVIEW_WAIT_MS = 2000
export const MAX_CHECK_PREVIEW_PER_RUN = 3

/** Brief pause after first serious error so clustered throws can arrive. */
const EARLY_EXIT_DEBOUNCE_MS = 80

export interface PreviewCheckOptions {
  recordContractVersion?: PocketApp['recordContractVersion']
  requestedCapabilities?: PocketApp['requestedCapabilities']
  files: AppFileMap
  entry: string
  waitMs?: number
  documentOptions?: Parameters<typeof buildRuntimeDocument>[2]
  previewHost?: 'run' | 'voxel'
  locale?: string
  onParentMessage?: (event: MessageEvent) => void
}

export interface PreviewCheckResult {
  ok: boolean
  waitMs: number
  /** True when no DOM (e.g. Node test runner) and no injected runner. */
  unsupported?: boolean
  bootError?: string
  /** Source HTML relative refs that srcdoc cannot load. */
  unresolved?: UnresolvedWorkspaceRef[]
  /** error + unhandledrejection */
  errors: RuntimeErrorPayload[]
  /** console.error bridge payloads (warn only; do not fail) */
  consoles: RuntimeErrorPayload[]
  /** Which preview host ran this check. */
  previewHost?: 'run' | 'voxel'
}

export type PreviewCheckRunner = (
  options: PreviewCheckOptions & { waitMs: number },
) => Promise<PreviewCheckResult>

let injectedRunner: PreviewCheckRunner | null = null

/** Test hook: replace iframe runner. Pass null to restore default. */
export function setPreviewCheckRunner(runner: PreviewCheckRunner | null): void {
  injectedRunner = runner
}

export function clampPreviewWaitMs(raw?: number): number {
  if (raw === undefined || Number.isNaN(raw)) return DEFAULT_PREVIEW_WAIT_MS
  const n = Math.floor(Number(raw))
  if (!Number.isFinite(n) || n < 0) return DEFAULT_PREVIEW_WAIT_MS
  return Math.min(MAX_PREVIEW_WAIT_MS, n)
}

export function partitionRuntimePayloads(payloads: RuntimeErrorPayload[]): {
  errors: RuntimeErrorPayload[]
  consoles: RuntimeErrorPayload[]
} {
  const errors: RuntimeErrorPayload[] = []
  const consoles: RuntimeErrorPayload[] = []
  for (const p of payloads) {
    if (p.type === 'console') consoles.push(p)
    else errors.push(p)
  }
  return { errors, consoles: consoles.slice(-30) }
}

export function formatUnresolvedWorkspaceRef(ref: UnresolvedWorkspaceRef): string {
  if (ref.kind === 'page') {
    return tZh('studio.previewCheck.otherPage', { path: ref.path })
  }
  if (ref.kind === 'media') {
    return tZh('studio.previewCheck.relativeMedia', { path: ref.path })
  }
  return tZh('studio.previewCheck.missingFile', { path: ref.path })
}

export function collectUnresolvedWorkspaceRefs(
  files: AppFileMap,
  entry: string,
): UnresolvedWorkspaceRef[] {
  const html = files[entry] || files['index.html'] || ''
  return listUnresolvedWorkspaceRefs(html, files)
}

function mergeUnresolvedRefs(
  result: PreviewCheckResult,
  unresolved: UnresolvedWorkspaceRef[],
): PreviewCheckResult {
  if (unresolved.length === 0) {
    return { ...result, unresolved: [] }
  }
  const extra: RuntimeErrorPayload[] = unresolved.map((ref) => ({
    type: 'error',
    message: formatUnresolvedWorkspaceRef(ref),
  }))
  return {
    ...result,
    ok: false,
    unsupported: undefined,
    unresolved,
    errors: extra.concat(result.errors),
  }
}

/**
 * Load workspace in a hidden sandboxed iframe (same policy as RunnerFrame),
 * collect sepzok-runtime error bridge messages, then settle.
 */
export async function runPreviewCheck(
  options: PreviewCheckOptions,
): Promise<PreviewCheckResult> {
  const waitMs = clampPreviewWaitMs(options.waitMs)
  const opts = { ...options, waitMs }
  const unresolved = collectUnresolvedWorkspaceRefs(options.files, options.entry)
  const classicErrors = collectClassicRuntimeErrors(
    options.files,
    options.previewHost === 'voxel',
  )
  if (classicErrors.length > 0) {
    return {
      ok: false,
      waitMs,
      unresolved: [],
      errors: classicErrors.map((message) => ({ type: 'error' as const, message })),
      consoles: [],
    }
  }
  const missingIdError = htmlIdPreserveError(options.files, options.locale)
  if (missingIdError) {
    return {
      ok: false,
      waitMs,
      unresolved: [],
      errors: [{ type: 'error' as const, message: missingIdError }],
      consoles: [],
    }
  }

  if (injectedRunner) {
    return mergeUnresolvedRefs(await injectedRunner(opts), unresolved)
  }

  const store = previewStore(options.files, options.requestedCapabilities, options.recordContractVersion)
  let srcdoc: string
  try {
    srcdoc = buildRuntimeDocument(options.files, options.entry, {
      storageSnapshot: {},
      storeBridge: Boolean(store),
      cloudApiBase: getCloudApiBase(),
      observeConsole: true,
      ...options.documentOptions,
    }).srcdoc
  } catch (err) {
    const bootError = err instanceof Error ? err.message : String(err)
    return mergeUnresolvedRefs(
      {
        ok: false,
        waitMs,
        bootError,
        errors: [{ type: 'error', message: bootError }],
        consoles: [],
      },
      unresolved,
    )
  }

  if (typeof document === 'undefined') {
    if (unresolved.length > 0) {
      return mergeUnresolvedRefs(
        { ok: true, waitMs, errors: [], consoles: [] },
        unresolved,
      )
    }
    return {
      ok: false,
      waitMs,
      unsupported: true,
      unresolved: [],
      errors: [],
      consoles: [],
    }
  }

  return new Promise((resolve) => {
    const collected: RuntimeErrorPayload[] = []
    let settled = false
    let earlyTimer: number | undefined
    let settleTimer: number | undefined

    const iframe = document.createElement('iframe')
    if (PERSONAL_WEB) iframe.setAttribute('allow', PERSONAL_PERMISSIONS)
    iframe.setAttribute(
      'sandbox',
      PERSONAL_WEB ? PERSONAL_SANDBOX : 'allow-scripts allow-forms allow-modals allow-popups',
    )
    iframe.setAttribute('aria-hidden', 'true')
    iframe.title = 'pocket-preview-check'
    iframe.style.cssText = HIDDEN_PROBE_FRAME_STYLE

    const finish = () => {
      if (settled) return
      settled = true
      window.clearTimeout(earlyTimer)
      window.clearTimeout(settleTimer)
      window.removeEventListener('message', onMessage)
      iframe.remove()
      const { errors, consoles } = partitionRuntimePayloads(collected)
      resolve(
        mergeUnresolvedRefs(
          {
            ok: errors.length === 0,
            waitMs,
            errors,
            consoles,
          },
          unresolved,
        ),
      )
    }

    const onMessage = (event: MessageEvent) => {
      options.onParentMessage?.(event)
      if (iframe.contentWindow && event.source !== iframe.contentWindow) return
      store?.(iframe.contentWindow, event)
      if (!isRuntimeMessage(event.data)) return
      collected.push(event.data.payload)
      if (event.data.payload.type !== 'console') {
        window.clearTimeout(earlyTimer)
        earlyTimer = window.setTimeout(finish, EARLY_EXIT_DEBOUNCE_MS)
      }
    }

    window.addEventListener('message', onMessage)
    document.body.appendChild(iframe)
    iframe.srcdoc = srcdoc
    settleTimer = window.setTimeout(finish, waitMs)
  })
}

export function formatPreviewCheckContent(
  result: PreviewCheckResult,
  checkCount: number,
  /** null = 不限；省略则不限 */
  maxPerRun: number | null = null,
): string {
  // Agent-facing tool result: always zh-CN (do not follow UI locale).
  const limitNote =
    maxPerRun == null
      ? tZh('studio.previewCheck.countUnlimited', { count: checkCount })
      : tZh('studio.previewCheck.countLimited', {
          count: checkCount,
          max: maxPerRun,
        })

  const hostNote = result.previewHost ? `previewHost=${result.previewHost}` : ''

  if (result.unsupported) {
    return [
      tZh('studio.previewCheck.unsupported'),
      tZh('studio.previewCheck.unsupportedHint'),
      limitNote,
      hostNote,
    ]
      .filter(Boolean)
      .join('\n')
  }

  if (result.bootError) {
    return [
      tZh('studio.previewCheck.bootFailed', { message: result.bootError }),
      tZh('studio.previewCheck.bootHint'),
      limitNote,
      hostNote,
    ]
      .filter(Boolean)
      .join('\n')
  }

  const consoleNote =
    result.consoles.length > 0
      ? tZh('studio.previewCheck.consoleNote', {
          report: formatRuntimeErrors(result.consoles),
        })
      : ''

  if (result.ok) {
    return [
      tZh('studio.previewCheck.ok', { waitMs: result.waitMs }),
      limitNote,
      consoleNote,
      hostNote,
    ]
      .filter(Boolean)
      .join('\n')
  }

  const report = formatRuntimeErrors(result.errors)
  const atLimit = maxPerRun != null && checkCount >= maxPerRun
  const locateHint = tZh('studio.previewCheck.locateHint')
  const nextHint = atLimit
    ? tZh('studio.previewCheck.atLimit', { locateHint })
    : tZh('studio.previewCheck.retryHint', { locateHint })

  return [
    tZh('studio.previewCheck.failed', {
      count: result.errors.length,
      waitMs: result.waitMs,
    }),
    report,
    nextHint,
    limitNote,
    consoleNote,
    hostNote,
  ]
    .filter(Boolean)
    .join('\n\n')
}
