import type { Vfs } from './vfs.ts'
import { DurableTree } from './tree.ts'
import {
  DEFAULT_EMPTY_APP_HINT,
  buildEmptyApp,
  normalizeCreateAppName,
} from './emptyApp.ts'

export type CreateAppCliArgs =
  | { ok: true; name: string }
  | { ok: false; error: string }

export function parseCreateAppCliArgs(argv: string[]): CreateAppCliArgs {
  let name: string | undefined
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--id' || arg.startsWith('--id=')) {
      return { ok: false, error: '不要传入 --id，由 Sepzok 分配' }
    }
    if (arg === '--name') {
      name = argv[i + 1]
      i += 1
      continue
    }
    if (arg.startsWith('--name=')) {
      name = arg.slice('--name='.length)
      continue
    }
    if (arg.startsWith('-')) {
      return { ok: false, error: `不支持参数 ${arg}` }
    }
    return { ok: false, error: `不支持参数 ${arg}` }
  }
  if (name == null) return { ok: false, error: '请用 --name 指定应用名称' }
  try {
    return { ok: true, name: normalizeCreateAppName(name) }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function createEmptyAppOnDisk(
  vfs: Vfs,
  opts: { name: string; hint?: string; now?: number },
): Promise<{ id: string; name: string; filesRel: string }> {
  const tree = new DurableTree(vfs)
  // Resolve before building: the starter page embeds the name.
  const name = await tree.resolveUniqueAppName(normalizeCreateAppName(opts.name))
  const app = buildEmptyApp({
    name,
    hint: opts.hint ?? DEFAULT_EMPTY_APP_HINT,
    now: opts.now,
  })
  const stored = await tree.putApp(app)
  return { id: stored.id, name: stored.name, filesRel: `apps/${app.id}/files` }
}
