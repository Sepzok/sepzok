import { assertSafeRelPath, joinRel, parentRel } from './paths.ts'

export interface Vfs {
  /** Transaction-only. Keep immutable encoded backup parts until read or commit. */
  writeBackupPart?(path: string, base64: string): void
  writeSlice?(path: string, slice: Blob, hash: string): void
  commitHead?(from:string,to:string,expected:string|null):Promise<boolean>
  readBytes(path: string): Promise<Uint8Array | null>
  writeBytes(path: string, bytes: Uint8Array): Promise<void>
  delete(path: string): Promise<void>
  list(dir: string): Promise<string[]>
  mkdir(dir: string): Promise<void>
  exists(path: string): Promise<boolean>
  rmrf(dir: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  /**
   * Optional one-shot catalog read under appsDir (default `apps`).
   * Returns raw meta objects with files/messages/restorePoint already stripped.
   */
  listAppMetas?(appsDir?: string): Promise<Record<string, unknown>[]>
}

const textEnc = new TextEncoder()
const textDec = new TextDecoder()

export async function readText(vfs: Vfs, path: string): Promise<string | null> {
  const bytes = await vfs.readBytes(path)
  if (!bytes) return null
  return textDec.decode(bytes)
}

export async function writeText(vfs: Vfs, path: string, text: string): Promise<void> {
  await writeBytesAtomic(vfs, path, textEnc.encode(text))
}

export async function readJson<T>(vfs: Vfs, path: string): Promise<T | null> {
  const text = await readText(vfs, path)
  if (text == null) return null
  const trimmed = text.trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed) as T
  } catch {
    return null
  }
}

let atomicWriteSeq = 0
const ATOMIC_TMP_SUFFIX = /\.(\d+-[0-9a-f]+)\.tmp$/i

function atomicWriteToken(): string {
  atomicWriteSeq += 1
  const hex =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : (atomicWriteSeq * 0x9e3779b9).toString(16).slice(0, 8)
  return `${atomicWriteSeq}-${hex}`
}

/** Recover dest from a unique atomic tmp path, or null if it is not one. */
export function destPathFromAtomicTmp(path: string): string | null {
  const n = String(path || '')
  if (!ATOMIC_TMP_SUFFIX.test(n)) return null
  return n.replace(ATOMIC_TMP_SUFFIX, '')
}

/** Write via a unique sibling tmp then rename, so concurrent dests do not share a write session. */
export async function writeBytesAtomic(
  vfs: Vfs,
  path: string,
  bytes: Uint8Array,
): Promise<void> {
  const dest = assertSafeRelPath(path)
  const tmp = assertSafeRelPath(`${dest}.${atomicWriteToken()}.tmp`)
  const parent = parentRel(dest)
  if (parent) await vfs.mkdir(parent)
  await vfs.writeBytes(tmp, bytes)
  // Rename over dest. Deleting dest first leaves a gap where loadIndex
  // treats a missing catalog as { apps: [] } and the next save keeps one app.
  await vfs.rename(tmp, dest)
}

export async function writeJsonAtomic(
  vfs: Vfs,
  path: string,
  value: unknown,
): Promise<void> {
  await writeBytesAtomic(vfs, path, textEnc.encode(`${JSON.stringify(value)}\n`))
}

export async function ensureDir(vfs: Vfs, dir: string): Promise<void> {
  const n = assertSafeRelPath(dir)
  const parts = n.split('/')
  let cur = ''
  for (const part of parts) {
    cur = cur ? joinRel(cur, part) : part
    await vfs.mkdir(cur)
  }
}
