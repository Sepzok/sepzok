import { PERSONAL_WEB } from './personalWeb.ts'
import { withStoredName } from './appNames.ts'
import type { OfficialAppKind } from './cloud/types.ts'
import { activateSkin } from './activateSkin.ts'
import { writeInPlaceAppUpdate } from './appRestorePoint.ts'
import { findExistingByIdentity, mergePackageOntoApp } from './appsDedupe.ts'
import { decideIncomingPackApply } from './extensibility/compare.ts'
import { getApp, putApp } from './db.ts'
import { packageToApp, parsePackage } from './exportImport.ts'
import { parseInstallableLightAppPackage } from './openApp/parse.ts'
import { listBusinessApps } from './homes.ts'
import {
  buildOfficialHomeApp,
  resolveOfficialKind,
  type OfficialInstallResult,
} from './officialInstallHelpers.ts'
import { getSkinMeta, skinIdFromHomePreset, skinLabel } from './skin.ts'
import { installSkinPack, parseSkinPack } from './skinPack.ts'

export {
  buildOfficialHomeApp,
  mergeOfficialApp,
  officialInstallButtonLabel,
  officialInstallSuccessMessage,
  resolveOfficialKind,
  type OfficialInstallResult,
} from './officialInstallHelpers.ts'

export async function installOfficialPackage(
  raw: string,
  metaKind?: OfficialAppKind | string | null,
): Promise<OfficialInstallResult> {
  if (PERSONAL_WEB) throw new Error('External packages are unavailable')
  const kind = resolveOfficialKind(raw, metaKind)

  if (kind === 'skin') {
    const pkg = parseSkinPack(raw)
    const { skin } = await installSkinPack(pkg, { overwrite: true })
    await activateSkin(skin.id)
    return { kind: 'skin', skinId: skin.id, label: skinLabel(skin.id) }
  }

  const pkg = parseInstallableLightAppPackage(raw, parsePackage)

  if (kind === 'home') {
    const presetId = pkg.app.presetId
    if (!presetId) {
      throw new Error('官方首页包缺少 presetId。')
    }
    const skinId = skinIdFromHomePreset(presetId)
    // Prefer catalog homeAppId when preset maps to a builtin; else package id.
    const existingId = skinId
      ? getSkinMeta(skinId).homeAppId
      : pkg.app.id
    const existing = existingId ? await getApp(existingId) : undefined
    const home = buildOfficialHomeApp(pkg, existing)
    const saved = existing
      ? await writeInPlaceAppUpdate(existing, home)
      : withStoredName(home, await putApp(home))
    // Home packages become selectable scenes; do not change host skin or
    // force-activate this home (user picks it from 场景).
    return { kind: 'home', app: saved, skinId: skinId || undefined }
  }

  const apps = await listBusinessApps()
  const existing = findExistingByIdentity(apps, pkg.app)
  if (existing) {
    const decision = decideIncomingPackApply(
      existing.packageVersion,
      pkg.app.packageVersion,
    )
    if (decision !== 'apply') {
      return { kind: 'app', app: existing, updated: false, skipped: decision }
    }
    const next = await writeInPlaceAppUpdate(
      existing,
      mergePackageOntoApp(existing, pkg),
    )
    return { kind: 'app', app: next, updated: true }
  }

  const app = packageToApp(pkg, true)
  return {
    kind: 'app',
    app: withStoredName(app, await putApp(app)),
    updated: false,
  }
}
