import { sha256HexText as sha256Hex } from '../../bytes.ts'
import {
  CloudApiError,
  CloudNotConfiguredError,
  getCloudApiBase,
  requireCloud,
} from '../../cloud/index.ts'
import { ensureOfficialLegalAccepted } from '../../legal/reconsent.ts'
import { t } from '../../i18n/runtime.ts'
import {
  appMeetsMinVersion,
  assertRequiredGatesPresent,
  parseConstraintPack,
} from './parse.ts'
import { BUILTIN_REQUIRED_GATE_IDS } from './registry.ts'
import { resetActiveConstraintPackCache } from './active.ts'
import { saveRemoteConstraintPack } from './store.ts'
import type { ConstraintPack, ConstraintPackCatalogMeta } from './types.ts'

export async function fetchConstraintPackMeta(): Promise<ConstraintPackCatalogMeta> {
  await ensureOfficialLegalAccepted('agent_constraints')
  requireCloud('agent_constraints')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/agent-constraints`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'agent-constraints' }),
      0,
      'network',
    )
  }
  const data = (await res.json()) as { pack?: ConstraintPackCatalogMeta }
  if (!res.ok || !data.pack) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  return data.pack
}

export async function downloadConstraintPack(): Promise<{
  raw: string
  sha256: string
}> {
  await ensureOfficialLegalAccepted('agent_constraints')
  requireCloud('agent_constraints')
  const base = getCloudApiBase()!
  let res: Response
  try {
    res = await fetch(`${base}/v1/agent-constraints/package`)
  } catch {
    throw new CloudApiError(
      t('errors.cloud.downloadOfficialFailed', { id: 'agent-constraints' }),
      0,
      'network',
    )
  }
  const raw = await res.text()
  if (!res.ok) {
    throw new CloudApiError(
      t('errors.cloud.downloadHttpFailed', { status: res.status }),
      res.status,
    )
  }
  const headerSha = (res.headers.get('x-pocket-package-sha256') || '').toLowerCase()
  const computed = (await sha256Hex(raw)).toLowerCase()
  if (headerSha && headerSha !== computed) {
    throw new Error(
      `Agent 约束包 sha256 不匹配（header=${headerSha} computed=${computed}）`,
    )
  }
  return { raw, sha256: headerSha || computed }
}

export type SyncConstraintPackResult =
  | { ok: true; pack: ConstraintPack; sha256: string }
  | { ok: false; error: string; code: 'cloud_unavailable' | 'version' | 'gates' | 'other' }

/**
 * Pull remote pack, verify sha256, persist to IndexedDB.
 * Fail-closed: cloud missing → explicit error (caller may keep builtin).
 */
export async function syncConstraintPackFromCloud(options?: {
  appVersion?: string
}): Promise<SyncConstraintPackResult> {
  try {
    const { raw, sha256 } = await downloadConstraintPack()
    const pack = parseConstraintPack(raw)
    const appVersion = options?.appVersion?.trim()
    if (appVersion && !appMeetsMinVersion(appVersion, pack.minAppVersion)) {
      return {
        ok: false,
        code: 'version',
        error: `应用版本 ${appVersion} 低于约束包要求 ${pack.minAppVersion}，请升级应用`,
      }
    }
    try {
      assertRequiredGatesPresent(pack, BUILTIN_REQUIRED_GATE_IDS)
    } catch (err) {
      return {
        ok: false,
        code: 'gates',
        error: err instanceof Error ? err.message : String(err),
      }
    }
    const saved = await saveRemoteConstraintPack(raw, sha256)
    resetActiveConstraintPackCache()
    return { ok: true, pack: saved, sha256 }
  } catch (err) {
    if (err instanceof CloudNotConfiguredError) {
      return {
        ok: false,
        code: 'cloud_unavailable',
        error: err.message || '云未配置，仅使用内置约束包',
      }
    }
    return {
      ok: false,
      code: 'other',
      error: err instanceof Error ? err.message : String(err),
    }
  }
}
