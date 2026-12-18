import {
  CONSTRAINT_PACK_FORMAT,
  CONSTRAINT_PACK_SCHEMA_VERSION,
  type ConstraintEntry,
  type ConstraintExample,
  type ConstraintGuideTails,
  type ConstraintPack,
  type ConstraintWorkflow,
} from './types.ts'

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asString(v: unknown, field: string): string {
  if (typeof v !== 'string' || !v.trim()) {
    throw new Error(`约束包字段无效：${field}`)
  }
  return v.trim()
}

function parseEntry(raw: unknown, index: number): ConstraintEntry {
  if (!isRecord(raw)) throw new Error(`constraints[${index}] 须为对象`)
  const id = asString(raw.id, `constraints[${index}].id`)
  const layer = asString(raw.layer, `constraints[${index}].layer`)
  const category = asString(raw.category, `constraints[${index}].category`)
  const summary = asString(raw.summary, `constraints[${index}].summary`)
  const enforcement = asString(
    raw.enforcement,
    `constraints[${index}].enforcement`,
  )
  if (
    layer !== 'hard' &&
    layer !== 'soft' &&
    layer !== 'index' &&
    layer !== 'guide'
  ) {
    throw new Error(`constraints[${index}].layer 非法：${layer}`)
  }
  const tests = Array.isArray(raw.tests)
    ? raw.tests.filter((t): t is string => typeof t === 'string')
    : undefined
  const body = typeof raw.body === 'string' ? raw.body : undefined
  return {
    id,
    layer,
    category: category as ConstraintEntry['category'],
    summary,
    enforcement,
    ...(body !== undefined ? { body } : {}),
    ...(tests?.length ? { tests } : {}),
  }
}

function parseWorkflow(raw: unknown, index: number): ConstraintWorkflow {
  if (!isRecord(raw)) throw new Error(`workflows[${index}] 须为对象`)
  return {
    id: asString(raw.id, `workflows[${index}].id`),
    title: asString(raw.title, `workflows[${index}].title`),
    body: asString(raw.body, `workflows[${index}].body`),
  }
}

function parseExample(raw: unknown, index: number): ConstraintExample {
  if (!isRecord(raw)) throw new Error(`examples[${index}] 须为对象`)
  return {
    id: asString(raw.id, `examples[${index}].id`),
    title: asString(raw.title, `examples[${index}].title`),
    description: asString(raw.description, `examples[${index}].description`),
    body: asString(raw.body, `examples[${index}].body`),
    ...(raw.heavy === true ? { heavy: true } : {}),
  }
}

function parseGuideTails(raw: unknown): ConstraintGuideTails {
  if (!isRecord(raw)) throw new Error('guideTails 须为对象')
  return {
    light: asString(raw.light, 'guideTails.light'),
    heavy: asString(raw.heavy, 'guideTails.heavy'),
  }
}

/** Parse and validate a constraint pack (JSON object or string). */
export function parseConstraintPack(input: unknown): ConstraintPack {
  const raw =
    typeof input === 'string'
      ? (JSON.parse(input) as unknown)
      : input
  if (!isRecord(raw)) throw new Error('约束包须为 JSON 对象')

  if (raw.format !== CONSTRAINT_PACK_FORMAT) {
    throw new Error(
      `约束包 format 须为 ${CONSTRAINT_PACK_FORMAT}，收到 ${String(raw.format)}`,
    )
  }
  if (raw.version !== CONSTRAINT_PACK_SCHEMA_VERSION) {
    throw new Error(
      `约束包 version 须为 ${CONSTRAINT_PACK_SCHEMA_VERSION}，收到 ${String(raw.version)}`,
    )
  }

  const packVersion = asString(raw.packVersion, 'packVersion')
  const minAppVersion = asString(raw.minAppVersion, 'minAppVersion')
  if (!Array.isArray(raw.requiredGateIds) || !raw.requiredGateIds.length) {
    throw new Error('requiredGateIds 须为非空数组')
  }
  const requiredGateIds = raw.requiredGateIds.map((g, i) =>
    asString(g, `requiredGateIds[${i}]`),
  )
  if (!Array.isArray(raw.constraints)) {
    throw new Error('constraints 须为数组')
  }
  if (!Array.isArray(raw.workflows)) {
    throw new Error('workflows 须为数组')
  }
  if (!Array.isArray(raw.examples)) {
    throw new Error('examples 须为数组')
  }

  return {
    format: CONSTRAINT_PACK_FORMAT,
    version: CONSTRAINT_PACK_SCHEMA_VERSION,
    packVersion,
    minAppVersion,
    requiredGateIds,
    constraints: raw.constraints.map(parseEntry),
    workflows: raw.workflows.map(parseWorkflow),
    examples: raw.examples.map(parseExample),
    guideTails: parseGuideTails(raw.guideTails),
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

/** True when installed app version satisfies pack.minAppVersion. */
export function appMeetsMinVersion(
  appVersion: string,
  minAppVersion: string,
): boolean {
  return compareVersion(appVersion, minAppVersion) >= 0
}

/** Ensure pack.requiredGateIds ⊆ locally known hard gates. */
export function assertRequiredGatesPresent(
  pack: ConstraintPack,
  localGateIds: readonly string[],
): void {
  const local = new Set(localGateIds)
  const missing = pack.requiredGateIds.filter((id) => !local.has(id))
  if (missing.length) {
    throw new Error(
      `约束包要求的硬门禁本机未实现：${missing.join(', ')}（请升级应用）`,
    )
  }
}
