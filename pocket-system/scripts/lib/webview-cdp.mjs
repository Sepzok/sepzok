/**
 * Shared CDP helpers for the Sepzok Android WebView.
 * Keep evaluate timeouts hard: a busy main thread (first-run TTS / SLM)
 * used to queue Runtime.evaluate until the script printed nothing and exited 0.
 */

export const DEFAULT_EVAL_TIMEOUT_MS = 6000

export const BUSY_MAIN_THREAD_HINT =
  'WebView main thread did not answer Runtime.evaluate. First-run TTS (speakFirstRunLine / playHostTts) and offline SLM/Popal queue JS — emulator -no-audio does not skip synthesize+decode. Run: npm run emu:cdp -- ready'

export function evalTimeoutMs(env = process.env) {
  const raw = env.WEBVIEW_EVAL_TIMEOUT_MS
  const n = raw != null && raw !== '' ? Number(raw) : DEFAULT_EVAL_TIMEOUT_MS
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_EVAL_TIMEOUT_MS
}

/** Always one stdout line. JSON.stringify(undefined) is empty and looked like success. */
export function formatEvalOutput(val) {
  if (typeof val === 'string') return val
  if (val === undefined) return 'null'
  return JSON.stringify(val)
}

export function cdpValue(message) {
  if (message?.result?.exceptionDetails) {
    const detail = message.result.exceptionDetails
    throw new Error(detail.text || JSON.stringify(detail))
  }
  const result = message?.result?.result
  if (!result) {
    throw new Error(`empty-cdp-result: ${BUSY_MAIN_THREAD_HINT}`)
  }
  return result.value
}

export function timeoutError(ms) {
  return new Error(`cdp-timeout ${ms}ms. ${BUSY_MAIN_THREAD_HINT}`)
}

export function isStudioToolHostUrl(url) {
  try {
    return new URL(String(url || '')).searchParams.get('studioToolHost') === '1'
  } catch {
    return String(url || '').includes('studioToolHost=1')
  }
}

/** Native Studio live preview overlay (`StudioLivePreviewFrame`). */
export function isLivePreviewFrameUrl(url) {
  try {
    const parsed = new URL(String(url || ''))
    return parsed.pathname === '/preview-frame' || parsed.pathname.startsWith('/preview-frame/')
  } catch {
    return String(url || '').includes('/preview-frame')
  }
}

/** Claimed keyboard slot (`ImeKeyboardWebView` loadDataWithBaseURL). */
export function isImeKeyboardUrl(url) {
  try {
    return new URL(String(url || '')).hostname === 'ime.pocket.runtime'
  } catch {
    return String(url || '').includes('ime.pocket.runtime')
  }
}

/**
 * Default: host UI, not the Studio tool WebView (`?studioToolHost=1` is often /json[0]).
 * WEBVIEW_TARGET still pins a /json page index.
 */
/** Light-app runner is a sandboxed srcdoc iframe; parent JS cannot read it. */
export function wantRunnerFrame(env = process.env) {
  const raw = String(env.WEBVIEW_FRAME || '').trim().toLowerCase()
  return raw === '1' || raw === 'true' || raw === 'runner' || raw === 'iframe'
}

export function pickRunnerFrameId(frameTree) {
  const root =
    frameTree?.result?.frameTree || frameTree?.frameTree || frameTree || {}
  const children = Array.isArray(root.childFrames) ? root.childFrames : []
  const srcdoc = children.find((child) => {
    const url = String(child?.frame?.url || '')
    return url === 'about:srcdoc' || url.startsWith('about:srcdoc')
  })
  if (srcdoc?.frame?.id) return String(srcdoc.frame.id)
  if (children[0]?.frame?.id) return String(children[0].frame.id)
  return ''
}

/**
 * Nested `/live/{entry}` inside native `/preview-frame`.
 * Sandbox omits allow-same-origin so parent JS cannot read contentDocument;
 * CDP must evaluate in this child frame.
 */
export function pickLiveEntryFrameId(frameTree) {
  const root =
    frameTree?.result?.frameTree || frameTree?.frameTree || frameTree || {}
  const children = Array.isArray(root.childFrames) ? root.childFrames : []
  const live = children.find((child) => {
    const url = String(child?.frame?.url || '')
    try {
      return new URL(url).pathname.startsWith('/live/')
    } catch {
      return url.includes('/live/')
    }
  })
  if (live?.frame?.id) return String(live.frame.id)
  return pickRunnerFrameId(frameTree)
}

export function pickDefaultContextIdForFrame(events, frameId) {
  const id = String(frameId || '')
  if (!id) return null
  const matches = (Array.isArray(events) ? events : [])
    .filter((row) => row?.method === 'Runtime.executionContextCreated')
    .map((row) => row.params?.context)
    .filter(
      (ctx) =>
        ctx &&
        String(ctx.auxData?.frameId || '') === id &&
        ctx.auxData?.isDefault !== false,
    )
  const last = matches[matches.length - 1]
  return typeof last?.id === 'number' ? last.id : null
}

export function pickWebviewPages(pages, env = process.env) {
  const list = Array.isArray(pages) ? pages.filter(Boolean) : []
  const wantIdxRaw = env.WEBVIEW_TARGET
  if (wantIdxRaw != null && String(wantIdxRaw).trim() !== '') {
    const idx = Number(wantIdxRaw)
    const hit = Number.isInteger(idx) ? list[idx] : null
    return hit ? [hit] : []
  }
  const host = list.filter(
    (page) =>
      !isStudioToolHostUrl(page.url) &&
      !isImeKeyboardUrl(page.url) &&
      !isLivePreviewFrameUrl(page.url),
  )
  if (host.length) return host
  return list.filter(
    (page) => !isImeKeyboardUrl(page.url) && !isLivePreviewFrameUrl(page.url),
  )
}

/** Native create-preview isolate pages (`/preview-frame`). */
export function pickLivePreviewPages(pages) {
  const list = Array.isArray(pages) ? pages.filter(Boolean) : []
  return list.filter(
    (page) => page && page.type === 'page' && isLivePreviewFrameUrl(page.url),
  )
}

export function raceTimeout(promise, ms, onTimeout) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(timeoutError(ms))
      try {
        onTimeout?.()
      } catch {
        /* close is best-effort after the timeout has already won */
      }
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}
