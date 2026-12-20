import { PERSONAL_WEB } from '../personalWeb.ts'
import type { AppFileMap } from '../../types'
import {
  appendBeforeBodyClose,
  assembleAppHtml,
  embedWorkspaceScript,
  stripModuleSyntax,
} from './assembleWorkspace.mjs'
import { t } from '../i18n/runtime.ts'
import {
  assertRuntimeCharsWithinLimit,
  runtimeInlineSourceChars,
} from '../runtimeSrcdocLimit.ts'
import { applyOnDeviceCoreKitScriptSrcs } from '../assetKits/ondevice.ts'
import { installCloudBridge } from './cloudBridge.ts'
import { HIDDEN_FRAME_SILENCE_SCRIPT } from '../runtimeSilence.ts'
import {
  installNetworkAuditIframeBridge,
  isNetworkBlocked,
  networkAuditCspMeta,
} from '../networkAudit/index.ts'
import { WIDGET_SURFACE_BRIDGE } from './sandboxBridges.ts'
import { injectBridge, assembleAgentHarness, embedInlineScript, injectHead } from './injectBridge.ts'

export interface RuntimeDocument {
  srcdoc: string
}

/**
 * Build a sandboxed srcdoc document.
 * CSS and most JS are inlined as classic tags so scripts run without
 * allow-same-origin (ES modules are blocked in null-origin sandboxes).
 * Fat hosted asset kits use CloudBase `<script src>` instead of inlining.
 *
 * Adding or changing a `window.sepzok.*` bridge is a Studio Agent contract change:
 * also ship a snippet under `src/lib/agent/platform-examples/`, sync `catalog.ts`,
 * and index it in `systemPrompt.ts`. See `.cursor/rules/pocket-platform-agent-examples.mdc`.
 */
export interface BuildRuntimeOptions {
  /** Inject home-capable marker; host RPC is handled by RunnerFrame + preset client. */
  hostBridge?: boolean
  /** When set, inject a localStorage polyfill backed by host IndexedDB. */
  storageSnapshot?: Record<string, string>
  /** Inject sepzok.remind bridge (requires host handler + app id). */
  remindBridge?: boolean
  /** Inject sepzok.keepAlive (ongoing session; requires host handler + app id). */
  keepAliveBridge?: boolean
  /** Inject sepzok.listPreview (home-list line; requires host handler + app id). */
  listPreviewBridge?: boolean
  /** Inject sepzok.quickAction (home-list shortcut consume; requires app id). */
  quickActionBridge?: boolean
  /** Inject sepzok.scan (host home-scan consume; requires app id). */
  scanBridge?: boolean
  /** Inject sepzok.home.info (top info-bar notices). */
  homeInfoBridge?: boolean
  /** Inject sepzok.alert fullscreen call-style bridge (requires host handler + app id). */
  alertBridge?: boolean
  /** Inject sepzok.share bridge (RunView only; not Studio preview). */
  shareBridge?: boolean
  /** Inject sepzok.ports bridge (RunView only; scene composition). */
  portsBridge?: boolean
  /** Inject sepzok.lan bridge (RunView and Studio preview; isAvailable probes the host). */
  lanBridge?: boolean
  /** Inject sepzok.capability bridge (use/edit surfaces; not skin stubs). */
  storeBridge?: boolean
  capabilityBridge?: boolean
  /** Inject sepzok.harness bridge (RunView; archive sessions / rules). */
  harnessBridge?: boolean
  /** Inject sepzok.draw (RunView; in-process sprite_build). */
  drawBridge?: boolean
  /** Inject sepzok.voxel (RunView; high-level world ops). */
  voxelBridge?: boolean
  /** Inject sepzok.device. Default on for tests; RunnerFrame gates by plugin space. */
  deviceBridge?: boolean
  /** Inject sepzok.web when the web.search plugin is applied. */
  webBridge?: boolean
  /** Inject sepzok.media (host camera / album). RunnerFrame gates by device.media. */
  mediaBridge?: boolean
  /** Inject sepzok.files.save (this-phone album / downloads). */
  filesBridge?: boolean
  /** Inject sepzok.camera (host live frames). Independent of media pick. */
  cameraBridge?: boolean
  /** Inject sepzok.session (host-mediated session-data). */
  sessionBridge?: boolean
  /** Inject sepzok.activity (step totals). RunnerFrame gates by device.activity. */
  activityBridge?: boolean
  /** Inject sepzok.motion (IMU). RunnerFrame gates by device.motion. */
  motionBridge?: boolean
  /** Inject sepzok.gamepad. RunnerFrame gates by gamepad.bridge. */
  gamepadBridge?: boolean
  /** Inject sepzok.shake (host-computed shake). RunnerFrame gates by device.motion. */
  shakeBridge?: boolean
  /** Inject sepzok.translate (zh↔en). Opt-in; no host-space gate. */
  translateBridge?: boolean
  /** Inject sepzok.clipboard.write. Default on (copy is a general capability). */
  clipboardBridge?: boolean
  /** Inject sepzok.ime. RunnerFrame gates by speech.ime + source marker. */
  imeBridge?: boolean
  /** Attach sepzok.ime.pinyin. RunnerFrame gates by ime.pinyin + source marker. */
  imePinyinBridge?: boolean
  /** Inject sepzok.connections (paired-connection vault shared across light apps). */
  connectionsBridge?: boolean
  /**
   * Stamp the host's resolved online API root into sepzok.cloud.getApiBase.
   * official → baked VITE_CLOUD_API_BASE; selfhost → that URL; offline → null.
   * Pass explicitly (including null) so the app never asks the user to type a URL.
   */
  cloudApiBase?: string | null
  /**
   * Inject pocketTest harness for Studio Agent run_tests.
   * Append after bridges so it can wrap sepzok.capability.
   */
  testHarness?: boolean
  /**
   * Inject step-wise pocket-interact bridge for Studio Agent interact_preview.
   * Not used by visible preview / check_preview.
   */
  interactHarness?: boolean
  /** Inject console.log ring + error probe for Agent check_preview. */
  observeConsole?: boolean
  /** Extra classic scripts after workspace JS (e.g. tests/ui.js bodies). */
  appendScripts?: string[]
  /** Light-app id for network audit rows. */
  appId?: string
  /**
   * Host surface. `widget` stamps status().surface and clamps the document
   * to the host cell (no 100vh / keep-alive).
   */
  surface?: 'run' | 'widget'
}

export function buildRuntimeDocument(
  files: AppFileMap,
  entry = 'index.html',
  options: BuildRuntimeOptions = {},
): RuntimeDocument {
  const htmlRaw = files[entry] || files['index.html']
  if (!htmlRaw) {
    throw new Error(t('errors.runtime.missingIndexHtml'))
  }

  assertRuntimeCharsWithinLimit(runtimeInlineSourceChars(files, entry))

  let html = assembleAppHtml(files, entry)
  html = applyOnDeviceCoreKitScriptSrcs(html)

  html = injectBridge(
    html,
    Boolean(options.hostBridge),
    options.storageSnapshot,
    Boolean(options.remindBridge),
    Boolean(options.capabilityBridge),
    Boolean(options.shareBridge),
    Boolean(options.lanBridge),
    Boolean(options.alertBridge),
    Boolean(options.portsBridge),
    Boolean(options.harnessBridge),
    Boolean(options.listPreviewBridge),
    Boolean(options.quickActionBridge),
    Boolean(options.scanBridge),
    Boolean(options.homeInfoBridge),
    false,
    Boolean(options.drawBridge),
    Boolean(options.voxelBridge),
    options.deviceBridge !== false,
    Boolean(options.webBridge),
    Boolean(options.mediaBridge),
    options.clipboardBridge !== undefined
      ? options.clipboardBridge === true
      : Object.values(files).some(
          (body) => typeof body === 'string' && body.includes('sepzok.clipboard'),
        ),
    options.connectionsBridge !== undefined
      ? options.connectionsBridge === true
      : Object.values(files).some(
          (body) =>
            typeof body === 'string' && body.includes('sepzok.connections'),
        ),
    Boolean(options.imeBridge),
    Boolean(options.imePinyinBridge),
    Boolean(options.activityBridge),
    Boolean(options.motionBridge),
    Boolean(options.gamepadBridge),
    Boolean(options.shakeBridge),
    Boolean(options.translateBridge),
    Boolean(options.keepAliveBridge) && options.surface !== 'widget',
    Boolean(options.cameraBridge),
    Boolean(options.filesBridge),
    Boolean(options.sessionBridge),
    Boolean(options.storeBridge),
    files['db-schema.json'],
  )

  if (options.surface === 'widget' && !html.includes('__sepzokWidgetSurfaceInjected')) {
    html = injectHead(html, WIDGET_SURFACE_BRIDGE)
  }

  if (!html.includes('__sepzokNetworkAuditInjected')) {
    html = injectHead(
      html,
      installNetworkAuditIframeBridge({
        blocked: isNetworkBlocked(),
        appId: options.appId ?? '',
      }),
    )
  }
  const csp = networkAuditCspMeta(isNetworkBlocked())
  if (csp && !html.includes('data-sepzap-network-csp')) {
    html = injectHead(html, csp)
  }

  if (!PERSONAL_WEB && 'cloudApiBase' in options && !html.includes('__sepzokCloudInjected')) {
    html = injectHead(html, installCloudBridge(options.cloudApiBase ?? null))
  }

  if (options.observeConsole || options.testHarness || options.interactHarness) {
    html = injectHead(html, HIDDEN_FRAME_SILENCE_SCRIPT)
    html = appendBeforeBodyClose(
      html,
      assembleAgentHarness({
        helpers: true,
        test: Boolean(options.testHarness),
        interact: Boolean(options.interactHarness),
      }),
    )
  }

  const extras = options.appendScripts || []
  if (extras.length) {
    const extraBlock = extras
      .map((body) => embedInlineScript(stripModuleSyntax(body)))
      .join('\n')
    html = appendBeforeBodyClose(html, extraBlock)
  }

  assertRuntimeCharsWithinLimit(html.length)
  return { srcdoc: html }
}

/**
 * Synthetic blank document for unit tests (no app entry UI).
 * Includes only explicit includePaths + appendScripts, plus test harness.
 */
export function buildUnitTestDocument(options: {
  includeScripts: Array<[string, string]>
  testScripts: string[]
  storageSnapshot?: Record<string, string>
}): RuntimeDocument {
  let html =
    '<!DOCTYPE html><html><head><meta charset="UTF-8" /><title>pocket-unit</title></head><body></body></html>'
  const scriptBlock = options.includeScripts
    .map(([path, content]) => embedWorkspaceScript(path, content))
    .join('\n')
  if (scriptBlock) html = appendBeforeBodyClose(html, scriptBlock)
  html = injectBridge(
    html,
    false,
    options.storageSnapshot ?? {},
    false,
    false,
    false,
    false,
    false,
    false,
    false,
  )
  if (!html.includes('__sepzokNetworkAuditInjected')) {
    html = injectHead(
      html,
      installNetworkAuditIframeBridge({
        blocked: isNetworkBlocked(),
        appId: '',
      }),
    )
  }
  html = appendBeforeBodyClose(
    html,
    assembleAgentHarness({ helpers: true, test: true }),
  )
  const tests = (options.testScripts || [])
    .map((body) => embedInlineScript(stripModuleSyntax(body)))
    .join('\n')
  if (tests) html = appendBeforeBodyClose(html, tests)
  return { srcdoc: html }
}
