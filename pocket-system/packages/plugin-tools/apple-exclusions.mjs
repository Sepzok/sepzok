/**
 * Which plugin Swift files each Apple project leaves out. A channel's xcconfig is read by the
 * project that compiles it: the open project compiles only open rows, the assembly project
 * compiles every row. Each home gets the list for its own project.
 */
import { join } from 'node:path'

/** Swift names (sources and registers) a project compiles, minus the ones this row keeps. */
export function excludedFor(row, universe) {
  const names = new Set(universe.flatMap((channel) => [...channel.sources.map((file) => file.name), channel.registerName]))
  const keep = new Set([...row.sources.map((file) => file.name), row.registerName])
  return [...names].filter((name) => !keep.has(name)).sort()
}

export function keyboardExcludedFor(row, universe) {
  const names = new Set(universe.flatMap((channel) => channel.keyboardSources.map((file) => file.name)))
  const keep = new Set(row.keyboardSources.map((file) => file.name))
  return [...names].filter((name) => !keep.has(name)).sort()
}

/**
 * Where the assembly project reads the open channels' xcconfigs. Kept apart from `channels/`, which
 * holds only assembly channels (that dir is checked against the commercial identity). The pods
 * link is created beside it too, so the copies' pods include resolves the same way.
 */
export function openChannelCopiesDir(assemblyRoot) {
  return join(assemblyRoot, 'generated/apple/ios/open-channels')
}
