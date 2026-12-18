/**
 * Persistent remake blueprint for a light app (library “应用蓝图”).
 * Host-owned PocketApp field — not a workspace file.
 */

import type { AppIcon, PocketApp } from '../../types.ts'
import type { CreatePlan } from './createPlan.ts'
import { clipDocumentTitle } from '../agent/tools/firstWriteReveal.ts'
import { createPlanFeatureItems, sanitizeCreatePlanText } from './createPlan.ts'

export const APP_SPEC_MAX_CHARS = 3000
const MAX_PURPOSE = 240
const MAX_USAGE = 400
const MAX_DATA = 400
const MAX_FEATURE = 80
const MAX_FEATURES = 12
const MAX_OUT_OF_SCOPE = 8

const FORBIDDEN_SPEC_RE =
  /\b(?:write_file|edit_file|delete_file|check_preview|update_create_plan|update_app_spec|set_meta|index\.html|main\.js|styles\.css)\b/i

export type AppSpec = {
  name?: string
  purpose?: string
  features?: string[]
  usage?: string
  data?: string
  outOfScope?: string[]
  icon?: AppIcon
}

export type AppSpecPatch = {
  name?: string
  purpose?: string
  features?: string[]
  usage?: string
  data?: string
  outOfScope?: string[]
  icon?: AppIcon | null
}

function clip(text: string, max: number): string {
  const s = text.trim()
  if (s.length <= max) return s
  return s.slice(0, max).trim()
}

function sanitizeSpecLine(raw: string, max: number | 'title'): string {
  const cleaned = sanitizeCreatePlanText(raw).replace(FORBIDDEN_SPEC_RE, ' ').replace(/\s+/g, ' ').trim()
  return max === 'title' ? clipDocumentTitle(cleaned) : clip(cleaned, max)
}

function sanitizeLines(raw: unknown, maxEach: number, maxCount: number): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const row of raw) {
    if (typeof row !== 'string') continue
    const next = sanitizeSpecLine(row, maxEach)
    if (!next || seen.has(next)) continue
    seen.add(next)
    out.push(next)
    if (out.length >= maxCount) break
  }
  return out
}

export function parseAppSpec(raw: unknown): AppSpec | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const rec = raw as Record<string, unknown>
  const name =
    typeof rec.name === 'string' ? sanitizeSpecLine(rec.name, 'title') : undefined
  const purpose =
    typeof rec.purpose === 'string'
      ? sanitizeSpecLine(rec.purpose, MAX_PURPOSE)
      : undefined
  const usage =
    typeof rec.usage === 'string' ? sanitizeSpecLine(rec.usage, MAX_USAGE) : undefined
  const data =
    typeof rec.data === 'string' ? sanitizeSpecLine(rec.data, MAX_DATA) : undefined
  const features = sanitizeLines(rec.features, MAX_FEATURE, MAX_FEATURES)
  const outOfScope = sanitizeLines(rec.outOfScope, MAX_FEATURE, MAX_OUT_OF_SCOPE)
  let icon: AppIcon | undefined
  if (rec.icon && typeof rec.icon === 'object' && !Array.isArray(rec.icon)) {
    const id = String((rec.icon as { id?: unknown }).id || '').trim()
    if (id) icon = { kind: 'catalog', id }
  }
  const spec: AppSpec = {
    ...(name ? { name } : {}),
    ...(purpose ? { purpose } : {}),
    ...(features.length ? { features } : {}),
    ...(usage ? { usage } : {}),
    ...(data ? { data } : {}),
    ...(outOfScope.length ? { outOfScope } : {}),
    ...(icon ? { icon } : {}),
  }
  return Object.keys(spec).length ? spec : undefined
}

export function appSpecHasBody(spec: AppSpec | null | undefined): boolean {
  return Boolean(
    spec?.purpose?.trim() ||
      spec?.features?.length ||
      spec?.outOfScope?.length ||
      spec?.name?.trim(),
  )
}

export function formatAppSpecText(spec: AppSpec | null | undefined): string | undefined {
  if (!spec) return undefined
  const lines: string[] = []
  if (spec.name) lines.push(spec.name)
  if (spec.purpose) lines.push(spec.purpose)
  if (spec.features?.length) lines.push(spec.features.join('\n'))
  if (spec.usage) lines.push(spec.usage)
  if (spec.data) lines.push(spec.data)
  if (spec.outOfScope?.length) {
    lines.push(`这一版先不做：${spec.outOfScope.join('、')}`)
  }
  const text = lines.filter(Boolean).join('\n').trim()
  if (!text) return undefined
  return text.length > APP_SPEC_MAX_CHARS ? text.slice(0, APP_SPEC_MAX_CHARS).trim() : text
}

export function appSpecLooksLikeSourceDump(text: string): boolean {
  return FORBIDDEN_SPEC_RE.test(text) || /```/.test(text)
}

export function appSpecPatchLooksLikeSourceDump(patch: AppSpecPatch): boolean {
  const parts: string[] = []
  for (const key of ['name', 'purpose', 'usage', 'data'] as const) {
    const value = patch[key]
    if (typeof value === 'string' && value.trim()) parts.push(value)
  }
  for (const list of [patch.features, patch.outOfScope]) {
    if (!list) continue
    for (const row of list) {
      if (row.trim()) parts.push(row)
    }
  }
  return parts.some((row) => appSpecLooksLikeSourceDump(row))
}

export function applyAppSpecPatch(
  current: AppSpec | null | undefined,
  patch: AppSpecPatch,
): AppSpec | undefined {
  const features =
    patch.features !== undefined
      ? sanitizeLines(patch.features, MAX_FEATURE, MAX_FEATURES)
      : current?.features
  const outOfScope =
    patch.outOfScope !== undefined
      ? sanitizeLines(patch.outOfScope, MAX_FEATURE, MAX_OUT_OF_SCOPE)
      : current?.outOfScope
  const icon =
    patch.icon === null
      ? undefined
      : patch.icon !== undefined
        ? patch.icon
        : current?.icon
  return parseAppSpec({
    name: patch.name !== undefined ? patch.name : current?.name,
    purpose:
      patch.purpose !== undefined
        ? sanitizeSpecLine(patch.purpose, MAX_PURPOSE)
        : current?.purpose,
    usage:
      patch.usage !== undefined
        ? sanitizeSpecLine(patch.usage, MAX_USAGE)
        : current?.usage,
    data:
      patch.data !== undefined ? sanitizeSpecLine(patch.data, MAX_DATA) : current?.data,
    features,
    outOfScope,
    icon,
  })
}

export function mergeAppSpecFromRun(input: {
  current?: AppSpec | null
  plan?: CreatePlan | null
  name?: string
  icon?: AppIcon | null
}): AppSpec | undefined {
  const features = createPlanFeatureItems(input.plan)
  const done = features
    .filter((row) => row.status === 'done' && row.label.trim())
    .map((row) => row.label)
  const skippedOpen = features
    .filter((row) => row.status === 'dropped' && row.label.trim())
    .map((row) => row.label)
  const outOfScope = [
    ...(input.plan?.outOfScope || []),
    ...skippedOpen,
  ]
  return applyAppSpecPatch(input.current, {
    name: input.plan?.name || input.name || input.current?.name,
    purpose: input.current?.purpose || input.plan?.goal,
    features: done.length ? done : input.current?.features,
    usage: input.current?.usage,
    data: input.current?.data,
    outOfScope: outOfScope.length ? outOfScope : input.current?.outOfScope,
    icon: input.plan?.icon || input.icon || input.current?.icon || null,
  })
}

export function stampAppSpecOnApp<T extends PocketApp>(
  app: T,
  spec: AppSpec | undefined,
): T {
  if (!spec) return app
  return { ...app, appSpec: spec }
}
