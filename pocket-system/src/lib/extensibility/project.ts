import type { ConstraintPack } from '../agent/constraints/types.ts'
import {
  CONSTRAINT_PACK_FORMAT,
  CONSTRAINT_PACK_SCHEMA_VERSION,
} from '../agent/constraints/types.ts'
import type { StudioHarnessPack } from '../agent/harnessPacks/types.ts'
import { EXT_STUDIO_HARNESS_KIND } from './kinds.assembled.ts'
import {
  STUDIO_HARNESS_PACK_FORMAT,
  STUDIO_HARNESS_PACK_VERSION,
} from '../agent/harnessPacks/types.ts'
import type { AssetKitCatalog, AssetKitModuleMeta } from '../assetKits/types.ts'
import {
  ASSET_KIT_FORMAT,
  ASSET_KIT_SCHEMA_VERSION,
} from '../assetKits/types.ts'
import type { HostPluginManifest } from '../capability/hostPluginManifest.ts'
import type { HostPlugin } from '../capability/hostPlugins.ts'
import type { CapabilityPackage } from '../capability/types.ts'
import type { OfficialTemplateMeta } from '../officialTemplates/types.ts'
import type { PocketPackage } from '../../types.ts'
import type { ExtContractRow, ExtKind, ExtSourceChannel } from './types.ts'

const WAVE2_FORMAT: Record<string, ExtKind> = {
  'sepzap-skin': 'skin',
  'sepzap-scene': 'scene',
  'sepzap-2d-actor': 'actor-2d',
}

function rowBase(
  partial: Omit<ExtContractRow, 'permissions' | 'lifecycle'> & {
    permissions?: string[]
    lifecycle?: ExtContractRow['lifecycle']
  },
): ExtContractRow {
  return {
    permissions: [],
    lifecycle: { status: 'active' },
    ...partial,
  }
}

export function projectHostPlugin(plugin: HostPlugin): ExtContractRow {
  return rowBase({
    kind: 'host-plugin',
    format: 'host-plugin',
    schemaVersion: 1,
    id: plugin.id,
    identityKey: plugin.id,
    versionPolicy: 'app-shipped',
    sourceChannel: 'official-builtin',
    hasExecutableEntry: true,
  })
}

export function projectHostPluginManifest(
  manifest: HostPluginManifest,
): ExtContractRow {
  return rowBase({
    kind: 'host-plugin',
    format: 'host-plugin',
    schemaVersion: 1,
    id: manifest.id,
    identityKey: manifest.id,
    versionPolicy: 'app-shipped',
    sourceChannel: 'gateway',
    permissions: [...(manifest.permissions ?? [])],
  })
}

export function projectLightAppPackage(
  pkg: PocketPackage,
  sourceChannel: ExtSourceChannel = 'user-file',
): ExtContractRow {
  const packageKey = pkg.app.packageKey?.trim()
  const presetId = pkg.app.presetId?.trim()
  const identityKey = packageKey || presetId || ''
  return rowBase({
    kind: 'light-app',
    format: 'sepzok-app',
    schemaVersion: typeof pkg.version === 'number' ? pkg.version : 1,
    id: packageKey || presetId || pkg.app.name || '',
    identityKey,
    packVersion: pkg.app.packageVersion?.trim() || undefined,
    versionPolicy: 'pack',
    sourceChannel,
    permissions: lightAppPermissions(pkg),
  })
}

function lightAppPermissions(pkg: PocketPackage): string[] {
  const out = new Set<string>()
  for (const req of pkg.app.requestedCapabilities ?? []) {
    const conn = req.connectionId?.trim()
    if (conn) out.add(conn)
    for (const cap of req.capabilities ?? []) {
      const name = String(cap || '').trim()
      if (name) out.add(name)
    }
  }
  return [...out]
}

export function projectOfficialTemplate(
  meta: OfficialTemplateMeta,
): ExtContractRow {
  const packageKey = meta.packageKey?.trim()
  return rowBase({
    kind: 'light-app',
    format: 'sepzok-app',
    schemaVersion: 1,
    id: meta.id,
    identityKey: packageKey || meta.id,
    packVersion: meta.version,
    versionPolicy: 'pack',
    sourceChannel:
      meta.source === 'cloud' ? 'official-remote' : 'official-builtin',
  })
}

export function projectAssetKitCatalog(catalog: AssetKitCatalog): ExtContractRow {
  return rowBase({
    kind: 'asset-kit',
    format: ASSET_KIT_FORMAT,
    schemaVersion: catalog.version,
    id: ASSET_KIT_FORMAT,
    identityKey: ASSET_KIT_FORMAT,
    packVersion: catalog.packVersion,
    versionPolicy: 'pack',
    minAppVersion: catalog.minAppVersion,
    sourceChannel: 'official-builtin',
  })
}

export function projectAssetKitModule(
  catalog: AssetKitCatalog,
  module: AssetKitModuleMeta,
): ExtContractRow {
  return rowBase({
    kind: 'asset-kit',
    format: ASSET_KIT_FORMAT,
    schemaVersion: catalog.version,
    id: module.id,
    identityKey: module.id,
    packVersion: catalog.packVersion,
    versionPolicy: 'pack',
    minAppVersion: catalog.minAppVersion,
    sourceChannel: module.builtin ? 'official-builtin' : 'official-remote',
    integrity: { sha256: module.sha256 },
  })
}

export function projectConstraintPack(
  pack: ConstraintPack,
  sourceChannel: ExtSourceChannel = 'official-builtin',
): ExtContractRow {
  return rowBase({
    kind: 'agent-constraints',
    format: CONSTRAINT_PACK_FORMAT,
    schemaVersion: pack.version,
    id: CONSTRAINT_PACK_FORMAT,
    identityKey: CONSTRAINT_PACK_FORMAT,
    packVersion: pack.packVersion,
    versionPolicy: 'pack',
    minAppVersion: pack.minAppVersion,
    sourceChannel,
  })
}

export function projectStudioHarness(
  pack: StudioHarnessPack,
  sourceChannel?: ExtSourceChannel,
): ExtContractRow {
  const official = Boolean(pack.official)
  const raw = pack as StudioHarnessPack & { entry?: unknown }
  return rowBase({
    kind: EXT_STUDIO_HARNESS_KIND,
    format: STUDIO_HARNESS_PACK_FORMAT,
    schemaVersion: pack.version,
    id: pack.id,
    identityKey: pack.id,
    versionPolicy: 'app-shipped',
    sourceChannel: sourceChannel ?? (official ? 'official-builtin' : 'user-file'),
    permissions: [...pack.tools],
    hasExecutableEntry: raw.entry != null,
  })
}

export function projectCapabilityPackage(
  pkg: CapabilityPackage,
): ExtContractRow {
  return rowBase({
    kind: 'capability-package',
    format: 'capability-package',
    schemaVersion: 1,
    id: pkg.id,
    identityKey: pkg.id,
    versionPolicy: 'app-shipped',
    sourceChannel: 'official-builtin',
  })
}

export function projectRaw(input: unknown): ExtContractRow | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const rec = input as Record<string, unknown>
  const format = typeof rec.format === 'string' ? rec.format : ''

  if (format === 'sepzok-app') {
    const app =
      rec.app && typeof rec.app === 'object' && !Array.isArray(rec.app)
        ? (rec.app as PocketPackage['app'])
        : {
            name: typeof rec.name === 'string' ? rec.name : '',
            description: '',
            files: {},
            entry: '',
            messages: [],
          }
    return projectLightAppPackage({
      format: 'sepzok-app',
      version: 1,
      exportedAt: typeof rec.exportedAt === 'string' ? rec.exportedAt : '',
      app,
    })
  }
  if (format === ASSET_KIT_FORMAT && Array.isArray(rec.modules)) {
    return projectAssetKitCatalog({
      format: ASSET_KIT_FORMAT,
      version: ASSET_KIT_SCHEMA_VERSION,
      packVersion: String(rec.packVersion || ''),
      minAppVersion: String(rec.minAppVersion || ''),
      modules: rec.modules as AssetKitModuleMeta[],
    })
  }
  if (format === CONSTRAINT_PACK_FORMAT) {
    return projectConstraintPack({
      format: CONSTRAINT_PACK_FORMAT,
      version: CONSTRAINT_PACK_SCHEMA_VERSION,
      packVersion: String(rec.packVersion || ''),
      minAppVersion: String(rec.minAppVersion || ''),
      requiredGateIds: [],
      constraints: [],
      workflows: [],
      examples: [],
      guideTails: { light: '', heavy: '' },
    })
  }
  if (format === STUDIO_HARNESS_PACK_FORMAT && typeof rec.id === 'string') {
    return projectStudioHarness({
      format: STUDIO_HARNESS_PACK_FORMAT,
      version: STUDIO_HARNESS_PACK_VERSION,
      id: rec.id,
      title: String(rec.title || rec.id),
      domain: 'custom',
      workspace: 'light-app',
      systemPrompt: '',
      tools: Array.isArray(rec.tools) ? (rec.tools as StudioHarnessPack['tools']) : [],
      loop: {},
      official: rec.official === true,
      ...(rec.entry != null ? { entry: rec.entry } : {}),
    } as StudioHarnessPack)
  }
  if (format === 'host-plugin' && typeof rec.id === 'string') {
    return rowBase({
      kind: 'host-plugin',
      format: 'host-plugin',
      schemaVersion: 1,
      id: rec.id,
      identityKey: rec.id,
      versionPolicy: 'app-shipped',
      sourceChannel: rec.source === 'gateway' ? 'gateway' : 'official-builtin',
      permissions: Array.isArray(rec.permissions)
        ? rec.permissions.map(String)
        : [],
      hasExecutableEntry: rec.entry != null || rec.hasExecutableEntry === true,
    })
  }
  if (format === 'capability-package' && typeof rec.id === 'string') {
    return rowBase({
      kind: 'capability-package',
      format: 'capability-package',
      schemaVersion: 1,
      id: rec.id,
      identityKey: rec.id,
      versionPolicy: 'app-shipped',
      sourceChannel: 'official-builtin',
    })
  }
  const wave2 = WAVE2_FORMAT[format]
  if (wave2) {
    const id = typeof rec.id === 'string' ? rec.id : format
    return rowBase({
      kind: wave2,
      format,
      schemaVersion: 1,
      id,
      identityKey: id,
      versionPolicy: 'pack',
      sourceChannel: 'user-file',
    })
  }
  return null
}
