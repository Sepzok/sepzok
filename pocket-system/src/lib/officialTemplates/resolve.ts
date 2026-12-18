import type { AppFileMap } from '../../types.ts'
import { getHomeFiles } from '../presets/homes/catalog.ts'
import type { HomePresetId } from '../../types.ts'
import { getOfficialTemplate, listOfficialTemplates } from './catalog.ts'
import type { OfficialTemplateMeta } from './types.ts'

export const OFFICIAL_TEMPLATE_CLOUD_ONLY = 'official_template_cloud_only'

export interface ResolvedTemplateFiles {
  meta: OfficialTemplateMeta
  files: AppFileMap
  entry: string
  name: string
  description: string
  packageKey?: string
  packageVersion?: string
  requestedCapabilities?: import('../../types.ts').CapabilityRequest[]
  acceptShare?: import('../../types.ts').AcceptShare
  acceptScan?: import('../../types.ts').AcceptScan
  acceptKeyboard?: true
  quickActions?: import('../../types.ts').AppQuickAction[]
  homeWidget?: import('../../types.ts').HomeWidget
  preferredOrientation?: import('../../types.ts').PreferredOrientation
  themeColor?: string
  colorScheme?: 'light' | 'dark'
  role?: 'home' | 'app'
  ports?: import('../scene/types.ts').PortDecl[]
}

/** Builtin templates available without cloud (OSS builds). */
export function listBuiltinOfficialTemplates(opts?: {
  includeHeavy?: boolean
  kind?: OfficialTemplateMeta['kind'] | OfficialTemplateMeta['kind'][]
  query?: string
  tier?: OfficialTemplateMeta['tier']
  domain?: string
}): OfficialTemplateMeta[] {
  return listOfficialTemplates({
    ...opts,
    source: 'builtin',
  })
}

export function officialTemplateCloudOnlyError(templateId: string): Error {
  return new Error(`${OFFICIAL_TEMPLATE_CLOUD_ONLY}:${templateId}`)
}

export function isOfficialTemplateCloudOnlyError(err: unknown): boolean {
  return err instanceof Error && err.message.startsWith(`${OFFICIAL_TEMPLATE_CLOUD_ONLY}:`)
}

export function fromCreator(
  meta: OfficialTemplateMeta,
  app: {
    files: AppFileMap
    entry: string
    name: string
    description: string
    packageKey?: string
    packageVersion?: string
    requestedCapabilities?: import('../../types.ts').CapabilityRequest[]
    acceptShare?: import('../../types.ts').AcceptShare
    acceptScan?: import('../../types.ts').AcceptScan
    acceptKeyboard?: true
    quickActions?: import('../../types.ts').AppQuickAction[]
    homeWidget?: import('../../types.ts').HomeWidget
    preferredOrientation?: import('../../types.ts').PreferredOrientation
    themeColor?: string
    colorScheme?: 'light' | 'dark'
    role?: 'home' | 'app'
    ports?: import('../scene/types.ts').PortDecl[]
  },
): ResolvedTemplateFiles {
  return {
    meta,
    files: { ...app.files },
    entry: app.entry || 'index.html',
    name: meta.name || app.name,
    description: meta.description || app.description,
    packageKey: app.packageKey ?? meta.packageKey,
    packageVersion: app.packageVersion ?? meta.version,
    requestedCapabilities: app.requestedCapabilities,
    acceptShare: app.acceptShare,
    acceptScan: app.acceptScan,
    acceptKeyboard: app.acceptKeyboard,
    quickActions: app.quickActions,
    homeWidget: app.homeWidget,
    preferredOrientation: app.preferredOrientation,
    themeColor: app.themeColor,
    colorScheme: app.colorScheme,
    role: app.role,
    ports: app.ports,
  }
}

/**
 * Resolve template file bytes bundled in the install package.
 * Cloud-shelf apps are not embedded — throw `official_template_cloud_only`.
 */
export function resolveOfficialTemplateFiles(
  templateId: string,
): ResolvedTemplateFiles {
  const meta = getOfficialTemplate(templateId)
  if (!meta) {
    throw new Error(`unknown_official_template:${templateId}`)
  }

  if (meta.kind === 'skin' && meta.chromeSkinId) {
    throw new Error(
      `chrome_skin_no_package:${templateId}:use selectAppearance(${meta.chromeSkinId})`,
    )
  }
  if (meta.kind === 'scene') {
    throw new Error(
      `scene_template_no_app_files:${templateId}:use scene tools / enable scene`,
    )
  }

  if (meta.source === 'cloud') {
    throw officialTemplateCloudOnlyError(templateId)
  }

  const slug = meta.packageSlug || meta.id

  if (meta.kind === 'home' && slug.startsWith('home-v')) {
    const presetId = slug as HomePresetId
    const files = getHomeFiles(presetId)
    return {
      meta,
      files,
      entry: 'index.html',
      name: meta.name,
      description: meta.description,
      role: 'home',
      packageVersion: meta.version,
    }
  }

  if (meta.kind === 'domain') {
    throw new Error(`domain_templates_retired:${templateId}`)
  }

  const demo = tryLoadDemoPreset(slug)
  if (demo) {
    return fromCreator(meta, {
      ...demo,
      name: meta.name,
      description: meta.description,
    })
  }

  throw new Error(`official_template_files_unavailable:${templateId}`)
}

/** Populated by demoPresets.ts (generated / hand-written demo apps). */
let demoLoader: ((slug: string) => {
  files: AppFileMap
  entry: string
  name: string
  description: string
  requestedCapabilities?: import('../../types.ts').CapabilityRequest[]
  acceptShare?: import('../../types.ts').AcceptShare
  acceptScan?: import('../../types.ts').AcceptScan
  acceptKeyboard?: true
  quickActions?: import('../../types.ts').AppQuickAction[]
  homeWidget?: import('../../types.ts').HomeWidget
  preferredOrientation?: import('../../types.ts').PreferredOrientation
  themeColor?: string
  colorScheme?: 'light' | 'dark'
  packageKey?: string
  packageVersion?: string
  role?: 'home' | 'app'
} | null) | null = null

export function registerDemoPresetLoader(
  loader: NonNullable<typeof demoLoader>,
): void {
  demoLoader = loader
}

function tryLoadDemoPreset(slug: string) {
  return demoLoader?.(slug) ?? null
}
