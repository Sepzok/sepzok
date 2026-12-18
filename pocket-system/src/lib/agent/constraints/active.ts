import type { Locale } from '../../i18n/types.ts'
import { constraintPackStatusPrefix } from '../localeOverlay.ts'
import { mergeConstraintPacks } from './merge.ts'
import { assertRequiredGatesPresent, parseConstraintPack } from './parse.ts'
import { BUILTIN_REQUIRED_GATE_IDS } from './registry.ts'
import { loadRemoteConstraintPack } from './store.ts'
import type { ConstraintPack } from './types.ts'
import builtinPackJson from './builtin-pack.generated.ts'
import { packWithExtraExamples } from './extraExamples.ts'

let cachedMerged: ConstraintPack | null = null
let cachedRemoteVersion: string | null = null

function loadBuiltinPack(): ConstraintPack {
  return parseConstraintPack(builtinPackJson)
}

/** Builtin baseline shipped with the SPA (always available offline). */
export function getBuiltinConstraintPack(): ConstraintPack {
  return packWithExtraExamples(loadBuiltinPack())
}

/**
 * Active pack = builtin ⊕ cached remote overlay.
 * Does not fetch network; call syncConstraintPackFromCloud separately.
 */
export async function getActiveConstraintPack(): Promise<ConstraintPack> {
  const builtin = loadBuiltinPack()
  const remote = await loadRemoteConstraintPack()
  const remoteVersion = remote?.pack.packVersion ?? null
  if (
    cachedMerged &&
    cachedRemoteVersion === remoteVersion
  ) {
    return packWithExtraExamples(cachedMerged)
  }
  const merged = mergeConstraintPacks(builtin, remote?.pack ?? null)
  assertRequiredGatesPresent(merged, BUILTIN_REQUIRED_GATE_IDS)
  cachedMerged = merged
  cachedRemoteVersion = remoteVersion
  return packWithExtraExamples(merged)
}

/** Test / Studio hook: drop in-memory merge cache. */
export function resetActiveConstraintPackCache(): void {
  cachedMerged = null
  cachedRemoteVersion = null
}

export function formatConstraintPackStatus(
  pack: ConstraintPack,
  locale: Locale = 'zh-CN',
): string {
  return [
    `${constraintPackStatusPrefix(locale)} packVersion=${pack.packVersion}`,
    `minAppVersion=${pack.minAppVersion}`,
    `constraints=${pack.constraints.length}`,
    `workflows=${pack.workflows.length}`,
    `examples=${pack.examples.length}`,
  ].join(' · ')
}
