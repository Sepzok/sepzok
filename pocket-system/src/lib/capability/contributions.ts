/**
 * Contribution registry — VS Code-style UI anchors (Cordis does not manage menus).
 */
import type { ComponentType, ReactElement } from 'react'
import type { LegalDocId } from '../legal/docs.ts'
import type { ApiSettings, LlmCapabilityId } from '../../types'
import type { SettingsPageBody } from '../settings/settingsPageBody.ts'
import type { DeveloperHubGroupTag } from '../settingsRegistry.ts'
import type { PluginSettingsPage, SettingsPage } from '../settingsNav.ts'
import type { ShellTab } from '../shellNav.ts'
import { SETTINGS_ROUTES } from '../settingsRegistry.ts'
import type { HostRuntimeInput } from './context.ts'
import type { CapabilityModuleSlot } from './modules/types.ts'
import { isHostPluginApplied, listRegisteredHostPlugins } from './context.ts'
import { isHostServiceActive } from './hostServices.ts'
import { capabilityOn } from './query.ts'
import { requiresPeerEnvPlugin } from '../environment/peerEnvGate.ts'
import { EnvironmentError, type ParsedEnvId } from '../environment/types.ts'

export type OpenSettingsPage = (
  next: SettingsPage,
  opts?: {
    providerId?: string
    modelId?: string
    capabilityId?: LlmCapabilityId
    legalDocId?: LegalDocId
    sessionId?: string
    sessionTitle?: string
    speechItemId?: string
    onDeviceModelId?: string
    moduleId?: string
  },
) => void

/** Fields SettingsView passes for cloud / online settings pages. */
export type OnlineSettingsBodyFields = {
  setMessage: (msg: string) => void
  showSettingsError: (msg: string) => void
  openSettingsPage: OpenSettingsPage
  onSaved: (settings: ApiSettings) => void
  accountExtraRows: () => ReactElement[]
  onOpenApp?: (appId: string) => void
  setError: (msg: string) => void
  legalDocId: LegalDocId | undefined
}

export type ContributionPointId =
  | 'shell.tab'
  | 'startup.gate'
  | 'settings.nav'
  | 'settings.provider'
  | 'gateway.hostPlugins'
  | 'home.tier'
  | 'device.menu'
  | 'settings.section'
  | 'settings.hubRow'
  | 'settings.page'
  | 'settings.pageSection'
  | 'settings.aboutFooter'
  | 'settings.rootFooter'
  | 'host.overlay'
  | 'environment.provider'
  | 'mesh.direction'
  | 'ai.source'
  | 'ai.generation'
  | 'ondevice.engine'
  | 'capability.modulePanel'

export type EnvironmentRef = {
  kind: string
  id: string
}

export type HomeTierPayload = {
  titleKey: string
  Tier: ComponentType
}

export type DeviceMenuPayload = {
  titleKey: string
  route: string
  /** Present when the plugin supplies the view for this route. */
  View?: ComponentType
}

/**
 * settings.section group is a plain string.
 * Later group ids: general, ai, devices, privacy, advanced, about.
 *
 * Section ids are `plugin:<pluginId>` settings pages. They open under the hub
 * of their group (devices -> 设备与互联, the kernel page `device-connections`).
 */
export type SettingsSectionPayload = {
  group: string
  titleKey: string
  descriptionKey?: string
  keywords?: readonly string[]
  Page: ComponentType
}

/** Full-page settings body for an existing SettingsPage route id. */
export type SettingsPagePayload = {
  pageId: SettingsPage
  titleKey?: string
  /** Hub whose visibility gates this page (for example `modules`). */
  hub?: SettingsPage
  /** Parent in settings IA when the page is not in SETTINGS_ROUTES. */
  parent?: SettingsPage
  /** Whether this page appears in settings search when contributed. */
  searchable?: boolean
  render: SettingsPageBody
}

/** Nav row on a kernel settings hub (`help-feedback`, `device-connections`, …). */
export type SettingsHubRowPayload = {
  hub: SettingsPage
  Row: ComponentType
}

/** Fragment inserted into a fixed settings page body (for example `online-legal`). */
export type SettingsPageSectionPayload = {
  pageId: SettingsPage
  Section: ComponentType
}

export type CapabilityModulePanelPlacement = 'hubTop' | 'advanced'

export type CapabilityModulePanelSectionProps = {
  onNavigate: (
    page: SettingsPage,
    opts?: { speechItemId?: string; onDeviceModelId?: string; moduleId?: string },
  ) => void
  hostInput: HostRuntimeInput
  t: (key: string, params?: Record<string, string>) => string
  hasCatalogSlot: (slot: CapabilityModuleSlot) => boolean
}

/** Rows on the modules hub list (`CapabilityModulesPanel`). */
export type CapabilityModulePanelPayload = {
  placement: CapabilityModulePanelPlacement
  Section: ComponentType<CapabilityModulePanelSectionProps>
}

export type HostOverlayPayload = {
  Mount: ComponentType<Record<string, unknown>>
}

/** About-page footer link. The kernel renders one anchor per installed row. */
export type AboutFooterPayload = {
  labelKey: string
  number: string
  href: string
  keywords?: readonly string[]
}

export type EnvironmentProviderPayload = {
  parse(envId: string): EnvironmentRef | null
}

/** shareClass values that appear on registry-v2 rows. */
export type MeshDirectionShareClass =
  | 'compute'
  | 'sensor'
  | 'session'
  | 'module'
  | 'app'

/** Preference keys of the host share store; one direction owns at most one. */
export type MeshSharePref = 'allowCompute' | 'allowSensors' | 'allowSession'

/** The switch a direction adds to the 我的设备圈 page and to its own settings page. */
export type MeshShareToggle = {
  pref: MeshSharePref
  titleKey: string
  testId: string
}

export type MeshDirectionPayload = {
  slots: readonly string[]
  shareClass?: MeshDirectionShareClass
  shareToggle?: MeshShareToggle
}

export type AiSourceKind = 'pocket_official' | 'byok' | 'ondevice'

const AI_SOURCE_KINDS = new Set<AiSourceKind>([
  'pocket_official',
  'byok',
  'ondevice',
])

function isAiSourceKind(kind: string): kind is AiSourceKind {
  return AI_SOURCE_KINDS.has(kind as AiSourceKind)
}

export type AiSourcePayload = {
  kind: AiSourceKind
  titleKey: string
}

export type EnginePanelProps = {
  onNavigate: (
    page: SettingsPage,
    opts?: { speechItemId?: string; onDeviceModelId?: string; moduleId?: string },
  ) => void
  onBack: () => void
  onMessage?: (msg: string) => void
  onError: (msg: string) => void
  t: (key: string, params?: Record<string, string>) => string
}

export type AiHubGroupId = 'dialogue' | 'voice' | 'ability'

export type AiGenerationIdea = {
  id: string
  group: string
  lane: 'device' | 'network'
  titleKey: string
  exampleId?: string
}

export type AiGenerationPayload = {
  capabilityId: string
  purposeId?: string
  categoryId?: string
  categoryLabelKey?: string
  /** Hub section for this purpose. Omitted purposes stay in 能力. */
  hubGroup?: AiHubGroupId
  idea?: AiGenerationIdea
  ideas?: readonly AiGenerationIdea[]
  /** Show this row when the host unit is registered, even if capabilityId is off. */
  visibleWhenRegistered?: boolean
}

export type OnDeviceEngineModality = 'speech' | 'llm' | 'image' | 'ocr'

export type OnDeviceEnginePayload = {
  packId: string
  modality: OnDeviceEngineModality
  titleKey: string
  installedKey: string
  removeConfirmKey: string
  openPage: SettingsPage
  Panel: ComponentType<EnginePanelProps>
  /** Reconcile prefs after the pack files are removed from catalog uninstall. */
  afterRemove?: () => void
}

export type HostContribution = {
  point: ContributionPointId
  id: string
  pluginId: string
  order?: number
  group?: string
  when?: (input: HostRuntimeInput) => boolean
  shellTab?: ShellTab
  settingsNav?: {
    parent: SettingsPage
    titleKey: string
    previewKey?: string
    targetPage: SettingsPage
    /** Developer options hub subgroup when parent is developer-hub. */
    groupTag?: DeveloperHubGroupTag
  }
  homeTier?: HomeTierPayload
  deviceMenu?: DeviceMenuPayload
  settingsSection?: SettingsSectionPayload
  settingsHubRow?: SettingsHubRowPayload
  settingsPage?: SettingsPagePayload
  settingsPageSection?: SettingsPageSectionPayload
  hostOverlay?: HostOverlayPayload
  aboutFooter?: AboutFooterPayload
  rootFooter?: AboutFooterPayload
  environmentProvider?: EnvironmentProviderPayload
  meshDirection?: MeshDirectionPayload
  aiSource?: AiSourcePayload
  aiGeneration?: AiGenerationPayload
  onDeviceEngine?: OnDeviceEnginePayload
  modulePanel?: CapabilityModulePanelPayload
}

export type ListedHomeTier = {
  id: string
  titleKey: string
  order: number
  when?: (input: HostRuntimeInput) => boolean
  Tier: ComponentType
}

export type ListedDeviceMenu = {
  id: string
  titleKey: string
  route: string
  order: number
  when?: (input: HostRuntimeInput) => boolean
}

export type ListedMeshDirection = {
  id: string
  slots: readonly string[]
  shareClass?: MeshDirectionShareClass
  order: number
  pluginId: string
}

export type ListedAiSource = {
  id: string
  pluginId: string
  kind: AiSourceKind
  titleKey: string
  order: number
}

export type ListedOnDeviceEngine = OnDeviceEnginePayload & {
  id: string
  pluginId: string
  order: number
}

/** ondevice.engine rows from registered host plugins (no apply gate). */
export function listRegisteredOnDeviceEngines(): ListedOnDeviceEngine[] {
  const engines: ListedOnDeviceEngine[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    for (const row of plugin.contributions ?? []) {
      if (row.point !== 'ondevice.engine') continue
      const engine = row.onDeviceEngine
      if (
        !engine?.packId ||
        !engine.modality ||
        !engine.titleKey ||
        !engine.installedKey ||
        !engine.removeConfirmKey ||
        !engine.openPage ||
        !engine.Panel
      ) {
        continue
      }
      engines.push({
        ...engine,
        id: engine.packId,
        pluginId: row.pluginId || plugin.id,
        order: listedOrder(row),
      })
    }
  }
  return engines.sort((a, b) => a.order - b.order)
}

export type ListedSettingsSection = {
  id: PluginSettingsPage
  group: string
  titleKey: string
  descriptionKey?: string
  keywords?: readonly string[]
  order: number
  when?: (input: HostRuntimeInput) => boolean
  Page: ComponentType
}

export function pluginContributions(
  pluginId: string,
): HostContribution[] {
  const plugin = listRegisteredHostPlugins().find((p) => p.id === pluginId)
  return plugin?.contributions ?? []
}

export function listContributions(
  point: ContributionPointId,
  opts: {
    input: HostRuntimeInput
    parent?: SettingsPage
    pageId?: SettingsPage
  },
): HostContribution[] {
  const rows: HostContribution[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    if (!isHostPluginApplied(plugin.id)) continue
    for (const c of plugin.contributions ?? []) {
      if (c.point !== point) continue
      if (c.when && !c.when(opts.input)) continue
      if (point === 'settings.nav' && opts.parent && c.settingsNav?.parent !== opts.parent) {
        continue
      }
      if (point === 'settings.page' && opts.pageId && c.settingsPage?.pageId !== opts.pageId) {
        continue
      }
      rows.push(c)
    }
  }
  return rows.sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
}

export function mergedShellTabs(input: HostRuntimeInput): ShellTab[] {
  const fromContrib = listContributions('shell.tab', { input })
    .map((c) => c.shellTab)
    .filter((t): t is ShellTab => Boolean(t))
  return fromContrib
}

export function isStartupGateActive(input: HostRuntimeInput): boolean {
  return listContributions('startup.gate', { input }).length > 0
}

export function isServiceContributionVisible(
  serviceId: string,
  _input: HostRuntimeInput,
): boolean {
  return isHostServiceActive(serviceId)
}

function listedOrder(row: HostContribution): number {
  return row.order ?? 100
}

export function listHomeTiers(input: HostRuntimeInput): ListedHomeTier[] {
  const tiers: ListedHomeTier[] = []
  for (const row of listContributions('home.tier', { input })) {
    const tier = row.homeTier
    if (!tier?.titleKey || !tier.Tier) continue
    tiers.push({
      id: row.id,
      titleKey: tier.titleKey,
      order: listedOrder(row),
      when: row.when,
      Tier: tier.Tier,
    })
  }
  return tiers
}

export function listMeshDirections(input: HostRuntimeInput): ListedMeshDirection[] {
  const directions: ListedMeshDirection[] = []
  for (const row of listContributions('mesh.direction', { input })) {
    const direction = row.meshDirection
    if (!direction || !Array.isArray(direction.slots)) continue
    directions.push({
      id: row.id,
      slots: direction.slots,
      shareClass: direction.shareClass,
      order: listedOrder(row),
      pluginId: row.pluginId,
    })
  }
  return directions
}

/** mesh.direction rows from applied host plugins (no runtime input). */
export function listAppliedMeshDirections(): ListedMeshDirection[] {
  const directions: ListedMeshDirection[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    if (!isHostPluginApplied(plugin.id)) continue
    for (const row of plugin.contributions ?? []) {
      if (row.point !== 'mesh.direction') continue
      const direction = row.meshDirection
      if (!direction || !Array.isArray(direction.slots)) continue
      directions.push({
        id: row.id,
        slots: direction.slots,
        shareClass: direction.shareClass,
        order: listedOrder(row),
        pluginId: row.pluginId,
      })
    }
  }
  return directions.sort((a, b) => a.order - b.order)
}

/** ai.source rows from registered host plugins (no apply gate). */
export function listRegisteredAiSources(): ListedAiSource[] {
  const sources: ListedAiSource[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    for (const row of plugin.contributions ?? []) {
      if (row.point !== 'ai.source') continue
      const source = row.aiSource
      if (!source?.titleKey || !isAiSourceKind(source.kind)) continue
      sources.push({
        id: row.id,
        pluginId: row.pluginId || plugin.id,
        kind: source.kind,
        titleKey: source.titleKey,
        order: listedOrder(row),
      })
    }
  }
  return sources.sort((a, b) => a.order - b.order)
}

export type ListedAiGeneration = {
  id: string
  pluginId: string
  capabilityId: string
  purposeId?: string
  categoryId?: string
  categoryLabelKey?: string
  hubGroup?: AiHubGroupId
  idea?: AiGenerationIdea
  ideas?: readonly AiGenerationIdea[]
  visibleWhenRegistered?: boolean
  order: number
}

function collectAiGenerations(): ListedAiGeneration[] {
  const rows: ListedAiGeneration[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    for (const row of plugin.contributions ?? []) {
      if (row.point !== 'ai.generation') continue
      const generation = row.aiGeneration
      if (!generation?.capabilityId) continue
      rows.push({
        id: row.id,
        pluginId: row.pluginId || plugin.id,
        capabilityId: generation.capabilityId,
        purposeId: generation.purposeId,
        categoryId: generation.categoryId,
        categoryLabelKey: generation.categoryLabelKey,
        hubGroup: generation.hubGroup,
        idea: generation.idea,
        ideas: generation.ideas,
        visibleWhenRegistered: generation.visibleWhenRegistered === true,
        order: listedOrder(row),
      })
    }
  }
  rows.sort(
    (a, b) => a.order - b.order || a.capabilityId.localeCompare(b.capabilityId),
  )
  return rows
}

function dedupeAiGenerations(rows: readonly ListedAiGeneration[]): ListedAiGeneration[] {
  const seen = new Set<string>()
  const out: ListedAiGeneration[] = []
  for (const row of rows) {
    if (seen.has(row.capabilityId)) continue
    seen.add(row.capabilityId)
    out.push(row)
  }
  return out
}

/** Generation rows follow plugin registration. The unit does not need to be applied. */
export function listRegisteredAiGenerations(): ListedAiGeneration[] {
  return dedupeAiGenerations(collectAiGenerations())
}

function generationRowVisible(row: ListedAiGeneration): boolean {
  if (row.visibleWhenRegistered) return true
  return capabilityOn(row.capabilityId)
}

export function listVisibleAiGenerations(): ListedAiGeneration[] {
  return dedupeAiGenerations(collectAiGenerations().filter(generationRowVisible))
}

/** True when a visible generation row lists this AI-settings purpose. */
export function visibleGenerationPurpose(purposeId: string): boolean {
  return listVisibleAiGenerations().some((row) => row.purposeId === purposeId)
}

export function listDeviceMenu(input: HostRuntimeInput): ListedDeviceMenu[] {
  const items: ListedDeviceMenu[] = []
  for (const row of listContributions('device.menu', { input })) {
    const menu = row.deviceMenu
    if (!menu?.titleKey || !menu.route) continue
    items.push({
      id: row.id,
      titleKey: menu.titleKey,
      route: menu.route,
      order: listedOrder(row),
      when: row.when,
    })
  }
  return items
}

export type ListedAboutFiling = {
  id: string
  pluginId: string
  labelKey: string
  number: string
  href: string
  keywords: readonly string[]
  order: number
}

/** About-page and settings-root footer links from applied plugins. Empty means no footer. */
function listFilingsAt(
  input: HostRuntimeInput,
  point: 'settings.aboutFooter' | 'settings.rootFooter',
): ListedAboutFiling[] {
  const items: ListedAboutFiling[] = []
  for (const row of listContributions(point, { input })) {
    const footer = point === 'settings.aboutFooter' ? row.aboutFooter : row.rootFooter
    if (!footer?.labelKey || !footer.number || !footer.href) continue
    items.push({
      id: row.id,
      pluginId: row.pluginId,
      labelKey: footer.labelKey,
      number: footer.number,
      href: footer.href,
      keywords: footer.keywords ?? [],
      order: listedOrder(row),
    })
  }
  return items
}

export function listAboutFilings(input: HostRuntimeInput): ListedAboutFiling[] {
  return listFilingsAt(input, 'settings.aboutFooter')
}

/** Settings-root footer links from applied plugins. Empty means no footer. */
export function listRootFilings(input: HostRuntimeInput): ListedAboutFiling[] {
  return listFilingsAt(input, 'settings.rootFooter')
}

export function listSettingsSections(
  input: HostRuntimeInput,
): ListedSettingsSection[] {
  const sections: ListedSettingsSection[] = []
  for (const row of listContributions('settings.section', { input })) {
    const section = row.settingsSection
    if (!section?.titleKey || typeof section.group !== 'string' || !section.Page) {
      continue
    }
    if (!isPluginSettingsPageId(row.id)) continue
    sections.push({
      id: row.id,
      group: section.group,
      titleKey: section.titleKey,
      descriptionKey: section.descriptionKey,
      keywords: section.keywords,
      order: listedOrder(row),
      when: row.when,
      Page: section.Page,
    })
  }
  return sections
}

export type ListedMeshShareToggle = MeshShareToggle & { id: string; order: number }

/** Share switches of the installed directions, in direction order. */
export function listMeshShareToggles(
  input: HostRuntimeInput,
): ListedMeshShareToggle[] {
  const out: ListedMeshShareToggle[] = []
  for (const row of listContributions('mesh.direction', { input })) {
    const toggle = row.meshDirection?.shareToggle
    if (!toggle?.pref || !toggle.titleKey || !toggle.testId) continue
    out.push({ ...toggle, id: row.id, order: listedOrder(row) })
  }
  return out
}

function isPluginSettingsPageId(id: string): id is PluginSettingsPage {
  return id.startsWith('plugin:') && id.length > 'plugin:'.length
}

export function findSettingsSection(
  pageId: string,
  input: HostRuntimeInput,
): ListedSettingsSection | null {
  return listSettingsSections(input).find((section) => section.id === pageId) ?? null
}

export type ListedSettingsPageBody = {
  pluginId: string
  pageId: SettingsPage
  titleKey?: string
  hub?: SettingsPage
  parent?: SettingsPage
  searchable?: boolean
  order: number
  render: SettingsPageBody
}

function isRegistryModulesHubPage(pageId: SettingsPage): boolean {
  if (pageId === 'modules') return true
  let cur: SettingsPage | undefined = pageId
  const seen = new Set<string>()
  while (cur && cur !== 'root') {
    if (cur === 'modules') return true
    if (seen.has(cur)) return false
    seen.add(cur)
    const row = SETTINGS_ROUTES.find((route) => route.id === cur)
    if (!row) return false
    cur = row.parent
  }
  return false
}

/** Pages under the 能力 / modules hub (kernel registry + contributed settings.page). */
export function modulesHubSettingsPageIds(
  input: HostRuntimeInput,
): ReadonlySet<SettingsPage> {
  const ids = new Set<SettingsPage>()
  for (const route of SETTINGS_ROUTES) {
    if (isRegistryModulesHubPage(route.id)) ids.add(route.id)
  }
  for (const row of listContributions('settings.page', { input })) {
    const page = row.settingsPage
    if (!page?.pageId) continue
    if (page.hub === 'modules' || page.parent === 'modules') {
      ids.add(page.pageId)
    }
  }
  return ids
}

export function listSettingsPageBodies(
  input: HostRuntimeInput,
  pageId?: SettingsPage,
): ListedSettingsPageBody[] {
  const bodies: ListedSettingsPageBody[] = []
  for (const row of listContributions('settings.page', { input, pageId })) {
    const page = row.settingsPage
    if (!page?.pageId || !page.render) continue
    bodies.push({
      pluginId: row.pluginId,
      pageId: page.pageId,
      titleKey: page.titleKey,
      hub: page.hub,
      parent: page.parent,
      searchable: page.searchable,
      order: listedOrder(row),
      render: page.render,
    })
  }
  return bodies
}

export function findSettingsPageBody(
  pageId: SettingsPage,
  input: HostRuntimeInput,
): ListedSettingsPageBody | null {
  const rows = listSettingsPageBodies(input, pageId)
  return rows[0] ?? null
}

export type ListedSettingsHubRow = {
  id: string
  pluginId: string
  order: number
  hub: SettingsPage
  Row: ComponentType
}

export function listSettingsHubRows(
  input: HostRuntimeInput,
  hub: SettingsPage,
): ListedSettingsHubRow[] {
  const rows: ListedSettingsHubRow[] = []
  for (const row of listContributions('settings.hubRow', { input })) {
    const hubRow = row.settingsHubRow
    if (!hubRow?.Row || hubRow.hub !== hub) continue
    rows.push({
      id: row.id,
      pluginId: row.pluginId,
      order: listedOrder(row),
      hub: hubRow.hub,
      Row: hubRow.Row,
    })
  }
  return rows
}

export type ListedSettingsPageSection = {
  id: string
  pluginId: string
  order: number
  pageId: SettingsPage
  Section: ComponentType
}

export type ListedCapabilityModulePanel = {
  id: string
  pluginId: string
  order: number
  placement: CapabilityModulePanelPlacement
  Section: ComponentType<CapabilityModulePanelSectionProps>
}

export function listCapabilityModulePanelSections(
  input: HostRuntimeInput,
  placement: CapabilityModulePanelPlacement,
): ListedCapabilityModulePanel[] {
  const sections: ListedCapabilityModulePanel[] = []
  for (const row of listContributions('capability.modulePanel', { input })) {
    const modulePanel = row.modulePanel
    if (!modulePanel?.Section || modulePanel.placement !== placement) continue
    sections.push({
      id: row.id,
      pluginId: row.pluginId,
      order: listedOrder(row),
      placement: modulePanel.placement,
      Section: modulePanel.Section,
    })
  }
  return sections
}

export function listSettingsPageSections(
  input: HostRuntimeInput,
  pageId: SettingsPage,
): ListedSettingsPageSection[] {
  const sections: ListedSettingsPageSection[] = []
  for (const row of listContributions('settings.pageSection', { input })) {
    const section = row.settingsPageSection
    if (!section?.Section || section.pageId !== pageId) continue
    sections.push({
      id: row.id,
      pluginId: row.pluginId,
      order: listedOrder(row),
      pageId: section.pageId,
      Section: section.Section,
    })
  }
  return sections
}

export type ListedHostOverlay = {
  id: string
  pluginId: string
  order: number
  Mount: ComponentType<Record<string, unknown>>
}

export function listHostOverlays(input: HostRuntimeInput): ListedHostOverlay[] {
  const overlays: ListedHostOverlay[] = []
  for (const row of listContributions('host.overlay', { input })) {
    const overlay = row.hostOverlay
    if (!overlay?.Mount) continue
    overlays.push({
      id: row.id,
      pluginId: row.pluginId,
      order: listedOrder(row),
      Mount: overlay.Mount,
    })
  }
  return overlays
}

function appliedEnvironmentProviders(): HostContribution[] {
  const rows: HostContribution[] = []
  for (const plugin of listRegisteredHostPlugins()) {
    if (!isHostPluginApplied(plugin.id)) continue
    for (const contribution of plugin.contributions ?? []) {
      if (contribution.point !== 'environment.provider') continue
      if (!contribution.environmentProvider) continue
      rows.push(contribution)
    }
  }
  return rows.sort((a, b) => listedOrder(a) - listedOrder(b))
}

export function parseEnvIdViaContributions(envId: string): ParsedEnvId | null {
  for (const row of appliedEnvironmentProviders()) {
    const parsed = row.environmentProvider?.parse(envId) ?? null
    if (!parsed) continue
    if (parsed.kind === 'peer') {
      return { kind: 'peer', bondId: parsed.id }
    }
    if (parsed.kind === 'local') return { kind: 'local' }
    if (parsed.kind === 'cloud') {
      return { kind: 'cloud', providerId: parsed.id }
    }
  }
  return null
}

/** First applied provider that recognizes envId; unknown peer-shaped ids throw. */
export function resolveEnvironment(envId: string): EnvironmentRef {
  for (const row of appliedEnvironmentProviders()) {
    const parsed = row.environmentProvider?.parse(envId) ?? null
    if (parsed) return parsed
  }
  if (requiresPeerEnvPlugin(envId)) {
    throw new EnvironmentError(
      'peer_unavailable',
      '对端环境 id 需要互联插件',
    )
  }
  return { kind: 'local', id: 'local' }
}
