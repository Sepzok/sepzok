import { serializePackage } from '../../../../src/lib/exportImport'
import { t } from '../../../../src/lib/i18n/runtime.ts'
import type { PocketApp } from '../../../../src/types'
import {
  resolvePackageTransferTransport,
  subscribePackageTransferEvents,
  type PackageTransferTransport,
} from './transport'
import { catalogAppsFromList } from './pickProtocol'
import type {
  NearbyFileItem,
  NearbyPeer,
  NearbyPickApp,
  NearbyPickSource,
  PackageTransferNativeEvent,
  ReceiveCompleteResult,
  StartSendResult,
} from '../../../../src/lib/transferTypes.ts'
import { TRANSFER_MAX_PACKAGE_BYTES } from '../../../../src/lib/transferTypes.ts'

export {
  subscribePackageTransferEvents,
  __setPackageTransferTransportForTests,
  __emitPackageTransferEventForTests,
  resolvePackageTransferTransport,
} from './transport'

export async function isNearbyTransferAvailable(
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<boolean> {
  return transport.isAvailable()
}

export async function startNearbyPresence(
  input: { deviceName?: string } = {},
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  await transport.startPresence(input)
}

export async function stopNearbyPresence(
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  await transport.stopPresence()
}

export async function listNearbyPeers(
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<{ peers: NearbyPeer[] }> {
  return transport.listPeers()
}

export async function pickNearbyFiles(
  source: NearbyPickSource,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<NearbyFileItem[]> {
  const result = await transport.pickFiles({ source })
  return Array.isArray(result.items) ? result.items : []
}

export async function startNearbyPick(
  apps: Array<{ id?: string; name?: string; version?: string; role?: string }>,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<StartSendResult> {
  const catalog = catalogAppsFromList(apps)
  if (!catalog.length) {
    throw new Error(t('errors.transfer.noPickApps'))
  }
  return transport.startPick({ apps: catalog })
}

export async function pickNearbyApp(
  id: string,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  const trimmed = id.trim()
  if (!trimmed) {
    throw new Error(t('errors.transfer.pickRequired'))
  }
  await transport.pickApp({ id: trimmed })
}

export async function fulfillNearbyPick(
  app: PocketApp,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  const packageText = serializePackage(app)
  const bytes = new TextEncoder().encode(packageText).length
  if (bytes > TRANSFER_MAX_PACKAGE_BYTES) {
    throw new Error(
      t('errors.transfer.packageTooLarge', {
        maxMb: TRANSFER_MAX_PACKAGE_BYTES / 1024 / 1024,
      }),
    )
  }
  const fileName = `${(app.name || 'sepzok-app').replace(/[/\\]/g, '_')}.sepzok.json`
  await transport.fulfillPick({ packageText, fileName })
}

export async function startNearbySend(
  app: PocketApp,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<StartSendResult> {
  const packageText = serializePackage(app)
  const bytes = new TextEncoder().encode(packageText).length
  if (bytes > TRANSFER_MAX_PACKAGE_BYTES) {
    throw new Error(
      t('errors.transfer.packageTooLarge', {
        maxMb: TRANSFER_MAX_PACKAGE_BYTES / 1024 / 1024,
      }),
    )
  }
  const fileName = `${(app.name || 'sepzok-app').replace(/[/\\]/g, '_')}.sepzok.json`
  return transport.startSend({ fileName, packageText })
}

export async function startNearbySendFiles(
  items: NearbyFileItem[],
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<StartSendResult> {
  if (!items.length) {
    throw new Error(t('errors.transfer.filesRequired'))
  }
  for (const item of items) {
    if (!item.uri?.trim() || !item.fileName?.trim()) {
      throw new Error(t('errors.transfer.filesRequired'))
    }
  }
  return transport.startSendFiles({ items })
}

export async function offerNearbyToPeer(
  peerId: string,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  const id = peerId.trim()
  if (!id) {
    throw new Error(t('errors.transfer.peerRequired'))
  }
  await transport.offerToPeer({ peerId: id })
}

/** Accept starts native joinReceive; do not call joinNearbyReceive again. */
export async function respondNearbyOffer(
  input: { transferId: string; accept: boolean },
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<{ kind?: string; apps: NearbyPickApp[] }> {
  const transferId = input.transferId.trim()
  if (!transferId) {
    throw new Error(t('errors.transfer.offerRequired'))
  }
  const result = await transport.respondOffer({
    transferId,
    accept: input.accept,
  })
  return {
    kind: typeof result?.kind === 'string' ? result.kind : undefined,
    apps: Array.isArray(result?.apps) ? result.apps : [],
  }
}

export async function joinNearbyReceive(
  joinText: string,
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<{
  transferId: string
  fileName: string
  totalBytes: number
  kind?: string
  apps: NearbyPickApp[]
}> {
  const trimmed = joinText.trim()
  if (!trimmed) {
    throw new Error(t('errors.transfer.joinTextRequired'))
  }
  const result = await transport.joinReceive({ joinText: trimmed })
  return {
    transferId: result.transferId,
    fileName: result.fileName,
    totalBytes: result.totalBytes,
    kind: typeof result.kind === 'string' ? result.kind : undefined,
    apps: Array.isArray(result.apps) ? result.apps : [],
  }
}

export async function cancelNearbyTransfer(
  transport: PackageTransferTransport = resolvePackageTransferTransport(),
): Promise<void> {
  await transport.cancel()
}

function receiveCompleteFromEvent(
  ev: Extract<PackageTransferNativeEvent, { event: 'transferComplete' }>,
): ReceiveCompleteResult {
  const { fileName, packageText, kind, savedUri } = ev.payload
  if (kind === 'file') {
    return { kind: 'file', fileName, savedUri }
  }
  if (packageText) {
    return { kind: 'pocket-app', fileName, packageText }
  }
  if (kind === 'pocket-app' || kind === 'sepzok-app') {
    throw new Error(t('errors.transfer.missingPackageText'))
  }
  return { kind: 'file', fileName, savedUri }
}

/** Wait until receiver finishes (file saved or pocket-app packageText). */
export function waitForReceiveComplete(
  timeoutMs = 120_000,
): Promise<ReceiveCompleteResult> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub()
      reject(new Error(t('errors.transfer.receiveTimeout')))
    }, timeoutMs)
    const unsub = subscribePackageTransferEvents((ev: PackageTransferNativeEvent) => {
      if (ev.event === 'transferComplete' && ev.payload.role === 'receiver') {
        clearTimeout(timer)
        unsub()
        try {
          resolve(receiveCompleteFromEvent(ev))
        } catch (err) {
          reject(err instanceof Error ? err : new Error(String(err)))
        }
      } else if (ev.event === 'transferFailed') {
        clearTimeout(timer)
        unsub()
        reject(new Error(humanizeTransferFailure(ev.payload.message)))
      } else if (ev.event === 'transferCancelled') {
        clearTimeout(timer)
        unsub()
        reject(new Error(t('errors.transfer.cancelled')))
      }
    })
  })
}

function humanizeTransferFailure(raw: string | undefined): string {
  const msg = (raw || '').trim()
  if (
    /unexpected end of stream/i.test(msg) ||
    /connection reset/i.test(msg) ||
    /software caused connection abort/i.test(msg)
  ) {
    return t('errors.transfer.connectionLost')
  }
  return msg || t('errors.transfer.failed')
}

export function waitForAppPicked(timeoutMs = 180_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub()
      reject(new Error(t('errors.transfer.pickTimeout')))
    }, timeoutMs)
    const unsub = subscribePackageTransferEvents((ev: PackageTransferNativeEvent) => {
      if (ev.event === 'appPicked' && ev.payload.id) {
        clearTimeout(timer)
        unsub()
        resolve(ev.payload.id)
      } else if (ev.event === 'transferFailed') {
        clearTimeout(timer)
        unsub()
        reject(new Error(humanizeTransferFailure(ev.payload.message)))
      } else if (ev.event === 'transferCancelled') {
        clearTimeout(timer)
        unsub()
        reject(new Error(t('errors.transfer.cancelled')))
      }
    })
  })
}

export function waitForSendComplete(timeoutMs = 120_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub()
      reject(new Error(t('errors.transfer.sendTimeout')))
    }, timeoutMs)
    const unsub = subscribePackageTransferEvents((ev: PackageTransferNativeEvent) => {
      if (ev.event === 'transferComplete' && ev.payload.role === 'sender') {
        clearTimeout(timer)
        unsub()
        resolve()
      } else if (ev.event === 'transferFailed') {
        clearTimeout(timer)
        unsub()
        reject(new Error(humanizeTransferFailure(ev.payload.message)))
      } else if (ev.event === 'transferCancelled') {
        clearTimeout(timer)
        unsub()
        reject(new Error(t('errors.transfer.cancelled')))
      }
    })
  })
}
