// Test helper: read a stylesheet that may be an @import bundle (e.g.
// styles/host-chrome.css). Returns the file with its local @import parts
// inlined in import order — the same CSS the runtime loads. Content-based
// test assertions keep working against the bundle, not just the stub main file.
import { readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '../../..')

export function readStyleBundle(path: string | URL, encoding: BufferEncoding = 'utf8'): string {
  const file =
    typeof path === 'string' ? (isAbsolute(path) ? path : join(REPO_ROOT, path)) : fileURLToPath(path)
  const source = readFileSync(file, encoding)
  return source.replace(/^@import '\.\/([^']+)';\n/gm, (_match, rel: string) =>
    readStyleBundle(resolve(dirname(file), rel), encoding),
  )
}
