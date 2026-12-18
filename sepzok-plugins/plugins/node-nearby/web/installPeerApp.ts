/**
 * Linked home: pull peer pack JSON, install the light app, then linked storage.
 * Fast-forward or diverge through the edition store.
 */
import { findExistingByIdentity, installOrUpdateFromPackage } from '../../../src/lib/appsDedupe.ts'
import { getApp, listApps, replaceAppStorage } from '../../../src/lib/db.ts'
import { parsePackage } from '../../../src/lib/exportImport.ts'
import { t } from '../../../src/lib/i18n/runtime.ts'
import { parseInstallableLightAppPackage } from '../../../src/lib/openApp/parse.ts'
import { contentDigest, recordLocalFeatureEdition } from '../../../src/lib/openApp/edition/index.ts'
import { decideAlign, holdPeerDiverge, peerEditionFromPack } from '../../../src/lib/mineBridge.ts'
import type {
  InstallPeerAppDeps,
  InstallPeerAppResult,
  InstallPeerOutcome,
} from '../../../src/lib/replicaBridge.ts'
import { applyRecordsToAppStorage } from './storageRecords.ts'
import { grantLinkedStorage, pullPeerPackage } from './nativeBridge.ts'

export type { InstallPeerAppDeps, InstallPeerAppResult, InstallPeerOutcome }

/** Let the host paint openBusy / progress before a sync native pull. */
export function afterUiPaint(): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') {
    return new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

async function applyLinkedStorage(
  opts: {
    packJson: string
    packageKey: string
    appId: string
  },
  deps: InstallPeerAppDeps,
): Promise<void> {
  try {
    const grant = deps.grantLinkedStorage ?? grantLinkedStorage
    grant(opts.packageKey)
  } catch {
    /* web / unavailable */
  }
  try {
    const parsed = JSON.parse(opts.packJson) as {
      storage?: Array<{
        package_key: string
        key: string
        value: string
        updated_at: string
        deleted_at: string | null
        sync?: string
      }>
    }
    const linked = (parsed.storage || []).filter((r) => r.sync === 'linked')
    if (linked.length) {
      const bag = applyRecordsToAppStorage(
        linked.map((r) => ({
          package_key: r.package_key,
          key: r.key,
          value: r.value,
          updated_at: r.updated_at,
          deleted_at: r.deleted_at,
          sync: 'linked' as const,
        })),
        opts.packageKey,
      )
      const replace = deps.replaceAppStorage ?? replaceAppStorage
      await replace(opts.appId, bag)
    }
  } catch {
    /* storage optional */
  }
}

export async function installPeerAppFromOrigin(
  opts: {
    peerOrigin: string
    packageKey: string
    includeLinkedStorage: boolean
  },
  deps: InstallPeerAppDeps = {},
): Promise<InstallPeerAppResult> {
  const pull = deps.pullPeerPackage ?? pullPeerPackage
  const { packJson } = await new Promise<{ packJson: string }>((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(
          pull({
            peerOrigin: opts.peerOrigin,
            packageKey: opts.packageKey,
            includeLinkedStorage: opts.includeLinkedStorage,
          }),
        )
      } catch (err) {
        reject(err)
      }
    }, 0)
  })
  return installPeerAppFromPackJson(
    {
      packJson,
      packageKey: opts.packageKey,
      includeLinkedStorage: opts.includeLinkedStorage,
      peerOrigin: opts.peerOrigin,
    },
    deps,
  )
}

export async function installPeerAppFromPackJson(
  opts: {
    packJson: string
    packageKey: string
    includeLinkedStorage: boolean
    peerOrigin?: string
  },
  deps: InstallPeerAppDeps = {},
): Promise<InstallPeerAppResult> {
  const packJson = opts.packJson.trim()
  if (!packJson) {
    throw new Error(t('library.runStore.bridgeError'))
  }
  const pkg = parseInstallableLightAppPackage(packJson, parsePackage)
  const packageKey =
    (pkg.app.packageKey || opts.packageKey || '').trim() || opts.packageKey
  const peerOrigin = opts.peerOrigin ?? deps.peerOrigin ?? ''
  const editionIo = deps.editionIo
  const list = deps.listApps ?? listApps
  const loadApp = deps.getApp ?? getApp
  const apps = await list()
  const existingMeta = findExistingByIdentity(apps, {
    packageKey,
    presetId: pkg.app.presetId,
  })
  // listApps rows are file-less; align needs full bodies.
  const existing = existingMeta
    ? ((await loadApp(existingMeta.id)) ?? existingMeta)
    : undefined

  let annex: Record<string, unknown> | undefined
  try {
    const raw = JSON.parse(packJson) as {
      annex?: { 'sepzok.app'?: Record<string, unknown> }
    }
    annex = raw.annex?.['sepzok.app']
  } catch {
    annex = undefined
  }

  const peerEdition = peerEditionFromPack({
    files: pkg.app.files || {},
    packageVersion: pkg.app.packageVersion || '1.0.0',
    annex,
  })

  // First align after upgrade: seed local tip from existing files so we diverge
  // instead of treating the peer pull as a bootstrap overwrite.
  if (existing) {
    recordLocalFeatureEdition({
      packageKey,
      files: existing.files || {},
      packageVersion: existing.packageVersion || '1.0.0',
      io: editionIo,
    })
  }

  const localDirtyDigest = existing
    ? contentDigest(existing.files || {})
    : null

  const align = decideAlign({
    packageKey,
    peerEdition,
    hasLocalApp: Boolean(existing),
    localDirtyDigest: existing ? localDirtyDigest : null,
    io: editionIo,
  })

  if (align.kind === 'noop' && existing) {
    return {
      appId: existing.id,
      name: existing.name || packageKey,
      outcome: 'noop',
    }
  }

  if (align.kind === 'ahead' && existing) {
    return {
      appId: existing.id,
      name: existing.name || packageKey,
      outcome: 'ahead',
    }
  }

  if (align.kind === 'diverge' && existing) {
    const oursEdition = peerEditionFromPack({
      files: existing.files || {},
      packageVersion: existing.packageVersion || '1.0.0',
    })
    holdPeerDiverge({
      packageKey,
      peerOrigin: peerOrigin || 'peer',
      peerEdition: align.peerEdition,
      baseDigest: align.baseDigest,
      oursEdition,
      io: editionIo,
    })
    return {
      appId: existing.id,
      name: existing.name || packageKey,
      outcome: 'diverge',
    }
  }

  const install = deps.installOrUpdateFromPackage ?? installOrUpdateFromPackage
  const replaceExisting =
    align.kind === 'fast_forward' || align.kind === 'bootstrap'
  const { app, updated } = await install(pkg, {
    replaceExisting: Boolean(existing) && replaceExisting,
  })
  if (!app?.id) {
    throw new Error(t('library.runStore.bridgeError'))
  }

  recordLocalFeatureEdition({
    packageKey,
    files: app.files || pkg.app.files || {},
    packageVersion: app.packageVersion || pkg.app.packageVersion || '1.0.0',
    force: true,
    io: editionIo,
  })

  if (opts.includeLinkedStorage) {
    await applyLinkedStorage(
      { packJson, packageKey, appId: app.id },
      deps,
    )
  }

  return {
    appId: app.id,
    name: app.name || packageKey,
    outcome:
      align.kind === 'bootstrap'
        ? existing
          ? 'updated'
          : 'installed'
        : updated
          ? 'updated'
          : 'installed',
  }
}
