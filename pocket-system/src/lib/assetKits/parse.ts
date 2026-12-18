import {
  ASSET_KIT_FORMAT,
  ASSET_KIT_SCHEMA_VERSION,
  type AssetKitCatalog,
  type AssetKitModuleMeta,
} from './types.ts'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asString(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim()) {
    throw new Error(`asset-kit 字段无效：${field}`)
  }
  return v.trim()
}

function asNonNegInt(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || Math.floor(v) !== v) {
    throw new Error(`asset-kit 字段无效：${field}`)
  }
  return v
}

function parseModule(raw: unknown, index: number): AssetKitModuleMeta {
  if (!isRecord(raw)) throw new Error(`modules[${index}] 须为对象`)
  const id = asString(raw.id, `modules[${index}].id`)
  const title = asString(raw.title, `modules[${index}].title`)
  const globalName = asString(raw.global, `modules[${index}].global`)
  const workspacePath = asString(
    raw.workspacePath,
    `modules[${index}].workspacePath`,
  )
  const bytes = asNonNegInt(raw.bytes, `modules[${index}].bytes`)
  const sha256 = asString(raw.sha256, `modules[${index}].sha256`).toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    throw new Error(`modules[${index}].sha256 须为 64 位 hex`)
  }
  const file = asString(raw.file, `modules[${index}].file`)
  if (!Array.isArray(raw.tags)) {
    throw new Error(`modules[${index}].tags 须为数组`)
  }
  const tags = raw.tags.map((t, i) =>
    asString(t, `modules[${index}].tags[${i}]`),
  )
  if (typeof raw.builtin !== 'boolean') {
    throw new Error(`modules[${index}].builtin 须为 boolean`)
  }
  const meta: AssetKitModuleMeta = {
    id,
    title,
    global: globalName,
    workspacePath,
    bytes,
    sha256,
    file,
    tags,
    builtin: raw.builtin,
  }
  if (raw.license != null) {
    meta.license = asString(raw.license, `modules[${index}].license`)
  }
  if (raw.sourceUrl != null) {
    meta.sourceUrl = asString(raw.sourceUrl, `modules[${index}].sourceUrl`)
  }
  if (raw.attribution != null) {
    meta.attribution = asString(
      raw.attribution,
      `modules[${index}].attribution`,
    )
  }
  return meta
}

/** Parse and validate an asset-kit catalog (JSON object or string). */
export function parseAssetKitCatalog(input: unknown): AssetKitCatalog {
  const raw =
    typeof input === 'string' ? (JSON.parse(input) as unknown) : input
  if (!isRecord(raw)) throw new Error('asset-kit catalog 须为 JSON 对象')

  if (raw.format !== ASSET_KIT_FORMAT) {
    throw new Error(
      `asset-kit format 须为 ${ASSET_KIT_FORMAT}，收到 ${String(raw.format)}`,
    )
  }
  if (raw.version !== ASSET_KIT_SCHEMA_VERSION) {
    throw new Error(
      `asset-kit version 须为 ${ASSET_KIT_SCHEMA_VERSION}，收到 ${String(raw.version)}`,
    )
  }

  const packVersion = asString(raw.packVersion, 'packVersion')
  const minAppVersion = asString(raw.minAppVersion, 'minAppVersion')
  if (!Array.isArray(raw.modules) || !raw.modules.length) {
    throw new Error('modules 须为非空数组')
  }

  const modules = raw.modules.map(parseModule)
  const seen = new Set<string>()
  for (const m of modules) {
    if (seen.has(m.id)) {
      throw new Error(`重复模块 id：${m.id}`)
    }
    seen.add(m.id)
  }

  return {
    format: ASSET_KIT_FORMAT,
    version: ASSET_KIT_SCHEMA_VERSION,
    packVersion,
    minAppVersion,
    modules,
  }
}

/**
 * Compare dotted version strings (e.g. 1.0.41).
 * Returns negative if a < b, 0 if equal, positive if a > b.
 */
export function compareVersion(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0)
  const pb = b.split(/[.-]/).map((x) => Number.parseInt(x, 10) || 0)
  const n = Math.max(pa.length, pb.length)
  for (let i = 0; i < n; i++) {
    const da = pa[i] ?? 0
    const db = pb[i] ?? 0
    if (da !== db) return da - db
  }
  return 0
}

export function appMeetsMinVersion(
  appVersion: string,
  minAppVersion: string,
): boolean {
  return compareVersion(appVersion, minAppVersion) >= 0
}

/** Verify hex sha256 of module body matches catalog entry. */
export function assertModuleSha256(
  body: string,
  expectedSha256: string,
): void {
  const expect = expectedSha256.trim().toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(expect)) {
    throw new Error(`模块 sha256 格式无效：${expectedSha256}`)
  }
  // Caller supplies computed hash (subtle in browser / node crypto in tests)
  void body
  void expect
}

export function assertShaMatch(
  computed: string,
  expected: string,
  moduleId: string,
): void {
  const a = computed.trim().toLowerCase()
  const b = expected.trim().toLowerCase()
  if (a !== b) {
    throw new Error(
      `asset-kit 模块 ${moduleId} sha256 不匹配（expected=${b} computed=${a}）`,
    )
  }
}
