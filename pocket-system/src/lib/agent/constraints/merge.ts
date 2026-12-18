import { compareVersion } from './parse.ts'
import type {
  ConstraintEntry,
  ConstraintExample,
  ConstraintPack,
  ConstraintWorkflow,
} from './types.ts'

/** Overlay remote pack L2 bodies onto builtin; L0 hard entries keep builtin enforcement. */
export function mergeConstraintPacks(
  builtin: ConstraintPack,
  remote: ConstraintPack | null,
): ConstraintPack {
  if (!remote) return builtin
  if (compareVersion(remote.packVersion, builtin.packVersion) < 0) {
    return builtin
  }

  const constraintMap = new Map<string, ConstraintEntry>()
  for (const c of builtin.constraints) constraintMap.set(c.id, { ...c })
  for (const c of remote.constraints) {
    const prev = constraintMap.get(c.id)
    if (prev?.layer === 'hard') {
      // Never let remote change hard enforcement / layer
      constraintMap.set(c.id, {
        ...prev,
        summary: c.summary || prev.summary,
        body: c.body ?? prev.body,
        tests: prev.tests,
      })
    } else {
      constraintMap.set(c.id, { ...c })
    }
  }

  // Cached guides may describe a larger asset catalog than this edition.
  // Keep its own asset guidance while accepting unrelated updates.
  const exampleMap = new Map<string, ConstraintExample>()
  for (const e of builtin.examples) exampleMap.set(e.id, e)
  let differentAssetCatalog = false
  for (const e of remote.examples) {
    if (/^webgl-/.test(e.id) && (!exampleMap.has(e.id) || e.id === 'webgl-sfx-kit')) {
      differentAssetCatalog = true
      continue
    }
    exampleMap.set(e.id, e)
  }

  const workflowMap = new Map<string, ConstraintWorkflow>()
  for (const w of builtin.workflows) workflowMap.set(w.id, w)
  for (const w of remote.workflows) {
    if (differentAssetCatalog && /(?:cc0-|webgl-|sfx-hi)/i.test(w.body)) continue
    workflowMap.set(w.id, w)
  }

  return {
    format: builtin.format,
    version: builtin.version,
    packVersion: remote.packVersion,
    minAppVersion: remote.minAppVersion || builtin.minAppVersion,
    requiredGateIds: [...new Set([...builtin.requiredGateIds, ...remote.requiredGateIds])],
    constraints: [...constraintMap.values()],
    workflows: [...workflowMap.values()],
    examples: [...exampleMap.values()],
    guideTails: {
      light: remote.guideTails.light || builtin.guideTails.light,
      heavy: remote.guideTails.heavy || builtin.guideTails.heavy,
    },
  }
}

export function listWorkflows(pack: ConstraintPack): ConstraintWorkflow[] {
  return pack.workflows
}

export function readWorkflow(
  pack: ConstraintPack,
  id: string,
): ConstraintWorkflow {
  const key = id.trim()
  const hit = pack.workflows.find((w) => w.id === key)
  if (!hit) {
    const known = pack.workflows.map((w) => w.id).join(', ')
    throw new Error(`未知 workflow：${id}。可用：${known}`)
  }
  return hit
}

export function findExample(
  pack: ConstraintPack,
  id: string,
): ConstraintExample | undefined {
  const key = id.trim().replace(/\.js$/i, '')
  return pack.examples.find((e) => e.id === key)
}
