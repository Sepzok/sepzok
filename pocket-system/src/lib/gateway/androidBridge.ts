import { isAndroidShell, isIosShell, isMacShell, isNativeShell } from '../a2hs'
import { requireHostBridgeToken as requireNativeHostToken } from '../nativeHostBridge.ts'
import { t } from '../i18n/runtime.ts'

export const ANDROID_GATEWAY_BASE = 'native://android-gateway'
export const IOS_GATEWAY_BASE = 'native://ios-gateway'
export const MAC_GATEWAY_BASE = 'native://mac-gateway'

export type GatewayTransport =
  | 'android-bridge'
  | 'ios-bridge'
  | 'mac-bridge'
  | 'http'

declare global {
  interface Window {
    /** Injected only into the top-level SPA by the installed app; iframes cannot read it. */
    __sepzokHostBridgeToken?: string
    /** Async replica RPC completion hook (native → page). */
    __sepzokReplicaRpcDone?: (callId: string, raw: string) => void
    SepzokAndroid?: {
      canPinShortcut(): boolean
      isShortcutPinned?(token: string, appId: string): boolean
      /** iconPngBase64: raw PNG base64 (no data: prefix); empty = launcher icon */
      pinShortcut(token: string, appId: string, label: string, iconPngBase64?: string): void
      consumeSharePayload?: (token: string) => string
      /** Last native / WebView / abnormal-exit JSON. Does not clear. */
      peekLastCrash?: (token: string) => string
      /** JSON array of recent crash objects. Does not clear. */
      peekCrashRing?: (token: string) => string
      /** One-shot last native / WebView crash JSON, then clears. Empty if none. */
      consumeLastCrash?: (token: string) => string
      consumeCrashRing?: (token: string) => string
      /** Persist a JS fatal to the native crash file (does not clear). */
      noteJsCrash?: (token: string, json: string) => string
      /** Process PSS + device avail/total; JSON `{ pssMB, availMB, totalMB, thresholdMB, lowMem }` */
      memoryInfo?: (token: string) => string
      /** Developer HUD on: native Studio heap samples write jsonl. */
      setHeapSampleVerbose?: (token: string, on: string) => void
      /** Cold-start cover can leave once the dock has painted. */
      notifyHostFirstPaint?: (token: string) => void
      /** Cold-start privacy gate exit: finish the host Activity. */
      exitApp?: (token: string) => void
      /** Home/scene may refresh the cold-start cover. */
      setHostLastFrameEligible?: (token: string, eligible: string) => void
      /** Debug APK only: scripted create LLM. Release always false / throws. */
      createReplayLabAllowed?: () => boolean
      setCreateReplayLab?: (token: string, id: string) => string
      /** Release-safe promo replay document, sent once when 做同款 starts. */
      setProductRemixDocument?: (token: string, json: string) => string
      /** Outbound share JSON → system chooser; returns `{ ok, error? }` JSON */
      shareOutbound?: (token: string, json: string) => string
      /**
       * Save a host file into Downloads/随造 (hostToken required).
       * methods: available | begin | append | finish | cancel
       */
      savePublicFileRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Save a light-app file into Pictures / Movies / Downloads (hostToken).
       * methods: available | begin | append | finish | cancel
       */
      saveUserFileRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Project document-tree FS (hostToken).
       * methods: available | pick | status | clear | list | read | write | edit | delete | rename | run_command
       */
      projectFsRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Composited RGB of a CSS rect (PixelCopy). hostToken + spec JSON
       * `{l,t,w,h,vw,vh}`. Returns `{ ok, composited, left?, right? }`.
       * Not composited is inconclusive — do not treat as blur failure.
       */
      sampleBackdropProbe?: (hostToken: string, specJson: string) => string
      /**
       * Capture the visible WebView as JPEG data URL.
       * hostToken required. Returns `{ ok, dataUrl?, error? }` JSON.
       */
      captureVisible?: (hostToken: string) => string
      /**
       * hostToken + secret + principal + method + bodyJson
       * principal authoritative for invoke/confirm/capabilities.list
       */
      gatewayRpc?: (
        hostToken: string,
        secret: string,
        principal: string,
        method: string,
        bodyJson: string,
      ) => string
      gatewayTransport?: () => string
      /**
       * LAN room RPC (hostToken required).
       * methods: available | createRoom | joinRoom | getRoom | send | leave | closeRoom
       */
      lanRpc?: (hostToken: string, method: string, bodyJson: string) => string
      /**
       * Nearby package transfer (host library; hostToken required).
       * methods: available | startSend | joinReceive | getStatus | cancel
       */
      packageTransferRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Open App LAN replica (hostToken required).
       * methods: available | start | stop | status | setPeerToken | notePeer |
       * requestPair | connect | acceptPair | rejectPair | setAutoConnect |
       * listOffers | alignNow | setDiscoverTransport
       */
      openAppReplicaRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string | null,
      ) => string
      /**
       * Async replica RPC: returns immediately; result arrives through
       * `window.__sepzokReplicaRpcDone(callId, raw)`. Page code uses this one only.
       */
      openAppReplicaRpcStart?: (
        hostToken: string,
        method: string,
        bodyJson: string | null,
        callId: string,
      ) => void
      /**
       * Same-Wi-Fi display HTTP (hostToken required when cast-display is installed).
       * methods: available | start | status | stop
       */
      displayLanRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * One call for every native plugin. The host token is checked on the bridge.
       */
      pluginCall?: (
        hostToken: string | null,
        pluginId: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Foreground-service keep-alive for Studio Agent / AI streams (hostToken required).
       * methods: start | update | stop | stopAll | available
       */
      taskKeepAliveRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Studio Agent loop in the Android foreground service (hostToken required).
       * methods: start | abort | resumeAsk | status | subscribe
       */
      studioAgentRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /** ToolHost page signals executeTool is installed (no hostToken; host-only WebView). */
      studioToolHostReady?: () => void
      /** ToolHost page posts an executeTool JSON result. */
      studioToolHostComplete?: (resultJson: string) => void
      /**
       * System clipboard write for sepzok.clipboard (hostToken required).
       * methods: write | available
       */
      clipboardRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Keep-awake + vibrate for sepzok.device (hostToken required).
       * methods: keepAwake | releaseAwake | releaseAll | vibrate | available
       */
      deviceRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Pedometer / step totals for sepzok.activity (hostToken required).
       * methods: available | getSteps
       * getSteps body: { range: 'today' | 'session' | 'boot' }
       */
      activityRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * IMU for sepzok.motion (hostToken required).
       * methods: available | requestPermission | start | stop | reading | releaseAll
       * start body: { hz: 15 | 30 | 60 }
       */
      motionRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Force Activity orientation while a light app runs (hostToken required).
       * methods: set | clear
       * set body: { orientation: 'landscape' | 'portrait' }
       */
      orientationRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Status bar theme while a light app runs, and backdrop-paint trust (hostToken required).
       * methods: set | clear | backdropPaintTrust | openExternal
       * set body: { themeColor: '#hex', colorScheme: 'light' | 'dark' }
       * backdropPaintTrust reply body: { mode: 'css' | 'probe', brand, model }
       * openExternal body: { url: 'https://…' } — hands the link to the system browser
       */
      systemUiRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /** Phone light/dark setting. Do not use WebView prefers-color-scheme. */
      systemColorScheme?: () => string
      /**
       * Sync Android application locales with SPA language (hostToken required).
       * methods: set
       * set body: { locale: 'zh-CN' | 'en' }
       */
      localeRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Host network audit + kill switch (hostToken required).
       * methods: setBlocked | getBlocked | tail | clear
       */
      networkAuditRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Allowlisted host HTTPS (hostToken required).
       * methods: request | cancel
       * request is async: returns `{ ok, pending }` then emits `sepzok-host-http`.
       */
      hostHttpRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Native PCM capture (hostToken required). Bypasses WebView getUserMedia.
       * methods: available | start | stop | cancel
       * stop/cancel body: { sessionId }
       */
      speechRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Own-process log dump for Settings → Developer (hostToken required).
       * methods: available | dump
       */
      appLogRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * System dictation IME (hostToken required).
       * methods: status | openSettings | showPicker | syncPrefs
       */
      imeRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * On-device OCR (hostToken required).
       * methods: available | engine | downloadAndReady | recognizeAsync
       */
      ocrRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * On-device face/object detect (hostToken required).
       * methods: available | downloadAndReady | cancelDownload | remove | detectAsync | detectFrame
       */
      detectRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * On-device decisions (hostToken required).
       * methods: available | downloadAndReady | cancelDownload | remove | systemOne
       */
      decisionRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * WebGL core asset-kit pack download (hostToken required).
       * methods: available | download | cancel | remove
       * Does not return module JS bodies.
       */
      assetKitRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Durable files under filesDir/sepzok-data (hostToken required).
       * methods: stat | readChunk | writeBegin | writeChunk | writeEnd |
       * delete | list | mkdir | exists | rmrf | rename
       */
      dataStoreRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Keystore/Keychain host secrets (hostToken required).
       * methods: get | set | remove
       */
      secureStoreRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Debug emulator / macOS Debug only. Same off-repo session as loopback.
       * methods: get | set | clear | llm
       */
      emuDevSessionRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
    }
    SepzokIos?: {
      gatewayRpc?: (
        hostToken: string,
        secret: string,
        principal: string,
        method: string,
        bodyJson: string,
      ) => string
      gatewayTransport?: () => string
      /** Domestic carrier login. Returns "1" or "0". Member call only. */
      fusionAuthAvailable?: (hostToken: string) => string | boolean | number
      fusionAuthStart?: (
        hostToken: string,
        schemeCode: string,
        authToken: string,
        apiBase: string,
        deviceId: string,
        inviteCode: string,
      ) => string | boolean | number
      /** System Apple sheet. Returns "1" when started. Member call only. */
      oauthAppleStart?: (hostToken: string) => string | boolean | number
      /** System browser for Google. Returns "1" when started. Member call only. */
      oauthBrowserStart?: (
        hostToken: string,
        url: string,
      ) => string | boolean | number
      /** Store purchase bridge. Returns "1" or "0". Member call only. */
      storePurchaseAvailable?: (hostToken: string) => string | boolean | number
      storePurchaseProducts?: (hostToken: string, productIds: string[], catalogRequest: string) => string | boolean | number
      storePurchaseStart?: (
        hostToken: string,
        productId: string,
        appAccountToken: string,
      ) => string | boolean | number
      storePurchaseRestore?: (hostToken: string, restoreRequest: string) => string | boolean | number
      storePurchasePending?: (hostToken: string) => string
      storePurchaseFinish?: (hostToken: string, transactionId: string) => string | boolean | number
      shareOutbound?: (hostToken: string, json: string) => string
      savePublicFileRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      saveUserFileRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      consumeSharePayload?: (hostToken: string) => string
      canPinShortcut?: () => boolean
      isShortcutPinned?: (hostToken: string, appId: string) => boolean
      pinShortcut?: (
        hostToken: string,
        appId: string,
        label: string,
        iconPngBase64?: string,
      ) => string
      /** Capture the visible WKWebView as JPEG data URL (hostToken required). */
      captureVisible?: (hostToken: string) => string
      /** Process footprint + device avail/total; same keys as Android memoryInfo. */
      memoryInfo?: (hostToken: string) => string
      peekLastCrash?: (hostToken: string) => string
      peekCrashRing?: (hostToken: string) => string
      consumeLastCrash?: (hostToken: string) => string
      consumeCrashRing?: (hostToken: string) => string
      noteJsCrash?: (hostToken: string, json: string) => string
      /** Launch-screen ack; no last-frame splash on iOS. */
      notifyHostFirstPaint?: (hostToken: string) => void
      /** Cold-start privacy gate exit: macOS terminates the app; iOS omits it per App Store rules. */
      exitApp?: (hostToken: string) => string | void
      /** Android only: allow cold-start cover capture on home/scene. */
      setHostLastFrameEligible?: (eligible: string) => void
      /**
       * Status bar theme while a light app runs, and backdrop-paint trust (hostToken required).
       * methods: set | clear | backdropPaintTrust
       * set body: { themeColor: '#hex', colorScheme: 'light' | 'dark' }
       * backdropPaintTrust reply body: { mode: 'css' | 'probe', brand, model }
       */
      systemUiRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /** Phone light/dark setting. Do not use WebView prefers-color-scheme. */
      systemColorScheme?: () => string
      lanRpc?: (hostToken: string, method: string, bodyJson: string) => string
      packageTransferRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * Open App LAN replica (hostToken required). Mac SepzokMac exposes this;
       * same methods as Android openAppReplicaRpc.
       */
      openAppReplicaRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string | null,
      ) => string
      openAppReplicaRpcStart?: (
        hostToken: string,
        method: string,
        bodyJson: string | null,
        callId: string,
      ) => void
      displayLanRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      alertRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      orientationRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      localeRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /** Open iOS Settings for this app (hostToken required). */
      openAppSettings?: (hostToken: string | null) => string
      /**
       * Open an https URL in the system browser (hostToken required).
       * Returns ShellRpc envelope JSON. Member call only.
       */
      openExternalUrl?: (hostToken: string | null, url: string) => string
      dataStoreRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      secureStoreRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      /**
       * iOS simulator Debug. Same off-repo session as Android emu.
       * Device and Release builds return disabled. methods: get | set | clear | llm
       */
      emuDevSessionRpc?: (
        hostToken: string,
        method: string,
        bodyJson: string,
      ) => string
      remindRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      clipboardRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      deviceRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      permissionRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      speechRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * Async speech capture (iOS/Mac). Prefer over sync speechRpc so AVAudioEngine
       * is not opened under sync XHR / WebKit IPC.
       */
      speechRpcStart?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
        callId: string,
      ) => void
      hostHttpRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      appLogRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      networkAuditRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      taskKeepAliveRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      activityRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      motionRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      imeRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      speechInferRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      llmRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      imageRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      ocrRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      videoRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      detectRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      /**
       * On-device decisions (hostToken required).
       * methods: available | downloadAndReady | cancelDownload | remove | systemOne
       */
      decisionRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      onDeviceMemoryRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      onDeviceStorageRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
      assetKitRpc?: (
        hostToken: string | null,
        method: string | null,
        bodyJson: string | null,
      ) => string
    }
    /** macOS WKWebView host — same RPC shape as SepzokIos. */
    SepzokMac?: Window['SepzokIos']
  }
}

export interface AndroidGatewayEnvelope {
  ok: boolean
  status: number
  body: Record<string, unknown> & {
    error?: string
    confirmRequired?: boolean
    configCorrupt?: boolean
    credentialsCorrupt?: boolean
  }
}

export type NativeGatewayEnvelope = AndroidGatewayEnvelope

export function hasAndroidGatewayBridge(): boolean {
  return (
    isAndroidShell() &&
    typeof window !== 'undefined' &&
    typeof window.SepzokAndroid?.gatewayRpc === 'function'
  )
}

export function hasIosGatewayBridge(): boolean {
  return (
    isIosShell() &&
    typeof window !== 'undefined' &&
    typeof window.SepzokIos?.gatewayRpc === 'function'
  )
}

export function hasMacGatewayBridge(): boolean {
  return (
    isMacShell() &&
    typeof window !== 'undefined' &&
    typeof window.SepzokMac?.gatewayRpc === 'function'
  )
}

export function hasNativeGatewayBridge(): boolean {
  return (
    hasAndroidGatewayBridge() || hasIosGatewayBridge() || hasMacGatewayBridge()
  )
}

export function isNativeGatewayTransport(
  transport: GatewayTransport,
): transport is 'android-bridge' | 'ios-bridge' | 'mac-bridge' {
  return (
    transport === 'android-bridge' ||
    transport === 'ios-bridge' ||
    transport === 'mac-bridge'
  )
}

export function nativeGatewayBaseUrl(): string {
  if (isIosShell()) return IOS_GATEWAY_BASE
  if (isMacShell()) return MAC_GATEWAY_BASE
  if (isAndroidShell()) return ANDROID_GATEWAY_BASE
  throw new Error(t('errors.gateway.nativeBaseUrlOutsideShell'))
}

function requireHostBridgeToken(): string {
  return requireNativeHostToken(() =>
    new Error(t('errors.gateway.missingHostBridgeToken')),
  )
}

/** Explicit transport: android-bridge | ios-bridge | mac-bridge | http. No silent fallback. */
export function resolveGatewayTransport(): GatewayTransport {
  if (isAndroidShell()) {
    if (!hasAndroidGatewayBridge()) {
      throw new Error(t('errors.gateway.androidMissingGatewayRpc'))
    }
    return 'android-bridge'
  }
  if (isIosShell()) {
    if (!hasIosGatewayBridge()) {
      throw new Error(t('errors.gateway.iosMissingGatewayRpc'))
    }
    return 'ios-bridge'
  }
  if (isMacShell()) {
    if (!hasMacGatewayBridge()) {
      throw new Error(t('errors.gateway.macMissingGatewayRpc'))
    }
    return 'mac-bridge'
  }
  return 'http'
}

function prepareGatewayBodyJson(
  method: string,
  body: Record<string, unknown>,
): string {
  const keepBodyPrincipal =
    method === 'grants.upsert' || method === 'grants.revoke'
  if (keepBodyPrincipal) {
    return JSON.stringify(body)
  }
  const { principal: _ignored, ...rest } = body as Record<string, unknown> & {
    principal?: unknown
  }
  void _ignored
  return JSON.stringify(rest)
}

function parseGatewayEnvelope(raw: string): NativeGatewayEnvelope {
  let parsed: NativeGatewayEnvelope
  try {
    parsed = JSON.parse(raw) as NativeGatewayEnvelope
  } catch {
    throw new Error(t('errors.gateway.bridgeInvalidJson'))
  }
  if (typeof parsed?.ok !== 'boolean' || typeof parsed?.status !== 'number') {
    throw new Error(t('errors.gateway.bridgeInvalidEnvelope'))
  }
  if (!parsed.body || typeof parsed.body !== 'object') {
    parsed.body = {}
  }
  return parsed
}

export function androidGatewayRpc(
  secret: string,
  method: string,
  body: Record<string, unknown> = {},
  principal = '',
): NativeGatewayEnvelope {
  const bridge = window.SepzokAndroid
  if (!bridge?.gatewayRpc) {
    throw new Error(t('errors.gateway.gatewayRpcUnavailable'))
  }
  const hostToken = method === 'health' ? '' : requireHostBridgeToken()
  const bodyJson = prepareGatewayBodyJson(method, body)
  const raw = bridge.gatewayRpc(
    hostToken,
    secret,
    principal,
    method,
    bodyJson,
  )
  return parseGatewayEnvelope(raw)
}

export function iosGatewayRpc(
  secret: string,
  method: string,
  body: Record<string, unknown> = {},
  principal = '',
): NativeGatewayEnvelope {
  const bridge = window.SepzokIos
  if (!bridge?.gatewayRpc) {
    throw new Error(t('errors.gateway.iosGatewayRpcUnavailable'))
  }
  const hostToken = method === 'health' ? '' : requireHostBridgeToken()
  const bodyJson = prepareGatewayBodyJson(method, body)
  const raw = bridge.gatewayRpc(
    hostToken,
    secret,
    principal,
    method,
    bodyJson,
  )
  return parseGatewayEnvelope(raw)
}

export function macGatewayRpc(
  secret: string,
  method: string,
  body: Record<string, unknown> = {},
  principal = '',
): NativeGatewayEnvelope {
  const bridge = window.SepzokMac
  if (!bridge?.gatewayRpc) {
    throw new Error(t('errors.gateway.macGatewayRpcUnavailable'))
  }
  const hostToken = method === 'health' ? '' : requireHostBridgeToken()
  const bodyJson = prepareGatewayBodyJson(method, body)
  const raw = bridge.gatewayRpc(
    hostToken,
    secret,
    principal,
    method,
    bodyJson,
  )
  return parseGatewayEnvelope(raw)
}

/** Dispatch to Android / iOS / macOS native bridge. Installed app only. */
export function nativeGatewayRpc(
  secret: string,
  method: string,
  body: Record<string, unknown> = {},
  principal = '',
): NativeGatewayEnvelope {
  if (isAndroidShell()) {
    return androidGatewayRpc(secret, method, body, principal)
  }
  if (isIosShell()) {
    return iosGatewayRpc(secret, method, body, principal)
  }
  if (isMacShell()) {
    return macGatewayRpc(secret, method, body, principal)
  }
  throw new Error(t('errors.gateway.nativeRpcOutsideShell'))
}

/** @deprecated Prefer isNativeShell / resolveGatewayTransport */
export function isNativeShellForGateway(): boolean {
  return isNativeShell()
}
