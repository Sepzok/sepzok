import { installStoreBridge } from './storeBridge.ts'
import { PERSONAL_WEB } from '../personalWeb.ts'
import { rewriteLightAppStorageMap } from '../officialAppIds.ts'
import { buildSandboxStorageBridgeIife } from '../runtimeStorageBridge.ts'
import { escapeScriptForHtmlEmbed } from './assembleWorkspace.mjs'
import helpersHarnessSrc from './agentHarness/helpers.js?raw'
import interactHarnessSrc from './agentHarness/interact.js?raw'
import testHarnessSrc from './agentHarness/test.js?raw'
import { installDeviceBridge } from './deviceBridge.ts'
import { installClipboardBridge } from './clipboardBridge.ts'
import { installImeBridge } from './imeBridge.ts'
import { installConnectionsBridge } from './connectionsBridge.ts'
import { installRemindBridge } from './remindBridge.ts'
import { installKeepAliveBridge } from './keepAliveBridge.ts'
import { installListPreviewBridge } from './listPreviewBridge.ts'
import { installQuickActionBridge } from './quickActionBridge.ts'
import { installScanBridge } from './scanBridge.ts'
import { installHomeInfoBridge } from './homeInfoBridge.ts'
import { installAlertBridge } from './alertBridge.ts'
import { installShareBridge } from './shareBridge.ts'
import { installMediaBridge } from './mediaBridge.ts'
import { installFilesBridge } from './filesBridge.ts'
import { installActivityBridge } from './activityBridge.ts'
import { installCameraBridge } from './cameraBridge.ts'
import { installSessionBridge } from './sessionBridge.ts'
import { installMotionBridge } from './motionBridge.ts'
import { installGamepadBridge } from './gamepadBridge.ts'
import { installShakeBridge } from './shakeBridge.ts'
import { installTranslateBridge } from './translateBridge.ts'
import { installDrawBridge } from './drawBridge.ts'
import { installVoxelBridge } from './voxelBridge.ts'
import { installVoxelHudStyles, installVoxelOverlayPassThrough } from '../voxel/hud.ts'
import {
  UNLOAD_GUARD_BRIDGE,
  LAYOUT_BASELINE_STYLE,
  LAYOUT_ASSIST_BRIDGE,
  PREVIEW_CAPTURE_BRIDGE,
  PORTS_BRIDGE,
  LAN_BRIDGE,
  CAPABILITY_BRIDGE,
  WEB_BRIDGE,
  HARNESS_BRIDGE,
  ERROR_BRIDGE,
  MOBILE_VIEWPORT_CONTENT,
} from './sandboxBridges.ts'
import { HOST_BRIDGE } from './sandboxBridges.ts'
export function embedInlineScript(body: string): string {
  return `<script>\n${escapeScriptForHtmlEmbed(body)}\n</script>`
}

function buildStorageBridge(initial: Record<string, string>): string {
  return embedInlineScript(buildSandboxStorageBridgeIife(initial ?? {}))
}

export function injectHead(html: string, snippet: string): string {
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n${snippet}`)
  }
  return `${snippet}\n${html}`
}

/** Ensure viewport-fit=cover so env(safe-area-inset-*) works on notched devices. */
export function ensureMobileViewportMeta(html: string): string {
  const viewportRe = /<meta\b[^>]*name=["']viewport["'][^>]*>/i
  if (viewportRe.test(html)) {
    return html.replace(viewportRe, (tag) => {
      if (
        /viewport-fit\s*=\s*cover/i.test(tag) &&
        /interactive-widget\s*=\s*resizes-content/i.test(tag)
      ) {
        return tag
      }
      if (/content\s*=\s*["'][^"']*["']/i.test(tag)) {
        return tag.replace(
          /content\s*=\s*["'][^"']*["']/i,
          `content="${MOBILE_VIEWPORT_CONTENT}"`,
        )
      }
      return `<meta name="viewport" content="${MOBILE_VIEWPORT_CONTENT}" />`
    })
  }
  return injectHead(
    html,
    `<meta name="viewport" content="${MOBILE_VIEWPORT_CONTENT}" />`,
  )
}

export function injectBridge(
  html: string,
  hostBridge: boolean,
  storageSnapshot?: Record<string, string>,
  remindBridge = false,
  capabilityBridge = false,
  shareBridge = false,
  lanBridge = false,
  alertBridge = false,
  portsBridge = false,
  harnessBridge = false,
  listPreviewBridge = false,
  quickActionBridge = false,
  scanBridge = false,
  homeInfoBridge = false,
  _p3dBridge = false,
  drawBridge = false,
  voxelBridge = false,
  deviceBridge = true,
  webBridge = false,
  mediaBridge = false,
  clipboardBridge = false,
  connectionsBridge = false,
  imeBridge = false,
  imePinyinBridge = false,
  activityBridge = false,
  motionBridge = false,
  gamepadBridge = false,
  shakeBridge = false,
  translateBridge = false,
  keepAliveBridge = false,
  cameraBridge = false,
  filesBridge = false,
  sessionBridge = false,
  storeBridge = false,
  storeSchema?: string,
): string {
  let out = ensureMobileViewportMeta(html)
  if (!out.includes('__sepzokUnloadGuardInjected')) {
    out = injectHead(out, UNLOAD_GUARD_BRIDGE)
  }
  if (!out.includes('data-sepzok-layout')) {
    out = injectHead(out, LAYOUT_BASELINE_STYLE)
  }
  if (!out.includes('__sepzokLayoutAssistBridge')) {
    out = injectHead(out, LAYOUT_ASSIST_BRIDGE)
  }
  if (!out.includes('__sepzokPreviewCaptureInjected')) {
    out = injectHead(out, PREVIEW_CAPTURE_BRIDGE)
  }
  // All surfaces, including agent previews. Retain only local persistence,
  // layout, preview capture and runtime diagnostics.
  if (PERSONAL_WEB) {
    out = injectHead(out, buildStorageBridge(storageSnapshot ?? {}))
    return injectHead(out, ERROR_BRIDGE)
  }
  if (deviceBridge && !out.includes('__sepzokDeviceInjected')) {
    out = injectHead(out, installDeviceBridge())
  }
  if (clipboardBridge && !out.includes('__sepzokClipboardInjected')) {
    out = injectHead(out, installClipboardBridge())
  }
  if (imeBridge && !out.includes('__sepzokImeInjected')) {
    out = injectHead(out, installImeBridge({ pinyin: imePinyinBridge }))
  }
  if (connectionsBridge && !out.includes('__sepzokConnectionsInjected')) {
    out = injectHead(out, installConnectionsBridge())
  }
  // Always inject: sandboxed srcdoc has no allow-same-origin; probe uses native
  // localStorage when available, otherwise installs the IndexedDB-backed shim.
  out = injectHead(out, buildStorageBridge(rewriteLightAppStorageMap(storageSnapshot) ?? storageSnapshot ?? {}))
  if (remindBridge && !out.includes('__sepzokRemindInjected')) {
    out = injectHead(out, installRemindBridge())
  }
  if (keepAliveBridge && !out.includes('__sepzokKeepAliveInjected')) {
    out = injectHead(out, installKeepAliveBridge())
  }
  if (listPreviewBridge && !out.includes('__sepzokListPreviewInjected')) {
    out = injectHead(out, installListPreviewBridge())
  }
  if (quickActionBridge && !out.includes('__sepzokQuickActionInjected')) {
    out = injectHead(out, installQuickActionBridge())
  }
  if (scanBridge && !out.includes('__sepzokScanInjected')) {
    out = injectHead(out, installScanBridge())
  }
  if (homeInfoBridge && !out.includes('__sepzokHomeInfoInjected')) {
    out = injectHead(out, installHomeInfoBridge())
  }
  if (alertBridge && !out.includes('__sepzokAlertInjected')) {
    out = injectHead(out, installAlertBridge())
  }
  if (shareBridge && !out.includes('__sepzokShareInjected')) {
    out = injectHead(out, installShareBridge())
  }
  if (mediaBridge && !out.includes('__sepzokMediaInjected')) {
    out = injectHead(out, installMediaBridge())
  }
  if (filesBridge && !out.includes('__sepzokFilesInjected')) {
    out = injectHead(out, installFilesBridge())
  }
  if (activityBridge && !out.includes('__sepzokActivityInjected')) {
    out = injectHead(out, installActivityBridge())
  }
  if (cameraBridge && !out.includes('__sepzokCameraInjected')) {
    out = injectHead(out, installCameraBridge())
  }
  if (sessionBridge && !out.includes('__sepzokSessionInjected')) {
    out = injectHead(out, installSessionBridge())
  }
  if (motionBridge && !out.includes('__sepzokMotionInjected')) {
    out = injectHead(out, installMotionBridge())
  }
  if (gamepadBridge && !out.includes('__sepzokGamepadInjected')) {
    out = injectHead(out, installGamepadBridge())
  }
  if (shakeBridge && !out.includes('__sepzokShakeInjected')) {
    out = injectHead(out, installShakeBridge())
  }
  if (translateBridge && !out.includes('__sepzokTranslateInjected')) {
    out = injectHead(out, installTranslateBridge())
  }
  if (drawBridge && !out.includes('__sepzokDrawInjected')) {
    out = injectHead(out, installDrawBridge())
  }
  if (voxelBridge && !out.includes('__sepzokVoxelInjected')) {
    out = injectHead(out, installVoxelHudStyles() + installVoxelOverlayPassThrough() + installVoxelBridge())
  }
  if (portsBridge && !out.includes('__sepzokPortsInjected')) {
    out = injectHead(out, PORTS_BRIDGE)
  }
  if (lanBridge && !out.includes('__sepzokLanInjected')) {
    out = injectHead(out, LAN_BRIDGE)
  }
  if (storeBridge && !out.includes('__sepzokStoreInjected')) {
    out = injectHead(out, installStoreBridge(html, storeSchema))
  }
  if (capabilityBridge && !out.includes('__sepzokCapabilityInjected')) {
    out = injectHead(out, CAPABILITY_BRIDGE)
  }
  if (
    webBridge &&
    capabilityBridge &&
    !out.includes('__sepzokWebInjected')
  ) {
    out = injectHead(out, WEB_BRIDGE)
  }
  if (harnessBridge && !out.includes('__sepzokHarnessInjected')) {
    out = injectHead(out, HARNESS_BRIDGE)
  }
  if (!out.includes('source: \'sepzok-runtime\'') && !out.includes('sepzok-runtime')) {
    out = injectHead(out, ERROR_BRIDGE)
  }
  if (hostBridge && !out.includes('data-sepzap-home')) {
    out = injectHead(out, HOST_BRIDGE)
  }
  return out
}

export function assembleAgentHarness(options: {
  helpers?: boolean
  test?: boolean
  interact?: boolean
}): string {
  const parts: string[] = []
  if (options.helpers || options.test || options.interact) {
    parts.push(helpersHarnessSrc)
  }
  if (options.test) parts.push(testHarnessSrc)
  if (options.interact) parts.push(interactHarnessSrc)
  return parts.map((body) => embedInlineScript(body)).join('\n')
}
