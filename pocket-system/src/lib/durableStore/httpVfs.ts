import { readChunkedBytes } from './chunkedRead.ts'
import { assertSafeRelPath } from './paths.ts'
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

type Envelope = {
  ok: boolean
  body: Record<string, unknown> & { error?: string }
}

async function rpc(
  method: string,
  body: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const res = await fetch('/__sepzok_data/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, ...body }),
  })
  const env = (await res.json()) as Envelope
  if (!env.ok) throw new Error(env.body?.error || 'sepzok-data rpc failed')
  return env.body || {}
}

export async function probeLocalDataStore(): Promise<boolean> {
  try {
    const res = await fetch('/__sepzok_data/ok')
    if (!res.ok) return false
    const body = (await res.json()) as { ok?: boolean }
    return body.ok === true
  } catch {
    return false
  }
}

export class HttpVfs implements Vfs {
  async readBytes(path: string): Promise<Uint8Array | null> {
    const n = assertSafeRelPath(path)
    return readChunkedBytes(
      () => rpc('stat', { path: n }),
      (offset, max) => rpc('readChunk', { path: n, offset, max }),
      CHUNK,
    )
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    const n = assertSafeRelPath(path)
    await rpc('writeBegin', { path: n })
    for (let offset = 0; offset < bytes.length; offset += CHUNK) {
      await rpc('writeChunk', {
        path: n,
        b64: bytesToB64(bytes.subarray(offset, offset + CHUNK)),
      })
    }
    await rpc('writeEnd', { path: n })
  }

  async delete(path: string): Promise<void> {
    await rpc('delete', { path: assertSafeRelPath(path) })
  }

  async list(dir: string): Promise<string[]> {
    const body = await rpc('list', {
      path: dir ? assertSafeRelPath(dir) : '',
    })
    const names = body.names
    return Array.isArray(names) ? names.map((n) => String(n)) : []
  }

  async mkdir(dir: string): Promise<void> {
    await rpc('mkdir', { path: assertSafeRelPath(dir) })
  }

  async exists(path: string): Promise<boolean> {
    const body = await rpc('exists', { path: assertSafeRelPath(path) })
    return body.exists === true
  }

  async rmrf(dir: string): Promise<void> {
    await rpc('rmrf', { path: assertSafeRelPath(dir) })
  }

  async commitHead(from:string,to:string,expected:string|null):Promise<boolean> {
    return (await rpc('commitHead',{from:assertSafeRelPath(from),to:assertSafeRelPath(to),expected})).committed===true
  }

  async rename(from: string, to: string): Promise<void> {
    await rpc('rename', {
      from: assertSafeRelPath(from),
      to: assertSafeRelPath(to),
    })
  }

  async listAppMetas(appsDir = 'apps'): Promise<Record<string, unknown>[]> {
    const body = await rpc('listAppMetas', {
      path: assertSafeRelPath(appsDir),
    })
    const metas = body.metas
    if (!Array.isArray(metas)) return []
    return metas.filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === 'object' && !Array.isArray(row),
    )
  }
}
