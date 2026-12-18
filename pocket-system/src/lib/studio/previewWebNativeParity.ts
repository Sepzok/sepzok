/**
 * Create-preview contracts that must exist on BOTH paths:
 *
 * - Web: `PreviewDeviceFrame` / DOM inside `PreviewFloatWindow` when
 *   `nativeIsolatePreview` is false.
 * - Installed Android: native overlay document from `StudioLivePreviewFrame.kt`
 *   (the chrome WebView only owns a slot; it cannot paint over the overlay).
 *
 * Fork in UI: `PreviewFloatWindow` — `nativeIsolatePreview ? … : PreviewDeviceFrame`.
 * Guard: `previewWebNativeParity.test.ts` reads both trees and fails if a side
 * drops its markers. Adding a dual-path preview feature = add a row here, put the
 * markers in both trees, keep the numbers aligned.
 *
 * Do not “fix web only” and assume the phone is covered.
 */

export type PreviewParityMarker = {
  /** Repo-relative path. */
  file: string
  /** Must match in that file. */
  re: RegExp
  /** Shown when the match is missing. */
  need: string
}

export type PreviewParityContract = {
  id: string
  /** One line: what the user sees if this side is missing. */
  userVisible: string
  web: PreviewParityMarker[]
  native: PreviewParityMarker[]
}

const FRAME_KT =
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreviewFrame.kt'
const LIVE_KT =
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioLivePreview.kt'
const CORE_KT =
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioAgentCore.kt'

export const PREVIEW_WEB_NATIVE_CONTRACTS: readonly PreviewParityContract[] = [
  {
    id: 'safe-insets',
    userVisible:
      'Live page under the Dynamic Island has no top/bottom padding on that path.',
    web: [
      {
        file: 'src/lib/previewDevice.ts',
        re: /PREVIEW_SAFE_TOP = (\d+)/,
        need: 'PREVIEW_SAFE_TOP constant',
      },
      {
        file: 'src/lib/previewDevice.ts',
        re: /PREVIEW_SAFE_BOTTOM = (\d+)/,
        need: 'PREVIEW_SAFE_BOTTOM constant',
      },
      {
        file: 'src/components/PreviewDeviceFrame.tsx',
        re: /--preview-safe-t/,
        need: 'CSS --preview-safe-t on the device frame',
      },
      {
        file: 'src/components/PreviewFloatWindow.tsx',
        re: /framed=\{framedBezel > 0\}/,
        need: 'framed prop so create preview stamps safe insets without drawing a second chassis',
      },
    ],
    native: [
      {
        file: FRAME_KT,
        re: /BEZEL_SAFE_TOP_PX = (\d+)/,
        need: 'BEZEL_SAFE_TOP_PX (must equal PREVIEW_SAFE_TOP)',
      },
      {
        file: FRAME_KT,
        re: /BEZEL_SAFE_BOTTOM_PX = (\d+)/,
        need: 'BEZEL_SAFE_BOTTOM_PX (must equal PREVIEW_SAFE_BOTTOM)',
      },
      {
        file: FRAME_KT,
        re: /setProperty\("--safe-t"/,
        need: 'inline --safe-t on the /live/ document (postMessage alone is not enough)',
      },
      {
        file: FRAME_KT,
        re: /contentDocument/,
        need: 'same-origin contentDocument write into /live/',
      },
    ],
  },
  {
    id: 'scan-reveal',
    userVisible:
      'Corp skeleton/scan reveal missing or clips the phone chassis on that path.',
    web: [
      {
        file: 'src/components/usePreviewScan.ts',
        re: /studioAgentPreviewReveal\('arm'\)/,
        need: 'usePreviewScan arms native reveal',
      },
      {
        file: 'src/components/PreviewFloatWindow.tsx',
        re: /usePreviewScan\(/,
        need: 'PreviewFloatWindow plays the scan on the device',
      },
      {
        file: 'src/styles/studio/studio-showcase.css',
        re: /@keyframes studio-preview-scan/,
        need: 'web scan keyframes',
      },
    ],
    native: [
      {
        file: LIVE_KT,
        re: /fun reveal\(/,
        need: 'StudioLivePreview.reveal RPC',
      },
      {
        file: CORE_KT,
        re: /previewReveal/,
        need: 'StudioAgentCore previewReveal route',
      },
      {
        file: FRAME_KT,
        re: /html\[data-scan='2'\] \.stage/,
        need: 'scan clips the glass .stage, not the overlay chassis',
      },
    ],
  },
  {
    id: 'probe-channel',
    userVisible:
      'A package that inspects the preview works on web and desktop but not on the installed phone, or the reverse.',
    web: [
      {
        file: 'src/components/RunnerFrame.tsx',
        re: /appendScripts: \[\.\.\.probeScripts\]/,
        need: 'RunnerFrame injects probe scripts into the preview document',
      },
      {
        file: 'src/components/RunnerFrame.tsx',
        re: /attachIframePreviewProbe\(/,
        need: 'RunnerFrame binds the iframe message channel',
      },
    ],
    native: [
      {
        file: 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioPreviewProbes.kt',
        re: /fun injectIfHtml\(/,
        need: 'native preview injects probe scripts into served HTML',
      },
      {
        file: LIVE_KT,
        re: /StudioPreviewProbes\.injectIfHtml\(/,
        need: 'the /live/ response goes through probe injection',
      },
      {
        file: CORE_KT,
        re: /previewProbeSet/,
        need: 'StudioAgentCore previewProbeSet route',
      },
      {
        file: CORE_KT,
        re: /previewProbePost/,
        need: 'StudioAgentCore previewProbePost route',
      },
      {
        file: FRAME_KT,
        re: /StudioPreviewProbes\.relayScript\(hostBridgeToken\)/,
        need: 'frame document relays probe messages both ways',
      },
      {
        file: 'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/studio/StudioPreviewProbes.kt',
        re: /__sepzokProbePost/,
        need: 'relay script answers host posts and forwards probe messages',
      },
    ],
  },
]

/** Comment token required at the PreviewFloatWindow fork so editors see the list. */
export const PREVIEW_WEB_NATIVE_PARITY_TOKEN = 'preview-web-native-parity'
