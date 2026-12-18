import { openDB } from 'idb'
import { newId } from '../id.ts'
import type { PickedImage } from '../pickImageFiles.ts'
import { readAppliedWorkspaceId } from '../workspace/id.ts'

type StudioRequest = {
  appId: string
  createdAt: number
  text: string
  images: PickedImage[]
  asModify?: boolean
  asIdea?: boolean
  skipBrief?: boolean
  skipCustomWrap?: boolean
}

const key = 'sepzok.studio.loginRequest'
const lifetime = 30 * 60_000
type Ticket = {
  id: string
  appId: string
  createdAt: number
  at: number
  workspace: string
  auto: boolean
}
type DraftStore = {
  save: (id: string, request: StudioRequest) => Promise<void>
  load: (id: string) => Promise<StudioRequest | undefined>
  remove: (id: string) => Promise<void>
}

async function database() {
  return openDB('sepzok-studio-login', 1, {
    upgrade(db) { db.createObjectStore('drafts').createIndex('time', 'at') },
  })
}

const drafts: DraftStore = {
  async save(id, request) {
    const db = await database()
    try {
      const tx = db.transaction('drafts', 'readwrite')
      const expired = await tx.store.index('time').getAllKeys(IDBKeyRange.upperBound(Date.now() - lifetime))
      for (const old of expired) await tx.store.delete(old)
      await tx.store.put({ request, at: Date.now() }, id)
      await tx.done
    } finally { db.close() }
  },
  async load(id) {
    const db = await database()
    try { return (await db.get('drafts', id))?.request } finally { db.close() }
  },
  async remove(id) {
    const db = await database()
    try { await db.delete('drafts', id) } finally { db.close() }
  },
}

let waiting: Ticket | null = null
let ready: { ticket: Ticket; request: StudioRequest } | null = null

// Only the successful account flow can issue a tab-scoped return ticket.
export async function prepareStudioLogin(request: StudioRequest, store = drafts) {
  const id = newId('studio')
  await store.save(id, request)
  waiting = {
    id, appId: request.appId, createdAt: request.createdAt,
    workspace: readAppliedWorkspaceId(), at: Date.now(), auto: false,
  }
}

export function waitingForStudioLogin(appId: string) {
  return waiting?.appId === appId
}

function discard(ticket: Ticket, store: DraftStore) {
  void store.remove(ticket.id).catch(err => console.error('Studio draft cleanup', err))
}

export function cancelStudioLogin(store = drafts) {
  if (waiting) discard(waiting, store)
  waiting = null
}

export function finishStudioLogin() {
  if (!waiting) return
  sessionStorage.setItem(key, JSON.stringify({
    ...waiting, workspace: readAppliedWorkspaceId(), at: Date.now(), auto: true,
  }))
  waiting = null
}

// Claim the automatic attempt once. Keep the draft for a manual reopen if
// loading the app fails or the user navigates away during startup.
export function takeStudioLogin(signedIn: boolean, store = drafts): Ticket | undefined {
  const raw = sessionStorage.getItem(key)
  if (!raw) return
  const ticket: Ticket = JSON.parse(raw)
  if (!signedIn || ticket.workspace !== readAppliedWorkspaceId() ||
      Date.now() - ticket.at > lifetime) {
    sessionStorage.removeItem(key)
    discard(ticket, store)
    return
  }
  if (!ticket.auto) return
  sessionStorage.setItem(key, JSON.stringify({ ...ticket, auto: false }))
  return ticket
}

export async function loadStudioRequest(ticket: Ticket, store = drafts) {
  const request = await store.load(ticket.id)
  if (request?.appId !== ticket.appId || request.createdAt !== ticket.createdAt) return
  return request
}

export function armStudioRequest(ticket: Ticket, request: StudioRequest) {
  ready = { ticket, request }
}

export function consumeStudioRequest(appId: string, createdAt: number, store = drafts) {
  if (!ready || ready.ticket.appId !== appId || ready.ticket.createdAt !== createdAt) return
  const { ticket, request } = ready
  ready = null
  if (ticket.workspace !== readAppliedWorkspaceId()) return
  sessionStorage.removeItem(key)
  discard(ticket, store)
  return request
}

export async function recoverStudioDraft(appId: string, createdAt: number, store = drafts) {
  const raw = sessionStorage.getItem(key)
  if (!raw) return
  const ticket: Ticket = JSON.parse(raw)
  if (ticket.auto || ticket.appId !== appId || ticket.createdAt !== createdAt ||
      ticket.workspace !== readAppliedWorkspaceId() || Date.now() - ticket.at > lifetime) return
  const request = await loadStudioRequest(ticket, store)
  if (!request || raw !== sessionStorage.getItem(key)) return
  return { request, acknowledge() {
    if (raw !== sessionStorage.getItem(key)) return
    sessionStorage.removeItem(key)
    discard(ticket, store)
  } }
}
