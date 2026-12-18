/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_OPENAI_API_BASE?: string
  readonly VITE_OPENAI_API_KEY?: string
  readonly VITE_OPENAI_MODEL?: string
  /** 27-char generative-AI service provider code (GB 45438 ContentProducer); required for exports. */
  readonly VITE_AIGC_PROVIDER_CODE?: string
  /** Commercial builds only; single L2 API root. */
  readonly VITE_CLOUD_API_BASE?: string
  /** cn | global — partition account region. */
  readonly VITE_CLOUD_REGION?: 'cn' | 'global'
  /** cloudbase | supabase | selfhosted (dev / 自托管 L2). */
  readonly VITE_CLOUD_PROVIDER?: 'cloudbase' | 'supabase' | 'selfhosted'
  /** CloudBase env id (commercial-cn). */
  readonly VITE_CLOUD_TCB_ENV_ID?: string
  /** CloudBase Auth v2 publishable key (accessKey; client-safe anon JWT). */
  readonly VITE_CLOUD_TCB_PUBLISHABLE_KEY?: string
  /**
   * Built-in official diagnostic feedback URL (APK-baked).
   * Sending still requires an explicit in-app opt-in toggle (default off).
   */
  readonly VITE_DIAGNOSTICS_FEEDBACK_URL?: string
  /** Supabase project URL (commercial-global). */
  readonly VITE_CLOUD_SUPABASE_URL?: string
  readonly VITE_CLOUD_SUPABASE_ANON_KEY?: string
  /** `1` when building the slim player APK (one bundled light app). */
  readonly VITE_PLAYER?: string
  /**
   * `0` = omit unfinished host modules (draw/voxel) from the SPA bundle.
   * Android / iOS / macos / commercial bakes default to `0`; local vite keeps `1`.
   */
  readonly VITE_HOST_MODULES?: string
  /**
   * Pack-time default for 官方云优先 vs 自备密钥 优先.
   * `0` / `own` / `false` = 自备密钥 优先; `1` / `cloud` / `true` = 官方云优先.
   * Unset: Vite uses `DEFAULT_AI_PRIORITY` on commercial / L2 bakes
   * (`__PREFER_OFFICIAL_CLOUD__`). Invalid values fail the build.
   */
  readonly VITE_PREFER_OFFICIAL_CLOUD?: string
}

declare const __POCKET_CLOUD_BUILD__: boolean
declare const __PREFER_OFFICIAL_CLOUD__: boolean
/** Only enabled ('on' / 'stub') entries are baked; absent ids mean 'off'. */
declare const __CHANNEL_CAPABILITIES__: Readonly<Partial<Record<string, string>>> | undefined
declare const __CHANNEL_CONFIG__:
  | {
      channelId: string
      legalPack: string
      localeFallback: 'zh-CN' | 'en'
      localeGate: 'off' | 'full' | 'other'
      editionLabel: string
      restrictWebTier: boolean
      allowEnginePlugins: boolean
      publicSiteOrigin: string
      legalPaths: Readonly<Record<string, string>>
      updateChannel: string
      retiredUpdateChannels: readonly string[]
      previewUpdatePrefix: string
      legacyUpdateHost: string
      updateHosts: readonly string[]
      desktopDownloadUrl: string
    }
  | undefined

interface ImportMeta {
  readonly env: ImportMetaEnv
}
