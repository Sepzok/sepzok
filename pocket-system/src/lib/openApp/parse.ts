/**
 * Open App Protocol v1 pack adapter (Sepzok host).
 * Shape aligned with private sibling open-app schema — no import of that repo.
 */
import type {
  AppIcon,
  AppQuickAction,
  CapabilityRequest,
  ChatMessage,
  HomeWidget,
  PocketPackage,
  PreferredOrientation,
} from '../../types.ts'
import { t } from '../i18n/runtime.ts'
import { declareDetectedHostCapabilityUse } from '../hostCapabilityDeclaration.ts'
import { parseAppSpec } from '../studio/appSpec.ts'

const PACKAGE_KEY_RE = /^(?!inst_)[a-z][a-z0-9._-]{0,127}$/
const VERSION_RE = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/

export type OpenAppCapabilities = {
  open?: boolean
  install?: boolean
  handoff?: boolean
  invoke?: boolean
}

export type OpenAppIcon = {
  size: 32 | 128 | 512
  path: string
}

export type OpenAppAction = {
  name: string
  title: string
  summary?: string
}

export type OpenAppPack = {
  protocol: 'open-app'
  version: 1
  package_key: string
  package_version?: string
  name: string
  capabilities?: OpenAppCapabilities
  requires?: string[]
  accept?: { share?: string[]; scan?: string[] }
  actions?: OpenAppAction[]
  icons?: OpenAppIcon[]
  /**
   * Linked thin-export wire alias for catalog icon (top-level `icon`).
   * Canonical home is annex["sepzok.app"].iconCatalog; parse prefers annex.
   */
  icon?: AppIcon
  entry: string
  files: Record<string, string>
  annex?: Record<string, Record<string, unknown>>
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

/** True when JSON looks like an OAP pack envelope (protocol open-app). */
export function looksLikeOpenAppPack(data: unknown): boolean {
  if (!isPlainObject(data)) return false
  return data.protocol === 'open-app' && data.version === 1
}

function asString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

function asMessages(v: unknown): ChatMessage[] {
  if (!Array.isArray(v)) return []
  const out: ChatMessage[] = []
  for (const m of v) {
    if (!m || typeof m !== 'object') continue
    const o = m as Record<string, unknown>
    if (
      (o.role !== 'user' && o.role !== 'assistant' && o.role !== 'system') ||
      typeof o.content !== 'string'
    ) {
      continue
    }
    out.push({
      id: typeof o.id === 'string' ? o.id : `msg_${out.length}`,
      role: o.role,
      content: o.content,
      createdAt: typeof o.createdAt === 'number' ? o.createdAt : Date.now(),
    })
  }
  return out
}

function asRequestedCapabilities(v: unknown): CapabilityRequest[] | undefined {
  if (!Array.isArray(v) || v.length === 0) return undefined
  const out: CapabilityRequest[] = []
  for (const r of v) {
    if (!r || typeof r !== 'object') continue
    const o = r as Record<string, unknown>
    if (!Array.isArray(o.capabilities)) continue
    const capabilities = o.capabilities.filter((c): c is string => typeof c === 'string')
    if (!capabilities.length) continue
    const item: CapabilityRequest = { capabilities }
    if (typeof o.connectionId === 'string') item.connectionId = o.connectionId
    if (typeof o.provider === 'string') item.provider = o.provider
    if (typeof o.description === 'string') item.description = o.description
    if (o.optional === true) item.optional = true
    out.push(item)
  }
  return out.length ? out : undefined
}

function asOrientation(v: unknown): PreferredOrientation | undefined {
  if (v === 'portrait' || v === 'landscape' || v === 'any') return v
  return undefined
}

function asColorScheme(v: unknown): 'light' | 'dark' | undefined {
  if (v === 'light' || v === 'dark') return v
  return undefined
}

function asHomeWidget(v: unknown): HomeWidget | undefined {
  if (!isPlainObject(v)) return undefined
  if (typeof v.entry !== 'string' || !v.entry.trim()) return undefined
  if (v.size !== 's' && v.size !== 'm' && v.size !== 'l') return undefined
  return { entry: v.entry, size: v.size }
}

function asIconCatalog(v: unknown): AppIcon | undefined {
  if (!isPlainObject(v)) return undefined
  if (v.kind !== 'catalog' || typeof v.id !== 'string' || !v.id.trim()) {
    return undefined
  }
  return {
    kind: 'catalog',
    id: v.id.trim(),
    ...(typeof v.color === 'string' ? { color: v.color } : {}),
    ...(typeof v.background === 'string' ? { background: v.background } : {}),
  }
}

function asQuickActions(actions: OpenAppAction[] | undefined): AppQuickAction[] | undefined {
  if (!actions?.length) return undefined
  return actions.map((a) => ({
    id: a.name,
    label: a.title,
    ...(a.summary ? { description: a.summary } : {}),
  }))
}

function parseStringList(v: unknown, max: number): string[] | undefined {
  if (!Array.isArray(v)) return undefined
  const out = v.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, max)
  return out.length ? out : undefined
}

/**
 * Parse OAP pack for Sepzok install. Requires files + entry (runnable).
 * Metadata-only envelopes are rejected here — they are not light-app installs.
 */
export function parseOpenAppPack(raw: string): OpenAppPack {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error(t('library.export.error.invalidJson'))
  }
  if (!looksLikeOpenAppPack(data) || !isPlainObject(data)) {
    throw new Error(t('library.export.error.unrecognizedFormat'))
  }
  if (typeof data.package_key !== 'string' || !PACKAGE_KEY_RE.test(data.package_key)) {
    throw new Error(t('library.export.error.unrecognizedFormat'))
  }
  if (typeof data.name !== 'string' || !data.name.trim()) {
    throw new Error(t('library.export.error.missingName'))
  }
  if (!isPlainObject(data.files) || Object.keys(data.files).length < 1) {
    throw new Error(t('library.export.error.missingFiles'))
  }
  const files: Record<string, string> = {}
  for (const [path, body] of Object.entries(data.files)) {
    if (typeof path !== 'string' || typeof body !== 'string' || !body) {
      throw new Error(t('library.export.error.missingFiles'))
    }
    files[path] = body
  }
  // Exporters must send entry; default matches Mac PackageStore install contract.
  const rawEntry =
    typeof data.entry === 'string' ? data.entry.trim() : ''
  const entry =
    rawEntry && files[rawEntry]
      ? rawEntry
      : files['index.html']
        ? 'index.html'
        : Object.keys(files)[0] || ''
  if (!entry || !files[entry]) {
    throw new Error(t('library.export.error.missingFiles'))
  }
  if (
    data.package_version !== undefined &&
    (typeof data.package_version !== 'string' || !VERSION_RE.test(data.package_version))
  ) {
    throw new Error(t('library.export.error.unrecognizedFormat'))
  }

  const pack: OpenAppPack = {
    protocol: 'open-app',
    version: 1,
    package_key: data.package_key,
    name: data.name.trim(),
    entry,
    files,
  }
  if (typeof data.package_version === 'string') {
    pack.package_version = data.package_version
  }
  if (isPlainObject(data.capabilities)) {
    pack.capabilities = {
      open: data.capabilities.open === true,
      install: data.capabilities.install === true,
      handoff: data.capabilities.handoff === true,
      invoke: data.capabilities.invoke === true,
    }
  }
  if (Array.isArray(data.requires)) {
    pack.requires = data.requires.filter((n): n is string => typeof n === 'string')
  }
  if (isPlainObject(data.accept)) {
    const share = parseStringList(data.accept.share, 8)
    const scan = parseStringList(data.accept.scan, 8)
    if (share || scan) {
      pack.accept = {
        ...(share ? { share } : {}),
        ...(scan ? { scan } : {}),
      }
    }
  }
  if (Array.isArray(data.actions)) {
    const actions: OpenAppAction[] = []
    for (const a of data.actions.slice(0, 8)) {
      if (!isPlainObject(a)) continue
      if (typeof a.name !== 'string' || typeof a.title !== 'string') continue
      actions.push({
        name: a.name,
        title: a.title,
        ...(typeof a.summary === 'string' ? { summary: a.summary } : {}),
      })
    }
    if (actions.length) pack.actions = actions
  }
  if (Array.isArray(data.icons)) {
    const icons: OpenAppIcon[] = []
    for (const ic of data.icons) {
      if (!isPlainObject(ic)) continue
      if (ic.size !== 32 && ic.size !== 128 && ic.size !== 512) continue
      if (typeof ic.path !== 'string' || !ic.path) continue
      icons.push({ size: ic.size, path: ic.path })
    }
    if (icons.length) pack.icons = icons
  }
  const topIcon = asIconCatalog(data.icon)
  if (topIcon) pack.icon = topIcon
  if (isPlainObject(data.annex)) {
    const annex: Record<string, Record<string, unknown>> = {}
    for (const [key, val] of Object.entries(data.annex)) {
      if (isPlainObject(val)) annex[key] = { ...val }
    }
    if (Object.keys(annex).length) pack.annex = annex
  }
  return pack
}

/** Map OAP pack → PocketPackage for installOrUpdateFromPackage. */
export function openAppPackToPocketPackage(pack: OpenAppPack): PocketPackage {
  const annex = pack.annex?.['sepzok.app'] ?? {}
  const acceptShare =
    pack.accept?.share && pack.accept.share.length > 0
      ? { mimeTypes: pack.accept.share.slice(0, 8) }
      : undefined
  const acceptScan =
    pack.accept?.scan && pack.accept.scan.length > 0
      ? { prefixes: pack.accept.scan.slice(0, 8) }
      : undefined
  // Legacy packs with handoff but no accept block: keep prior text/plain default.
  const legacyShare =
    !acceptShare &&
    !acceptScan &&
    pack.capabilities?.handoff === true
      ? { mimeTypes: ['text/plain', 'text/*'] }
      : undefined

  const app: PocketPackage['app'] = {
    name: pack.name,
    description: asString(annex.description) ?? '',
    files: { ...pack.files },
    entry: pack.entry,
    messages: asMessages(annex.messages),
    role: annex.role === 'home' ? 'home' : 'app',
    packageKey: pack.package_key,
    packageVersion: pack.package_version ?? '1.0.0',
  }

  const presetId = asString(annex.presetId)
  if (presetId) app.presetId = presetId
  if (Array.isArray(annex.ports)) app.ports = annex.ports as PocketPackage['app']['ports']
  // Imported packages are not Agent-authored: detected uses are declared once, here.
  if (annex.recordContractVersion !== undefined && annex.recordContractVersion !== 1) throw Error('此应用需要更新版本的随造')
  if (annex.recordContractVersion === 1) app.recordContractVersion = 1
  if (annex.recordDeclaration === 'managed' || annex.recordDeclaration === 'explicit' || annex.recordDeclaration === 'cleared')
    app.recordDeclaration = annex.recordDeclaration
  const requested = app.recordDeclaration === 'cleared' ? [] : declareDetectedHostCapabilityUse(
    app.files,
    asRequestedCapabilities(annex.requestedCapabilities) ?? (annex.requestedCapabilities !== undefined || app.recordDeclaration ? [] : undefined),
  )
  if (requested) app.requestedCapabilities = requested
  if (annex.acceptKeyboard === true) app.acceptKeyboard = true
  if (acceptShare) app.acceptShare = acceptShare
  else if (legacyShare) app.acceptShare = legacyShare
  if (acceptScan) app.acceptScan = acceptScan
  const quickActions = asQuickActions(pack.actions)
  if (quickActions) app.quickActions = quickActions
  const homeWidget = asHomeWidget(annex.homeWidget)
  if (homeWidget) app.homeWidget = homeWidget
  const orientation = asOrientation(annex.preferredOrientation)
  if (orientation) app.preferredOrientation = orientation
  const themeColor = asString(annex.themeColor)
  if (themeColor) app.themeColor = themeColor
  const colorScheme = asColorScheme(annex.colorScheme)
  if (colorScheme) app.colorScheme = colorScheme
  // Prefer annex; Linked thin export historically sent only top-level icon.
  const icon = asIconCatalog(annex.iconCatalog) ?? pack.icon
  if (icon) app.icon = icon
  const category = asString(annex.category)
  if (category) app.category = category
  const createPrompt = asString(annex.createPrompt)
  if (createPrompt) app.createPrompt = createPrompt
  const appSpec = parseAppSpec(annex.appSpec)
  if (appSpec) app.appSpec = appSpec

  // Preserve full annex (all bags + unknown sepzok.app keys) for re-export.
  if (pack.annex && Object.keys(pack.annex).length) {
    const preserved: Record<string, Record<string, unknown>> = {}
    for (const [key, val] of Object.entries(pack.annex)) {
      preserved[key] = { ...val }
    }
    app.openAppAnnex = preserved
  }

  return {
    format: 'sepzok-app',
    version: 1,
    exportedAt: new Date().toISOString(),
    app,
  }
}

/**
 * Parse either OAP runnable pack or sepzok-app into PocketPackage.
 * Tries OAP first when protocol marker present.
 */
export function parseInstallableLightAppPackage(
  raw: string,
  parseSepzok: (raw: string) => PocketPackage,
): PocketPackage {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    throw new Error(t('library.export.error.invalidJson'))
  }
  if (looksLikeOpenAppPack(data)) {
    return openAppPackToPocketPackage(parseOpenAppPack(raw))
  }
  return parseSepzok(raw)
}
