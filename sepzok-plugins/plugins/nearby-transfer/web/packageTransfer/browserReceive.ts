/** Browser WebSocket client for nearby receive. Same hello/file/done as PackageTransferCore. */

import { sha256Hex } from '../../../../src/lib/bytes.ts'
import { t } from '../../../../src/lib/i18n/runtime.ts'
import {
  decodeTransferJoin,
  isPackageTransferKind,
  parseCatalogMessage,
  pickMessage,
} from './pickProtocol'
import type {
  JoinReceiveResult,
  NearbyPickApp,
  PackageTransferNativeEvent,
  TransferJoinPayload,
} from '../../../../src/lib/transferTypes.ts'
import { TRANSFER_MAX_PACKAGE_BYTES } from '../../../../src/lib/transferTypes.ts'

const WELCOME_MS = 15_000
const CATALOG_MS = 30_000

export type BrowserReceiveEvents = (event: PackageTransferNativeEvent) => void

function waitOnce<T>(ms: number, message: string): {
  promise: Promise<T>
  settle: (value: T) => void
  fail: (err: Error) => void
} {
  let settle!: (value: T) => void
  let fail!: (err: Error) => void
  const promise = new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms)
    settle = (value) => {
      clearTimeout(timer)
      resolve(value)
    }
    fail = (err) => {
      clearTimeout(timer)
      reject(err)
    }
  })
  return { promise, settle, fail }
}

function concatBytes(parts: Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function saveBrowserFile(
  fileName: string,
  bytes: Uint8Array,
  mime: string,
): string {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const blob = new Blob([copy], {
    type: mime || 'application/octet-stream',
  })
  const url = URL.createObjectURL(blob)
  if (typeof document !== 'undefined') {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.rel = 'noopener'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  return url
}

export class BrowserNearbyReceive {
  private ws: WebSocket | null = null
  private closed = false
  private join: TransferJoinPayload | null = null
  private catalog: NearbyPickApp[] = []
  private welcomeWait: ReturnType<typeof waitOnce<void>> | null = null
  private catalogWait: ReturnType<typeof waitOnce<NearbyPickApp[]>> | null = null
  private fileParts: Uint8Array[] = []
  private fileBytes = 0
  private fileMeta: {
    fileName: string
    totalBytes: number
    sha256: string
    mime: string
  } | null = null
  private lastSavedUri = ''
  private lastFileName = ''
  private receivedBytes = 0
  private emit: BrowserReceiveEvents

  constructor(emit: BrowserReceiveEvents) {
    this.emit = emit
  }

  async joinReceive(joinText: string): Promise<JoinReceiveResult> {
    this.resetBuffers()
    const join = decodeTransferJoin(joinText)
    this.join = join
    const url = `ws://${join.host}:${join.port}/`
    const ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    this.welcomeWait = waitOnce(WELCOME_MS, t('errors.transfer.failed'))
    ws.addEventListener('message', (ev) => this.onMessage(ev))
    ws.addEventListener('error', () => {
      this.fail(new Error(t('errors.transfer.failed')))
    })
    ws.addEventListener('close', () => {
      if (!this.closed) {
        this.fail(new Error(t('errors.transfer.cancelled')))
      }
    })
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true })
      ws.addEventListener('error', () => reject(new Error(t('errors.transfer.failed'))), {
        once: true,
      })
    })
    const kind = join.kind || 'file'
    if (kind === 'pick') {
      this.catalogWait = waitOnce(CATALOG_MS, t('errors.transfer.catalogTimeout'))
    }
    ws.send(
      JSON.stringify({
        type: 'hello',
        transferId: join.transferId,
        token: join.token,
      }),
    )
    await this.welcomeWait.promise
    if (kind === 'pick') {
      this.catalog = await this.catalogWait!.promise
      return {
        ok: true,
        transferId: join.transferId,
        fileName: join.fileName,
        totalBytes: join.totalBytes,
        sha256: join.sha256,
        state: 'picking',
        kind,
        apps: this.catalog,
      }
    }
    return {
      ok: true,
      transferId: join.transferId,
      fileName: join.fileName,
      totalBytes: join.totalBytes,
      sha256: join.sha256,
      state: 'receiving',
      kind,
      apps: [],
    }
  }

  pickApp(id: string): void {
    const trimmed = id.trim()
    if (!trimmed) {
      throw new Error(t('errors.transfer.pickRequired'))
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error(t('errors.transfer.failed'))
    }
    if (this.join?.kind !== 'pick') {
      throw new Error(t('errors.transfer.failed'))
    }
    this.ws.send(JSON.stringify(pickMessage(trimmed)))
  }

  cancel(): void {
    this.shutdown(true)
  }

  /** Close the socket without a cancelled event (failed join already throws). */
  dispose(): void {
    this.shutdown(false)
  }

  private shutdown(emitCancelled: boolean): void {
    if (this.closed) {
      this.ws = null
      return
    }
    this.closed = true
    this.welcomeWait?.fail(new Error(t('errors.transfer.cancelled')))
    this.catalogWait?.fail(new Error(t('errors.transfer.cancelled')))
    if (emitCancelled) {
      this.emit({ event: 'transferCancelled', payload: { reason: 'cancel' } })
    }
    try {
      this.ws?.close()
    } catch {
      /* ignore */
    }
    this.ws = null
  }

  private resetBuffers(): void {
    this.closed = false
    this.catalog = []
    this.fileParts = []
    this.fileBytes = 0
    this.fileMeta = null
    this.lastSavedUri = ''
    this.lastFileName = ''
    this.receivedBytes = 0
  }

  private fail(err: Error): void {
    if (this.closed) return
    this.closed = true
    this.welcomeWait?.fail(err)
    this.catalogWait?.fail(err)
    this.emit({ event: 'transferFailed', payload: { message: err.message } })
    try {
      this.ws?.close()
    } catch {
      /* ignore */
    }
    this.ws = null
  }

  private onMessage(ev: MessageEvent): void {
    if (this.closed) return
    if (typeof ev.data !== 'string') {
      this.onBinary(
        ev.data instanceof ArrayBuffer
          ? new Uint8Array(ev.data)
          : new Uint8Array(0),
      )
      return
    }
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(ev.data) as Record<string, unknown>
    } catch {
      return
    }
    const type = typeof msg.type === 'string' ? msg.type : ''
    if (type === 'welcome') {
      this.welcomeWait?.settle()
      return
    }
    if (type === 'catalog') {
      const apps = parseCatalogMessage(msg)
      if (!apps) return
      this.catalog = apps
      this.catalogWait?.settle(apps)
      this.emit({ event: 'catalog', payload: { apps } })
      return
    }
    if (type === 'error') {
      const message =
        typeof msg.message === 'string' && msg.message.trim()
          ? msg.message
          : t('errors.transfer.failed')
      this.fail(new Error(message))
      return
    }
    if (type === 'file') {
      this.beginFile(msg)
      return
    }
    if (type === 'fileDone') {
      void this.finishFile()
      return
    }
    if (type === 'done') {
      void this.complete()
    }
  }

  private beginFile(msg: Record<string, unknown>): void {
    const fileName =
      typeof msg.fileName === 'string' && msg.fileName.trim()
        ? msg.fileName.trim()
        : this.join?.fileName || 'file'
    const totalBytes =
      typeof msg.totalBytes === 'number' ? msg.totalBytes : Number(msg.totalBytes)
    const sha256 = typeof msg.sha256 === 'string' ? msg.sha256.trim() : ''
    const mime =
      typeof msg.mime === 'string' && msg.mime.trim()
        ? msg.mime.trim()
        : 'application/octet-stream'
    if (!Number.isFinite(totalBytes) || totalBytes < 0) {
      this.fail(new Error(t('errors.transfer.failed')))
      return
    }
    const asPackage = isPackageTransferKind(this.join?.kind)
    if (asPackage && totalBytes > TRANSFER_MAX_PACKAGE_BYTES) {
      this.fail(
        new Error(
          t('errors.transfer.packageTooLarge', {
            maxMb: TRANSFER_MAX_PACKAGE_BYTES / 1024 / 1024,
          }),
        ),
      )
      return
    }
    this.fileParts = []
    this.fileBytes = 0
    this.fileMeta = { fileName, totalBytes, sha256, mime }
    this.lastFileName = fileName
  }

  private onBinary(bytes: Uint8Array): void {
    if (!this.fileMeta) {
      this.fail(new Error(t('errors.transfer.failed')))
      return
    }
    this.fileParts.push(bytes)
    this.fileBytes += bytes.byteLength
    this.receivedBytes += bytes.byteLength
    this.emit({
      event: 'transferProgress',
      payload: {
        bytes: this.receivedBytes,
        totalBytes: this.join?.totalBytes || this.fileMeta.totalBytes,
        role: 'receiver',
      },
    })
  }

  private async finishFile(): Promise<void> {
    const meta = this.fileMeta
    if (!meta) return
    const bytes = concatBytes(this.fileParts, this.fileBytes)
    this.fileParts = []
    this.fileBytes = 0
    this.fileMeta = null
    if (meta.totalBytes > 0 && bytes.byteLength !== meta.totalBytes) {
      this.fail(new Error(t('errors.transfer.failed')))
      return
    }
    if (meta.sha256) {
      const digest = await sha256Hex(bytes)
      if (digest !== meta.sha256) {
        this.fail(new Error(t('errors.transfer.failed')))
        return
      }
    }
    const asPackage = isPackageTransferKind(this.join?.kind)
    if (asPackage) {
      const packageText = new TextDecoder().decode(bytes)
      this.emit({
        event: 'transferComplete',
        payload: {
          fileName: meta.fileName,
          packageText,
          totalBytes: bytes.byteLength,
          sha256: meta.sha256,
          role: 'receiver',
          kind: 'pocket-app',
        },
      })
      this.closed = true
      try {
        this.ws?.close()
      } catch {
        /* ignore */
      }
      this.ws = null
      return
    }
    this.lastSavedUri = saveBrowserFile(meta.fileName, bytes, meta.mime)
    this.lastFileName = meta.fileName
  }

  private complete(): void {
    if (this.closed) return
    const kind = this.join?.kind || 'file'
    if (isPackageTransferKind(kind)) {
      return
    }
    this.closed = true
    this.emit({
      event: 'transferComplete',
      payload: {
        fileName: this.lastFileName || this.join?.fileName || 'file',
        totalBytes: this.receivedBytes,
        sha256: this.join?.sha256 || '',
        role: 'receiver',
        kind: 'file',
        savedUri: this.lastSavedUri,
      },
    })
    try {
      this.ws?.close()
    } catch {
      /* ignore */
    }
    this.ws = null
  }
}

/** Test helper: assemble file bytes the same way the receive client does. */
export function __concatReceiveBytesForTests(
  parts: Uint8Array[],
  total: number,
): Uint8Array {
  return concatBytes(parts, total)
}
