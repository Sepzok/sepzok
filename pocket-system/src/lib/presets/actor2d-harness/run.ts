/**
 * Fixture-driven actor2d acceptance. Cases declare their own names.
 * This runner must not assert on fixed motion / param / bone ids.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPose, type Actor2dPoseApi } from './loadPose.ts'

const here = dirname(fileURLToPath(import.meta.url))

export type ExpectOp = {
  eq?: number | string | boolean | null
  approx?: number
  eps?: number
  notZero?: boolean
  between?: [number, number]
  gt?: number
  lt?: number
}

export type FixtureExpect = {
  path?: string
  clipContains?: {
    part: string
    point: [number, number]
    inside: boolean
  }
} & ExpectOp

export type FixtureCase = {
  id: string
  evaluate?: Record<string, unknown>
  expect: FixtureExpect[]
}

export type Actor2dFixture = {
  id: string
  bundle: Record<string, unknown>
  cases: FixtureCase[]
}

export type CaseResult = {
  fixtureId: string
  caseId: string
  ok: boolean
  errors: string[]
}

function getPath(root: unknown, path: string): unknown {
  const parts = path.split('.').filter(Boolean)
  let cur: unknown = root
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

function checkOp(actual: unknown, op: ExpectOp, label: string): string | null {
  if (op.eq !== undefined) {
    if (actual !== op.eq) return `${label}: 期望 ${String(op.eq)}，得到 ${String(actual)}`
  }
  if (op.approx !== undefined) {
    const eps = op.eps != null ? op.eps : 1e-3
    const n = Number(actual)
    if (!Number.isFinite(n) || Math.abs(n - op.approx) > eps) {
      return `${label}: 期望约 ${op.approx}±${eps}，得到 ${String(actual)}`
    }
  }
  if (op.notZero) {
    const n = Number(actual)
    if (!Number.isFinite(n) || Math.abs(n) <= 1e-8) {
      return `${label}: 期望非零，得到 ${String(actual)}`
    }
  }
  if (op.between) {
    const n = Number(actual)
    if (!Number.isFinite(n) || n < op.between[0] || n > op.between[1]) {
      return `${label}: 期望在 [${op.between[0]}, ${op.between[1]}]，得到 ${String(actual)}`
    }
  }
  if (op.gt !== undefined) {
    const n = Number(actual)
    if (!Number.isFinite(n) || n <= op.gt) {
      return `${label}: 期望 > ${op.gt}，得到 ${String(actual)}`
    }
  }
  if (op.lt !== undefined) {
    const n = Number(actual)
    if (!Number.isFinite(n) || n >= op.lt) {
      return `${label}: 期望 < ${op.lt}，得到 ${String(actual)}`
    }
  }
  return null
}

export function runCase(
  pose: Actor2dPoseApi,
  fixture: Actor2dFixture,
  spec: FixtureCase,
): CaseResult {
  const errors: string[] = []
  const evaluated = pose.evaluate(fixture.bundle, spec.evaluate || {})
  for (const exp of spec.expect || []) {
    if (exp.clipContains) {
      const got = pose.clipContains(
        fixture.bundle,
        evaluated,
        exp.clipContains.part,
        exp.clipContains.point,
      )
      if (got !== exp.clipContains.inside) {
        errors.push(
          `clipContains ${exp.clipContains.part}: 期望 inside=${String(exp.clipContains.inside)}，得到 ${String(got)}`,
        )
      }
      continue
    }
    if (!exp.path) {
      errors.push('expect 缺少 path')
      continue
    }
    const actual = getPath(evaluated, exp.path)
    const err = checkOp(actual, exp, exp.path)
    if (err) errors.push(err)
  }
  return {
    fixtureId: fixture.id,
    caseId: spec.id,
    ok: errors.length === 0,
    errors,
  }
}

export function loadFixtures(dir = join(here, 'fixtures')): Actor2dFixture[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8')) as Actor2dFixture
      if (!raw.id) raw.id = name.replace(/\.json$/, '')
      if (!Array.isArray(raw.cases)) raw.cases = []
      return raw
    })
}

export function runFixtures(fixtures?: Actor2dFixture[]): CaseResult[] {
  const pose = loadPose()
  const list = fixtures || loadFixtures()
  const out: CaseResult[] = []
  for (const fixture of list) {
    pose.validateBundle(fixture.bundle)
    for (const spec of fixture.cases) {
      out.push(runCase(pose, fixture, spec))
    }
  }
  return out
}
