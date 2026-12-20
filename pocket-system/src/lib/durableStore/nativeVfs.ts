import { readChunkedBytes } from './chunkedRead.ts'
import { assertSafeRelPath } from './paths.ts'
import { nativeDataStoreRpc } from './nativeRpc.ts'
import type { Vfs } from './vfs.ts'

const CHUNK = 180_000

function bytesToB64(bytes: Uint8Array): string {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(bin)
}

export class NativeVfs implements Vfs {
  async readBytes(path: string): Promise<Uint8Array | null> {
    const n = assertSafeRelPath(path)
    return readChunkedBytes(
      async () => {
        const body = nativeDataStoreRpc('stat', { path: n }).body
        return { missing: body.missing, isDir: body.isDir, size: body.size }
      },
      async (offset, max) => {
        const part = nativeDataStoreRpc('readChunk', { path: n, offset, max })
        return { b64: part.body.b64, eof: part.body.eof }
      },
      CHUNK,
    )
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    const n = assertSafeRelPath(path)
    nativeDataStoreRpc('writeBegin', { path: n })
    for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      const slice = bytes.subarray(offset, offset + CHUNK)
      nativeDataStoreRpc('writeChunk', {
        path: n,
        b64: bytesToB64(slice),
      })
    }
    nativeDataStoreRpc('writeEnd', { path: n })
  }

  async delete(path: string): Promise<void> {
    nativeDataStoreRpc('delete', { path: assertSafeRelPath(path) })
  }

  async list(dir: string): Promise<string[]> {
    const body = nativeDataStoreRpc('list', { path: assertSafeRelPath(dir) }).body
    const names = body.names
    return Array.isArray(names) ? names.map((n) => String(n)) : []
  }

  async mkdir(dir: string): Promise<void> {
    nativeDataStoreRpc('mkdir', { path: assertSafeRelPath(dir) })
  }

  async exists(path: string): Promise<boolean> {
    const body = nativeDataStoreRpc('exists', { path: assertSafeRelPath(path) })
      .body
    return body.exists === true
  }

  async rmrf(dir: string): Promise<void> {
    nativeDataStoreRpc('rmrf', { path: assertSafeRelPath(dir) })
  }

  async commitHead(from:string,to:string,expected:string|null):Promise<boolean> {
    return nativeDataStoreRpc('commitHead',{from:assertSafeRelPath(from),to:assertSafeRelPath(to),expected}).body.committed===true
  }

  async rename(from: string, to: string): Promise<void> {
    nativeDataStoreRpc('rename', {
      from: assertSafeRelPath(from),
      to: assertSafeRelPath(to),
    })
  }

  async listAppMetas(appsDir = 'apps'): Promise<Record<string, unknown>[]> {
    const body = nativeDataStoreRpc('listAppMetas', {
      path: assertSafeRelPath(appsDir),
    }).body
    const metas = body.metas
    if (!Array.isArray(metas)) return []
    return metas.filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === 'object' && !Array.isArray(row),
    )
  }
}
