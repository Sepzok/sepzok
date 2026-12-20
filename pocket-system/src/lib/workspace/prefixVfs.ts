import { assertSafeRelPath, joinRel } from '../durableStore/paths.ts'
import type { Vfs } from '../durableStore/vfs.ts'

/** Jail a VFS at prefix/ so DurableTree still uses apps/, index.json, etc. */
export class PrefixVfs implements Vfs {
  readonly inner: Vfs
  readonly prefix: string

  constructor(inner: Vfs, prefix: string) {
    this.inner = inner
    this.prefix = assertSafeRelPath(prefix)
  }

  private wrap(path: string): string {
    const n = assertSafeRelPath(path)
    return joinRel(this.prefix, n)
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    return this.inner.readBytes(this.wrap(path))
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    await this.inner.mkdir(this.prefix).catch(() => {})
    return this.inner.writeBytes(this.wrap(path), bytes)
  }

  async delete(path: string): Promise<void> {
    return this.inner.delete(this.wrap(path))
  }

  async list(dir: string): Promise<string[]> {
    const n = dir ? this.wrap(dir) : this.prefix
    return this.inner.list(n)
  }

  async mkdir(dir: string): Promise<void> {
    await this.inner.mkdir(this.prefix).catch(() => {})
    return this.inner.mkdir(this.wrap(dir))
  }

  async exists(path: string): Promise<boolean> {
    return this.inner.exists(this.wrap(path))
  }

  async rmrf(dir: string): Promise<void> {
    return this.inner.rmrf(this.wrap(dir))
  }

  async commitHead(from:string,to:string,expected:string|null):Promise<boolean> {
    if(!this.inner.commitHead)throw Error('当前环境不支持持久保存')
    return this.inner.commitHead(this.wrap(from),this.wrap(to),expected)
  }

  async rename(from: string, to: string): Promise<void> {
    return this.inner.rename(this.wrap(from), this.wrap(to))
  }

  async listAppMetas(appsDir = 'apps'): Promise<Record<string, unknown>[]> {
    const inner = this.inner.listAppMetas
    if (typeof inner !== 'function') {
      throw new Error('listAppMetas unavailable on inner vfs')
    }
    return inner.call(this.inner, this.wrap(appsDir))
  }
}
