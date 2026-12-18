import type { PocketApp } from '../../types.ts'
import { getOfficialTemplate } from './catalog.ts'
import { rememberOfficialCatalogVersion } from './knownCatalog.ts'
import type { OfficialTemplateMeta } from './types.ts'

export type OfficialCopyCheckStatus =
  | 'available'
  | 'current'
  | 'not-official'

export type OfficialCopyCheckResult = {
  status: OfficialCopyCheckStatus
  remoteVersion?: string
}

export function officialCopyCheckTemplateId(app: PocketApp): string {
  const origin = app.origin
  if (origin?.type === 'official-copy' || origin?.type === 'legacy-preset') {
    return origin.templateId
  }
  return ''
}

export function canCheckOfficialCopyUpdate(app: PocketApp): boolean {
  return !app.archivedAt && Boolean(officialCopyCheckTemplateId(app))
}

export function officialCopyInstalledVersion(app: PocketApp): string {
  if (app.origin?.type === 'official-copy') return app.origin.templateVersion
  return ''
}

function bundledNeedsUpdate(
  app: PocketApp,
  lookup: (id: string) => OfficialTemplateMeta | undefined,
): boolean {
  const templateId = officialCopyCheckTemplateId(app)
  if (!templateId) return false
  const meta = lookup(templateId)
  if (!meta) return false
  if (app.origin?.type === 'legacy-preset') return true
  if (app.origin?.type === 'official-copy') {
    return app.origin.templateVersion !== meta.version
  }
  return false
}

export function officialCopyNeedsRemoteUpdate(
  app: PocketApp,
  remoteVersion: string,
): boolean {
  if (!canCheckOfficialCopyUpdate(app)) return false
  if (app.origin?.type === 'legacy-preset') return true
  if (!remoteVersion) return bundledNeedsUpdate(app, getOfficialTemplate)
  return officialCopyInstalledVersion(app) !== remoteVersion
}

export type CheckOfficialCopyUpdateDeps = {
  getOfficialTemplate: typeof getOfficialTemplate
}

async function liveDeps(): Promise<CheckOfficialCopyUpdateDeps> {
  return { getOfficialTemplate }
}

/**
 * Compare a personal official copy to the local bundled catalog.
 * The online shelf is retired; no remote list and no sign-in gate.
 */
export async function checkOfficialCopyUpdate(
  app: PocketApp,
  deps?: CheckOfficialCopyUpdateDeps,
): Promise<OfficialCopyCheckResult> {
  const resolved = deps ?? (await liveDeps())
  if (!canCheckOfficialCopyUpdate(app)) return { status: 'not-official' }
  const templateId = officialCopyCheckTemplateId(app)
  const bundled = resolved.getOfficialTemplate(templateId)
  if (bundled?.version) {
    rememberOfficialCatalogVersion(templateId, bundled.version)
  }
  if (bundledNeedsUpdate(app, resolved.getOfficialTemplate)) {
    return { status: 'available', remoteVersion: bundled?.version }
  }
  return { status: 'current', remoteVersion: bundled?.version }
}
