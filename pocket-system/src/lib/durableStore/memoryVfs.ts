import { assertSafeRelPath, joinRel, parentRel } from './paths.ts'
import type { Vfs } from './vfs.ts'

function dirOf(path: string): string {
  const p = parentRel(path)
  return p || ''
}

/** In-memory VFS for tests and Node. */
export class MemoryVfs implements Vfs {
  private files = new Map<string, Uint8Array>()
  private dirs = new Set<string>([''])

  async readBytes(path: string): Promise<Uint8Array | null> {
    const n = assertSafeRelPath(path)
    const hit = this.files.get(n)
    return hit ? new Uint8Array(hit) : null
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    const n = assertSafeRelPath(path)
    let dir = dirOf(n)
    while (dir) {
      this.dirs.add(dir)
      dir = dirOf(dir)
    }
    this.dirs.add('')
    this.files.set(n, new Uint8Array(bytes))
  }

  async delete(path: string): Promise<void> {
    const n = assertSafeRelPath(path)
    this.files.delete(n)
  }

  async list(dir: string): Promise<string[]> {
    const n = dir ? assertSafeRelPath(dir) : ''
    const prefix = n ? `${n}/` : ''
    const names = new Set<string>()
    for (const file of this.files.keys()) {
      if (n && !file.startsWith(prefix)) continue
      if (!n && file.includes('/') && !file.startsWith(prefix)) {
        /* top-level file or dir */
      }
      const rest = n ? file.slice(prefix.length) : file
      if (!rest) continue
      names.add(rest.split('/')[0]!)
    }
    for (const d of this.dirs) {
      if (!d) continue
      if (n && d !== n && !d.startsWith(prefix)) continue
      const rest = n ? d.slice(prefix.length) : d
      if (!rest || rest.includes('/')) continue
      names.add(rest)
    }
    return [...names].sort()
  }

  async mkdir(dir: string): Promise<void> {
    const n = assertSafeRelPath(dir)
    this.dirs.add(n)
    let p = parentRel(n)
    while (p) {
      this.dirs.add(p)
      p = parentRel(p)
    }
  }

  async exists(path: string): Promise<boolean> {
    const n = assertSafeRelPath(path)
    return this.files.has(n) || this.dirs.has(n)
  }

  async rmrf(dir: string): Promise<void> {
    const n = assertSafeRelPath(dir)
    const prefix = `${n}/`
    for (const file of [...this.files.keys()]) {
      if (file === n || file.startsWith(prefix)) this.files.delete(file)
    }
    for (const d of [...this.dirs]) {
      if (d === n || d.startsWith(prefix)) this.dirs.delete(d)
    }
  }

  async commitHead(from:string,to:string,expected:string|null):Promise<boolean> {
    const prior=this.files.get(to)
    if ((prior ? new TextDecoder().decode(prior) : null)!==expected)return false
    const bytes=this.files.get(from)
    if(!bytes)throw Error('missing staged head')
    this.files.set(to,bytes)
    this.files.delete(from)
    return true
  }

  async rename(from: string, to: string): Promise<void> {
    const src = assertSafeRelPath(from)
    const dest = assertSafeRelPath(to)
    const bytes = this.files.get(src)
    if (bytes) {
      this.files.delete(src)
      await this.writeBytes(dest, bytes)
      return
    }
    const prefix = `${src}/`
    const files = [...this.files.keys()].filter((k) => k.startsWith(prefix))
    const dirs = [...this.dirs].filter((d) => d === src || d.startsWith(prefix))
    if (!files.length && !dirs.length) throw new Error(`rename missing ${src}`)
    if (this.files.has(dest) || this.dirs.has(dest)) await this.rmrf(dest)
    for (const k of files) {
      const rest = k.slice(prefix.length)
      const nk = rest ? joinRel(dest, rest) : dest
      const data = this.files.get(k)
      if (!data) continue
      this.files.delete(k)
      await this.writeBytes(nk, data)
    }
    for (const d of dirs) {
      this.dirs.delete(d)
      const rest = d === src ? '' : d.slice(prefix.length)
      this.dirs.add(rest ? joinRel(dest, rest) : dest)
    }
    this.dirs.add(dest)
  }

  async listAppMetas(appsDir = 'apps'): Promise<Record<string, unknown>[]> {
    const root = assertSafeRelPath(appsDir)
    const prefix = `${root}/`
    const childDirs = new Set<string>()
    for (const d of this.dirs) {
      if (!d.startsWith(prefix)) continue
      const rest = d.slice(prefix.length)
      const child = rest.split('/')[0]
      if (child) childDirs.add(child)
    }
    for (const file of this.files.keys()) {
      if (!file.startsWith(prefix)) continue
      const rest = file.slice(prefix.length)
      const child = rest.split('/')[0]
      if (child) childDirs.add(child)
    }
    const out: Record<string, unknown>[] = []
    const dec = new TextDecoder()
    for (const name of [...childDirs].sort()) {
      const bytes = this.files.get(joinRel(root, name, 'meta.json'))
      if (!bytes) continue
      try {
        const obj = JSON.parse(dec.decode(bytes)) as Record<string, unknown>
        if (!obj || typeof obj !== 'object') continue
        const row = { ...obj }
        if (typeof row.id !== 'string' || !row.id.trim()) row.id = name
        delete row.files
        delete row.messages
        delete row.restorePoint
        delete row.createPlan
        delete row.createDraft
        delete row.taskBrief
        delete row.pendingAsk
        delete row.liveAsk
        delete row.pendingContinue
        delete row.sessionDiagnostics
        delete row.sessionUsage
        delete row.sessionModel
        delete row.sessionModels
        delete row.sessionProviderId
        delete row.harnessSession
        // Keep quickActions + ports for light-app capability discovery.
        out.push(row)
      } catch {
        /* skip bad meta */
      }
    }
    return out
  }
}
