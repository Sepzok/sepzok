import { hostStorageGet, hostStorageSet } from '../../../../src/lib/hostStorage.ts'
import { fetchReplicaStatus } from '../../../../src/lib/replicaBridge.ts'
import type { SettingsPage } from '../../../../src/lib/settingsNav.ts'

export const INTL_LINKED_SETUP_DISMISS_KEY = 'sepzok.intl.linkedSetup.dismissed.v1'

export const LINKED_SETUP_OPTIONS = ['nearby', 'computer'] as const

export type LinkedSetupOption = (typeof LINKED_SETUP_OPTIONS)[number]

export function isLinkedSetupOption(value: unknown): value is LinkedSetupOption {
  return (
    typeof value === 'string' &&
    (LINKED_SETUP_OPTIONS as readonly string[]).includes(value)
  )
}

export function readLinkedSetupDismissed(): boolean {
  try {
    return hostStorageGet(INTL_LINKED_SETUP_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissLinkedSetup(): void {
  if (typeof localStorage === 'undefined') {
    throw new Error('localStorage unavailable; cannot skip linked setup')
  }
  hostStorageSet(INTL_LINKED_SETUP_DISMISS_KEY, '1')
}

export async function hasPairedLinkedPeer(): Promise<boolean> {
  try {
    return (await fetchReplicaStatus()).peers.some((peer) => peer.paired)
  } catch {
    return false
  }
}

export function settingsPageForLinkedSetup(id: LinkedSetupOption): SettingsPage | null {
  if (id === 'computer') return 'gateway-pair'
  return null
}

/** Create idea「联动」tab: no paired peer and not dismissed. e2e: pocket-linked-setup=1. */
export async function shouldOfferLinkedSetupAtCreate(input?: {
  dismissed?: boolean
  paired?: boolean
  query?: string | null
  forceQuery?: boolean
}): Promise<boolean> {
  let query: string | null = input?.query ?? null
  if (query === undefined || query === null) {
    try {
      query = new URLSearchParams(window.location.search).get('pocket-linked-setup')
    } catch {
      query = null
    }
  }
  const force =
    input?.forceQuery === true ||
    (typeof import.meta !== 'undefined' &&
      import.meta.env?.DEV === true &&
      query === '1')
  if (force) return true

  const dismissed =
    input?.dismissed !== undefined ? input.dismissed : readLinkedSetupDismissed()
  if (dismissed) return false
  const paired =
    input?.paired !== undefined ? input.paired : await hasPairedLinkedPeer()
  if (paired) return false
  return true
}
