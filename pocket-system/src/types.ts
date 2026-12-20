import type { HostChatActionRecord } from './lib/hostAssistant/history.ts'

export type AppFileMap = Record<string, string>

export type ChatRole = 'user' | 'assistant' | 'system'

export type ChatChoiceSource =
  | 'prefs'
  | 'category'
  | 'capability'
  | 'scope'
  | 'idea'
  | 'brief'
  | 'ask'
  | 'plan'

export type ChatChoiceMode = 'snapshot' | 'delta'

export type ChatChoiceChip = {
  id: string
  label: string
  dimLabel?: string
}

/** chat / 缺省：可回喂 LLM；choice / ask 也回喂；其余仅 UI transcript */
export type ChatMessageKind =
  | 'chat'
  | 'assistant'
  | 'thinking'
  | 'tool'
  | 'status'
  | 'usage'
  /** Structured agent question waiting for user answer */
  | 'ask'
  /** User-side selection note; fed to the model */
  | 'choice'
  /** Create-IM category / topic ask; not fed to the model */
  | 'category'
  /** Create-IM preference snapshot; not fed to the model */
  | 'prefs'
  /** Create-IM idea card; not fed to the model */
  | 'idea'
  /** Create-IM plan/time confirm; not fed to the model */
  | 'brief'
  /** Host-owned create plan card in the transcript; not fed to the model */
  | 'plan'
  /** Host-owned prompt with actions; not fed to the model */
  | 'prompt'
  /** Capability / composer hint; not fed to the model */
  | 'hint'
  /** Home chat row: this thread started creating an app (`handoffAppId`); not fed to the model */
  | 'handoff'

export type ChatPromptPurpose = 'tip' | 'pin' | 'setup'

export interface ChatMessageAction {
  id: string
  label: string
  variant?: 'primary' | 'ghost'
}

export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
  /** DeepSeek prompt_cache_hit_tokens */
  cacheHitTokens?: number
  /** DeepSeek prompt_cache_miss_tokens；缺省时计费按全部 prompt 未命中 */
  cacheMissTokens?: number
  /** 估算费用（人民币元） */
  costCny?: number
  /** Official-lane points this hop/session (Flash 1 / Pro 4). */
  officialPoints?: number
  /** BYOK-lane points this hop/session. Never mixed into officialPoints. */
  byokPoints?: number
  /** 输出阶段耗时（毫秒）：端侧 first→last token，云端为成功那次 HTTP */
  completionMs?: number
  /** 未计量输入（端侧只数到了输出 token）。不要把 promptTokens: 0 当成真实输入 */
  promptUnknown?: boolean
}

/** 人民币单价：元 / 百万词元（一组峰或谷） */
export interface ModelRateFieldsCny {
  inputCacheHitPer1M: number
  inputCacheMissPer1M: number
  outputPer1M: number
}

/**
 * 人民币单价：元 / 百万词元。
 * 顶层三字段为空闲（或全日）价；`peak` 为高峰价（北京 9:00–12:00、14:00–18:00）。
 */
export interface ModelRateCny extends ModelRateFieldsCny {
  peak?: ModelRateFieldsCny
}

/** Image attachment on a user chat bubble (UI + history → LLM parts via prepare). */
export interface ChatImageAttachment {
  id: string
  mime: string
  dataUrl: string
  name?: string
}

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: number
  /** 缺省视为 'chat'（兼容旧数据） */
  kind?: ChatMessageKind
  usage?: TokenUsage
  /**
   * Optional technical payload for UI modals (tool args/results, etc.).
   * Not fed back to the LLM; history filters by kind.
   */
  detail?: string
  /** Optional images on user messages (album / camera / paste). */
  attachments?: ChatImageAttachment[]
  /** For kind=ask: clickable option labels */
  askOptions?: string[]
  /** For kind=ask: feedback uses host accept/continue chips */
  askPurpose?: 'feedback' | 'choice' | 'plan'
  /** For kind=prompt: host-owned actions rendered in the transcript */
  actions?: ChatMessageAction[]
  promptPurpose?: ChatPromptPurpose
  /** Action id the user already chose; further clicks stay disabled */
  actionTaken?: string
  /** After a normal finish: clickable follow-up prompts (same text as user send). */
  nextSteps?: string[]
  /**
   * Idea card: theme word for the chip that rewrites this idea.
   * The sentence is rendered from this word.
   */
  directionOffer?: string
  /** For kind=choice: what the user picked */
  choiceSource?: ChatChoiceSource
  choiceMode?: ChatChoiceMode
  /** Current prefs chips; history folds these into one snapshot */
  choiceSnapshot?: ChatChoiceChip[]
  /** kind=handoff: the app whose creation this home-thread row opened */
  handoffAppId?: string
  /**
   * Home assistant tools that ran for this bubble.
   * Official home chat replays them; the bubble shows `content` only.
   */
  hostActions?: HostChatActionRecord[]
}

/**
 * Where a creation started: the home chat messages in [fromAt, handoffAt]
 * are shown above the creation transcript. Stored as a time range, not a copy,
 * so the home thread stays the single source of those messages.
 */
export interface ConversationOrigin {
  source: 'home'
  /** 首页当前段第一条文字消息的时间；交接时首页没有内容则缺省。 */
  fromAt?: number
  handoffAt: number
}

export type AppRole = 'home' | 'app'

/** Host-rendered catalog icon (no emoji; SVG composed at display time). */
export interface AppIcon {
  kind: 'catalog'
  id: string
  /** Foreground stroke color (hex or currentColor) */
  color?: string
  /** Rounded tile background (hex); omit for transparent */
  background?: string
}

export interface PocketApp {
  /** True for a generated draft label, false for an explicit name. Absent on legacy apps. */
  nameIsAutomatic?: boolean
  id: string
  name: string
  description: string
  files: AppFileMap
  entry: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  /** home = shell dashboard light-app; default app */
  role?: AppRole
  /** Service + client pair. Do not reuse `role`. */
  pairId?: string
  pairRole?: 'service' | 'client'
  /** Builtin preset id, e.g. home-v1 / today-workbench */
  presetId?: string
  /** Studio harness pack id; settings「创作方式」里加入的做法优先于入口默认。 */
  studioHarnessId?: string
  /** Stable composition identity (required for scene depends / wires). */
  packageKey?: string
  /** Semver string, e.g. 1.0.0 */
  packageVersion?: string
  /**
   * Studio writeback Environment binding (local or cloud in core; bonded peer via node-mesh).
   * Local-only meta — never exported in Open App packages.
   */
  binding?: { envId: import('./lib/environment/ids').EnvIdString }
  /** Typed input/output ports for scene composition */
  ports?: import('./lib/scene/types').PortDecl[]
  /** Declarative capability requests (no secrets); used for first-run grant UI */
  recordContractVersion?: 1
  recordDeclaration?: 'managed' | 'explicit' | 'cleared'
  requestedCapabilities?: CapabilityRequest[]
  /**
   * Opt-in system share receiver (Android SEND).
   * mimeTypes: exact (text/plain) or type wildcard (image slash-star). Bare star-slash-star forbidden.
   */
  acceptShare?: AcceptShare
  /**
   * Opt-in host home-scan receiver. prefixes are literal startsWith matches
   * (e.g. "mynote:"). Host-known codes (display / transfer / 口信) win first.
   */
  acceptScan?: AcceptScan
  /**
   * Opt-in system keyboard eligibility. Settings → Keyboard lists the app.
   * Picking it snapshots the document into the IME slot. Does not occupy
   * on save. Clear by omitting / set_meta null.
   */
  acceptKeyboard?: true
  /**
   * Home-list shortcut actions. Host shows an action button + dropdown
   * on the apps-page list row. Open via that item delivers the id once
   * through pocket.quickAction.consume().
   */
  quickActions?: AppQuickAction[]
  /**
   * Home-dashboard widget. Host mounts entry in a sized iframe cell.
   * Clear by omitting / set_meta null.
   */
  homeWidget?: HomeWidget
  /**
   * Preferred display orientation while running (host locks; not system auto-rotate).
   * Games: use `landscape`. Omit / `any` = follow device.
   */
  preferredOrientation?: PreferredOrientation
  /**
   * Status bar / meta theme-color while RunView (or Studio preview) is open.
   * Host applies via statusBarTheme; omit = keep active skin theme.
   */
  themeColor?: string
  /** Status bar icon contrast hint with themeColor (`light` = dark icons). */
  colorScheme?: 'light' | 'dark'
  /** Library / Run / shortcut icon from industry catalog */
  icon?: AppIcon
  /** Studio Agent 长任务计划（目标/已完成/待做）；新对话时清除 */
  taskBrief?: string | null
  /**
   * Finished chat stretches for this app. The directory `apps/{id}/chat/` is
   * the list; rows here only supply the first line and the harness id.
   */
  chatSegments?: import('./lib/chatTimeline/types.ts').ChatSegmentRecord[]
  /**
   * Summary inputs for the first model turn after a segment cut.
   * Cleared once that turn starts. Not shown in the transcript.
   */
  pendingSegmentSeed?: import('./lib/chatTimeline/types.ts').PendingSegmentSeed | null
  /** Set when this app was started from the home chat. Local to this device's app record. */
  conversationOrigin?: ConversationOrigin
  /**
   * Official 做同款 card this app was started from, while its scripted create
   * is unfinished. Studio re-arms that recording before a run so a parked or
   * reopened remix never falls through to a live model. Cleared once the
   * recording finishes. Local only — never exported.
   */
  productRemixReplayId?: string
  /**
   * Pending ask_user / endCheck question; Studio awaits answer.
   * Cleared on answer or dismiss.
   */
  pendingAsk?: {
    question: string
    options?: string[]
    purpose?: 'feedback' | 'choice' | 'plan'
    acceptLabel?: string
    continueEditLabel?: string
    layoutAsk?: boolean
    rows?: import('./lib/agent/askRows.ts').AskTableRow[]
    /** Catalog action ids, same order as options. Chip taps emit these. */
    optionActions?: string[]
    askedAt: number
  } | null
  /**
   * Non-blocking plan ask while the agent is still running.
   * Cleared on answer, blocking ask, finish, or promote-to-pendingAsk.
   */
  liveAsk?: {
    question: string
    options?: string[]
    purpose: 'plan'
    assumption?: string
    rows?: import('./lib/agent/askRows.ts').AskTableRow[]
  } | null
  /**
   * Unfinished Studio run (incomplete / effort cap / abort / error).
   * Studio shows a Continue action; Agent gets a structured resume prompt.
   * Cleared on continue, new distinct request, dismiss, or「新对话」.
   */
  pendingContinue?: import('./lib/agent/continueResume').PendingContinue | null
  /**
   * Developer session inspector snapshot (stop reason + errors).
   * Cleared on「新对话」; copied onto the harness archive.
   */
  sessionDiagnostics?: import('./lib/llm/sessionDiagnostics').SessionDiagnostics | null
  /** Studio 会话累计用量/费用；跨多次 Agent 运行累加；新对话时清除 */
  sessionUsage?: TokenUsage
  /** Last model id used in this Studio session; cleared on「新对话」 */
  sessionModel?: string
  /** Distinct model ids used in this Studio session (first-seen order) */
  sessionModels?: string[]
  /** Last provider id used in this Studio session; cleared on「新对话」 */
  sessionProviderId?: string
  /**
   * Active Studio harness session pointer (id + analyzedThrough watermark).
   * Cleared on「新对话」archive; preserved across Agent done + continue.
   */
  harnessSession?: {
    id: string
    analyzedThrough: number
  }
  /** Library category label; empty/omit = uncategorized */
  category?: string
  /** Soft-archive timestamp (recycle bin); omit = active */
  archivedAt?: number
  /** Last time user opened the app in RunView (local usage; not exported) */
  lastOpenedAt?: number
  /**
   * One-line home-list subtitle published by the running app.
   * Local usage only — never exported or imported with the package.
   */
  listPreview?: AppListPreview
  /**
   * Catalog-row Studio chat marker. `listApps` omits `messages`; this field
   * stays on the stub so Create can list history. Local only — never exported.
   */
  conversation?: AppConversation
  /**
   * Unfinished empty-create discussion (category / prefs / ideas).
   * Local only — never exported. Cleared on first Agent send.
   */
  createPending?: boolean
  /**
   * Structured empty-create picks. Local only — never exported.
   * Restored when reopening a createPending conversation.
   * Shape matches `CreateDraftSnapshot` in createBrief.ts.
   */
  createDraft?: {
    categoryId: string | null
    topicId: string | null
    categoryIds?: string[]
    topicIds?: string[]
    capabilityIds?: string[]
    invokeActionKeys?: string[]
    ideaNotes?: string
    sparkPicks?: string[]
    sparkFormBias?: 'either' | 'utility' | 'game'
    sparkIdeaStyle?: 'contained' | 'balanced' | 'open'
    medicalSceneConfirmed?: boolean
    topicTitle?: string
    categoryCustom?: string
    topicCustom?: string
    categoryLabel?: string
    topicLabel?: string,
    answers: Record<string, string | undefined>
    customs: Record<string, string | undefined>
    heavy?: boolean
  }
  /**
   * User-facing create plan (what this version should do).
   * Local only — never exported. Survives「新对话」.
   */
  createPlan?: import('./lib/studio/createPlan').CreatePlan
  /**
   * Provenance for apps copied from official templates (or legacy preinstall).
   * Official template bodies themselves are not stored as personal apps.
   */
  origin?: import('./lib/officialTemplates/types').AppOrigin
  /**
   * Remake blueprint (library 应用蓝图). Host-owned; not a workspace file.
   */
  appSpec?: import('./lib/studio/appSpec').AppSpec
  /**
   * First user create request (plain text). Survives「新对话」.
   * Shared so others can remake a similar app; not a byte-identical recipe.
   */
  createPrompt?: string
  /**
   * Opaque Open App Protocol annex bags kept for re-export.
   * Core does not interpret keys; `sepzok.app` known fields are also mapped
   * onto first-class PocketApp properties.
   */
  openAppAnnex?: Record<string, Record<string, unknown>>
  /** Cumulative open count (local usage; not exported) */
  openCount?: number
  /**
   * One local restore point from the last in-place code update.
   * Loaded only when getApp(..., { restorePoint: true }) or the restore menu.
   * Local-only — never exported or imported with the package.
   */
  restorePoint?: AppRestorePoint
  /** Sidecar marker on stored meta; listApps does not expose this. */
  restorePointAt?: number
}

/** Code + storage captured before an in-place update; rollback swaps with current. */
export interface AppRestorePoint {
  createdAt: number
  files: AppFileMap
  entry: string
  packageVersion?: string
  packageKey?: string
  description?: string
  ports?: import('./lib/scene/types').PortDecl[]
  recordContractVersion?: 1
  recordDeclaration?: 'managed' | 'explicit' | 'cleared'
  requestedCapabilities?: CapabilityRequest[]
  acceptShare?: AcceptShare
  acceptScan?: AcceptScan
  acceptKeyboard?: true
  quickActions?: AppQuickAction[]
  homeWidget?: HomeWidget
  preferredOrientation?: PreferredOrientation
  themeColor?: string
  colorScheme?: 'light' | 'dark'
  icon?: AppIcon
  origin?: import('./lib/officialTemplates/types').AppOrigin
  appStorage: Record<string, string>
}

export interface AcceptShare {
  mimeTypes: string[]
}

/** Host home-scan prefixes this app wants to handle. */
export interface AcceptScan {
  prefixes: string[]
}

/** Declared home-list shortcut. id is a slug; label is user-visible. */
export interface AppQuickAction {
  id: string
  label: string
  /** For models; UI still uses label. */
  description?: string
}

/** Home-dashboard widget cell. entry is a file in the app package. */
export type HomeWidgetSize = 's' | 'm' | 'l'

export interface HomeWidget {
  entry: string
  size: HomeWidgetSize
}

/** Host-persisted home-list line; written via pocket.listPreview. */
export interface AppListPreview {
  text: string
  at: number
}

/** Catalog stub for a Studio create conversation (`listApps` omits `messages`). */
export interface AppConversation {
  preview: string
  at: number
  /** Side of the preview line, when known. Omitted on older snapshots. */
  role?: 'user' | 'assistant'
}

/**
 * Host-enforced display orientation while the app is open in RunView.
 * `landscape` / `portrait` force the shell (Android Activity or Web CSS);
 * `any` follows the device. Omit / undefined = any.
 */
export type PreferredOrientation = 'any' | 'landscape' | 'portrait'

/** @deprecated Derived from active provider; prefer providers + effortBindings. */
export type AiTransport = 'byok' | 'pocket_proxy' | 'ondevice' | 'off'

/** Last network transport before switching to an on-device catalog module. */
export type NetworkAiTransport = 'byok' | 'pocket_proxy'

/** Studio Agent 运行档（与 effortTier 对齐；不含 UI 偏好 auto） */
export type EffortModelTier = 'turbo' | 'standard' | 'siege' | 'uncapped'

export type AiProviderKind =
  | 'pocket_official'
  | 'chat_completions'
  | 'messages'
  | 'ondevice'

export type AiModelBillingMethod = 'cny_token' | 'cloud_quota'

/** See src/lib/llm/modelCategories.ts — language splits into llm + slm slots. */
export type ModelCategoryId =
  | 'language'
  | 'llm'
  | 'slm'
  | 'visual_understanding'
  | 'tool_use'
  | 'image_generation'
  | 'video_generation'
  | 'mesh_3d'
  | 'embedding'
  | 'audio'

export type LlmCapabilityId =
  | 'text'
  | 'chat'
  | 'slm'
  | 'visual_understanding'
  | 'image_generation'
  | 'video_generation'
  | 'mesh_3d'
  | 'speech_synthesis'

export type MediaModelTier = 'economy' | 'standard' | 'premium'

export interface AiModelConfig {
  id: string
  label?: string
  billingEnabled: boolean
  billingMethod: AiModelBillingMethod
  ratesCny?: ModelRateCny
  /** Capability tags for catalog / vision / tool routing. */
  categories?: ModelCategoryId[]
  /**
   * Explicit tool-calling gate. When false, host must not send tools/tool_choice.
   * When undefined, inferred from categories (tool_use / language) + transport legacy.
   */
  supportsTools?: boolean
  /** Optional per-model endpoint override (inherits provider baseUrl). */
  baseUrl?: string
  maxTokens?: number
}

export interface AiModelRef {
  providerId: string
  modelId: string
}

export interface AiConfigSetBindings {
  /** Studio / 创作 (coding-plan models allowed). Cloud-isomorphic name. */
  text?: Partial<Record<EffortModelTier, AiModelRef | null>>
  /** Light apps / host chat / 对话. Must not use coding-plan vendors. */
  chat?: Partial<Record<EffortModelTier, AiModelRef | null>>
  /** On-device / small language model. Local-only; never Studio. */
  slm?: Partial<Record<EffortModelTier, AiModelRef | null>>
  visual_understanding?: Partial<Record<EffortModelTier, AiModelRef | null>>
  image_generation?: Partial<Record<MediaModelTier, AiModelRef | null>>
  video_generation?: Partial<Record<MediaModelTier, AiModelRef | null>>
  mesh_3d?: Partial<Record<MediaModelTier, AiModelRef | null>>
  speech_synthesis?: Partial<Record<MediaModelTier, AiModelRef | null>>
}

export interface AiConfigSet {
  /** Local, explicitly confirmed dialogue selection. */
  dialogueChoice?: AiModelRef
  id?: string
  name: string
  isDefault?: boolean
  bindings: AiConfigSetBindings
}

export interface AiProviderConfig {
  id: string
  kind: AiProviderKind
  name: string
  baseUrl?: string
  apiKey?: string
  models: AiModelConfig[]
  /** Optional filter hint for UI; omit = infer from models. */
  supportedCategoryGroups?: ModelCategoryId[]
}

export interface EffortBinding {
  providerId: string
  modelId: string
}

export interface ApiSettings {
  /**
   * Multi-provider catalog. Official (`pocket_official`) and BYOK
   * (`chat_completions` / `messages`) coexist.
   */
  providers: AiProviderConfig[]
  /**
   * Local config sets (Ops-isomorphic). Exactly one isDefault.
   * Official catalog may refresh pocket_official models + official-bound tiers.
   */
  configSets?: Record<string, AiConfigSet>
  /**
   * Projection of default config set text bindings (compat).
   * Prefer resolveLocalBinding / configSets.
   */
  effortBindings: Record<EffortModelTier, EffortBinding>
  /** Set by withResolvedModel for proxy routing. Not persisted. */
  capability?: LlmCapabilityId
  /**
   * Legacy projection of the standard-tier binding (kept for older callers /
   * gateway sync during migration). Prefer resolveEffortBinding.
   */
  baseUrl: string
  apiKey: string
  model: string
  /** @deprecated Derived from standard-tier provider kind. `'off'` is persisted. */
  aiTransport?: AiTransport
  /** Set when enabling an on-device catalog module; restore on disable. */
  aiTransportBeforeOnDevice?: NetworkAiTransport
  /** @deprecated Flattened rates from all providers; prefer model.ratesCny. */
  modelRatesCny?: Record<string, ModelRateCny>
  /** @deprecated Prefer per-model billingEnabled. */
  trackCostCny?: boolean
  /** @deprecated Prefer providers[].models. */
  models?: string[]
  /** @deprecated Prefer effortBindings. */
  effortModels?: Partial<Record<EffortModelTier, string>>
  /**
   * Set by withResolvedModel for pocket_proxy requests (server routing).
   * Not persisted.
   */
  effortTier?: EffortModelTier
  /**
   * Server-issued official catalog snapshot (no secrets).
   * Shape matches src/lib/llm/officialCatalog.ts OfficialLlmCatalog.
   */
  officialCatalog?: {
    configSetId: string | null
    configSetName: string | null
    inheritDefault: boolean
    opsPinned?: boolean
    customizeEnabled?: boolean
    canCustomize?: boolean
    canSelectConfigSet?: boolean
    preferredConfigSetId?: string | null
    selectableConfigSets?: Array<{
      id: string
      name: string
      isDefault: boolean
    }>
    modelPool?: Array<{
      providerId: string
      providerName: string
      modelId: string
      label: string
      categories: string[]
    }>
    capabilities: Record<string, unknown>
    llmModel?: string | null
    llmAllowedModels?: string[]
    error?: { code?: string; message?: string }
  }
}

export interface RuntimeErrorPayload {
  type: 'error' | 'unhandledrejection' | 'console' | 'resource'
  message: string
  stack?: string
  source?: string
  lineno?: number
  colno?: number
}

export type AppView =
  | 'home'
  | 'scene'
  | 'run'
  | 'library'
  | 'chat'
  | 'discover'
  | 'studio'
  | 'project'
  | 'draw'
  | 'voxel'
  | 'settings'
  | 'onboarding'
  | 'ondevice-setup'
  | 'invite'
  | 'invite-handoff'
  | (string & {})

/** Shell view including plugin-registered host views. */
export type HostShellView = AppView

export type HomePresetId =
  | 'home-v1'
  | 'home-v2'
  | 'home-v3'
  | 'home-v4'
  | 'home-v5'
  | 'home-v6'

/**
 * Builtin compile-time skins (chrome tokens).
 * `homePresetId` on SkinMeta is legacy pairing / FOUC / atomic-scene seed only —
 * layouts and appearances mix freely at runtime.
 */
export type BuiltinSkinId =
  | 'plain'
  | 'plain-dark'
  | 'hum'
  | 'cobalt'
  | 'cobalt-dark'
  | 'editorial'
  | 'bloom'
  | 'terminal'
  | 'terminal-dark'

/**
 * Active skin id: builtin SkinId or user_… custom pack id.
 * User skins are never members of the BuiltinSkinId union.
 */
export type SkinId = BuiltinSkinId | (string & { readonly __skin?: unique symbol })

/** Host bottom-nav tab declared by a skin pack (optional). */
export type SkinShellTab =
  | {
      type: 'home' | 'library' | 'discover' | 'settings' | 'studio'
      label?: string
      iconKey?: string
    }
  | {
      type: 'app'
      appId: string
      label?: string
      iconKey?: string
    }

export interface SkinShellNav {
  tabs: SkinShellTab[]
}

export interface PocketSkinPackage {
  format: 'sepzap-skin'
  version: 1
  exportedAt: string
  skin: {
    id: string
    label: string
    description: string
    colorScheme: 'light' | 'dark'
    themeColor: string
    hostTokens: Record<string, string>
    /** Optional host bottom tabs; omit → default 首页/工作台/应用/设置. */
    nav?: SkinShellNav
    home: {
      name: string
      description: string
      entry: string
      files: AppFileMap
      messages?: ChatMessage[]
    }
  }
}

/** IndexedDB row for a user-created / imported skin pack. */
export interface UserSkinRecord {
  id: string
  label: string
  description: string
  colorScheme: 'light' | 'dark'
  themeColor: string
  hostTokens: Record<string, string>
  /** Optional host bottom tabs; omit → default. */
  nav?: SkinShellNav
  homeAppId: string
  createdAt: number
  updatedAt: number
}

export type BizPresetId =
  | 'today-workbench'
  | 'zhuanchang'
  | 'ai-chat'
  | 'story-local'
  | 'webgl-scene-lite'
  | 'webgl-scene-full'

export interface CapabilityRequest {
  /** Exact connection id to grant; omit when using provider match. */
  connectionId?: string
  /** Grant all enabled connections with this provider. */
  provider?: string
  capabilities: string[]
  description?: string
  /**
   * Declared but asked on first real use (the app is usable without it).
   * Not part of the open-time grant sheet and never blocks running the app.
   */
  optional?: true
}

export interface AppSummary {
  id: string
  name: string
  description: string
  updatedAt: number
  presetId?: string
  icon?: AppIcon
  category?: string
  quickActions?: AppQuickAction[]
}

export interface PocketPackage {
  format: 'sepzok-app'
  version: 1
  exportedAt: string
  /** 人工智能生成合成隐式标识（AIGC 元数据），见 lib/aigcLabel.ts */
  AIGC?: import('./lib/aigcLabel.ts').AigcMetadata
  app: Omit<PocketApp, 'id' | 'createdAt' | 'updatedAt'> & {
    id?: string
    role?: AppRole
    presetId?: string
  }
}
