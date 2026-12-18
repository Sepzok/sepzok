import type { ConstraintExample, ConstraintPack } from './types.ts'

const extras: ConstraintExample[] = []
const enBodies = new Map<string, string>()

/** Plugin-owned examples. Core packs stay free of those bodies. */
export function registerExtraConstraintExample(
  example: ConstraintExample,
  enBody?: string,
): () => void {
  const idx = extras.findIndex((row) => row.id === example.id)
  if (idx >= 0) extras.splice(idx, 1)
  extras.push(example)
  if (enBody) enBodies.set(example.id, enBody)
  return () => {
    const at = extras.indexOf(example)
    if (at >= 0) extras.splice(at, 1)
    if (enBody && enBodies.get(example.id) === enBody) enBodies.delete(example.id)
  }
}

export function extraExampleEnBody(id: string): string | undefined {
  return enBodies.get(id)
}

export function packWithExtraExamples(pack: ConstraintPack): ConstraintPack {
  const added = extras.filter(
    (row) => !pack.examples.some((example) => example.id === row.id),
  )
  if (!added.length) return pack
  return {
    ...pack,
    examples: [...pack.examples, ...added].sort((a, b) =>
      a.id.localeCompare(b.id),
    ),
  }
}
