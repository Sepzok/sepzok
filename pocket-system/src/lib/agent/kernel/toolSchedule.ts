/** Fail-closed tool concurrency classifier. Loop hooks this in a later wave. */

export const DEFAULT_MAX_PARALLEL_TOOL_CALLS = 4

export const WRITE_FILE_TOOLS = new Set(['write_file', 'edit_file', 'delete_file'])

export type ToolScheduleCall = {
  name: string
  arguments?: string | Record<string, unknown> | null
}

export type ToolScheduleOptions = {
  studioMode?: string | null
  maxParallelToolCalls?: number
}

function asRecord(args: unknown): Record<string, unknown> {
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    return args as Record<string, unknown>
  }
  if (typeof args === 'string') {
    const text = args.trim()
    if (!text) return {}
    try {
      const parsed: unknown = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return {}
    }
  }
  return {}
}

export function parseToolArgs(
  args: string | Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  return asRecord(args)
}

export function toolPathFromArgs(
  args: string | Record<string, unknown> | null | undefined,
): string | null {
  const rec = asRecord(args)
  for (const key of ['path', 'file', 'filename'] as const) {
    const value = rec[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

export function isReadOnlyName(name: string): boolean {
  if (name.startsWith('list_')) return true
  if (name.startsWith('read_')) return true
  if (name.startsWith('search_')) return true
  return (
    name === 'grep_file' ||
    name === 'summarize_installed_app' ||
    name === 'expand_direction_node'
  )
}

function isAlwaysExclusiveName(name: string): boolean {
  if (name.startsWith('ensure_')) return true
  if (name.endsWith('_build')) return true
  return (
    name === 'set_meta' ||
    name === 'check_preview' ||
    name === 'run_tests' ||
    name === 'finish' ||
    name === 'ask_user' ||
    name === 'interact_preview' ||
    name === 'explore_readonly'
  )
}

function isAppendWrite(args: Record<string, unknown>): boolean {
  return args.append === true || args.append === 'true' || args.append === 1
}

export function isConcurrencySafe(
  name: string,
  args?: string | Record<string, unknown> | null,
  opts?: {
    studioMode?: string | null
    inFlightPaths?: Iterable<string>
  },
): boolean {
  if (!name) return false
  if (isAlwaysExclusiveName(name)) return false
  if (isReadOnlyName(name)) return true
  if (!WRITE_FILE_TOOLS.has(name)) return false

  const rec = asRecord(args)
  const path = toolPathFromArgs(rec)
  if (!path) return false

  const flying = new Set(opts?.inFlightPaths ?? [])
  if (flying.has(path)) return false
  if (isAppendWrite(rec) && flying.has(path)) return false
  return true
}

export function planToolGroups<T extends ToolScheduleCall>(
  calls: readonly T[],
  opts?: ToolScheduleOptions,
): T[][] {
  const max = Math.max(1, opts?.maxParallelToolCalls ?? DEFAULT_MAX_PARALLEL_TOOL_CALLS)
  const groups: T[][] = []
  let current: T[] = []
  let inFlight = new Set<string>()

  const flush = (): void => {
    if (!current.length) return
    groups.push(current)
    current = []
    inFlight = new Set()
  }

  for (const call of calls) {
    const canJoin =
      current.length < max &&
      isConcurrencySafe(call.name, call.arguments, {
        studioMode: opts?.studioMode,
        inFlightPaths: inFlight,
      })
    if (!canJoin) {
      flush()
      const soloSafe = isConcurrencySafe(call.name, call.arguments, {
        studioMode: opts?.studioMode,
        inFlightPaths: inFlight,
      })
      if (!soloSafe) {
        groups.push([call])
        continue
      }
    }
    current.push(call)
    const path = toolPathFromArgs(call.arguments)
    if (path) inFlight.add(path)
    if (current.length >= max) flush()
  }
  flush()
  return groups
}
