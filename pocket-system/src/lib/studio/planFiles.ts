/** Workspace paths for the blueprint document and per-task plans. */

export const PLAN_SPEC_PATH = 'plan.md'
export const PLAN_RUN_DIR = 'plans'

const RUN_PATH_RE = /^plans\/(\d+)\.md$/

export function planRunPath(edition: number): string {
  const n = Number.isFinite(edition) && edition >= 1 ? Math.floor(edition) : 1
  return `${PLAN_RUN_DIR}/${n}.md`
}

export function isPlanSpecPath(path: string): boolean {
  return cleanPlanPath(path) === PLAN_SPEC_PATH
}

export function isPlanRunPath(path: string): boolean {
  return RUN_PATH_RE.test(cleanPlanPath(path))
}

export function planRunEdition(path: string): number | null {
  const match = cleanPlanPath(path).match(RUN_PATH_RE)
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) && n >= 1 ? n : null
}

/** Spec or a numbered task plan. */
export function isPlanDocPath(path: string | null | undefined): boolean {
  if (!path) return false
  const p = cleanPlanPath(path)
  return isPlanSpecPath(p) || isPlanRunPath(p)
}

/** Mid-turn plan page: emit createPlan after writing a plan doc, not only update_create_plan. */
export function shouldEmitCreatePlanOnToolEnd(
  toolName: string,
  path: string | null | undefined,
  opts?: { force?: boolean },
): boolean {
  if (opts?.force) return true
  if (toolName === 'update_create_plan') return true
  if (toolName === 'write_file' || toolName === 'edit_file') {
    return isPlanDocPath(path)
  }
  return false
}

export function isPlanFileKey(key: string): boolean {
  return isPlanDocPath(key)
}

/** App-file mutation for endCheck / finish nudge. Plan docs do not count. */
export function dirtyPathsMutateApp(
  paths: readonly string[] | null | undefined,
): boolean {
  return Boolean(paths?.some((path) => path && !isPlanDocPath(path)))
}

function cleanPlanPath(path: string): string {
  return path.replace(/^\.?\//, '').replace(/\\/g, '/')
}
