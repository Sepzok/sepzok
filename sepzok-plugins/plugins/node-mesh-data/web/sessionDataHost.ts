/**
 * Host-side session.data: resolve device/space, consent, ensure identity, run verbs.
 */
import {
  registerLocalHostSlotProbe,
  type HostCapabilitySlot,
} from '../../node-mesh/web/hostCapabilityMesh.ts'
import { callHostCapability } from '../../node-mesh/web/capabilityPick.ts'
import { resolveMineSlot } from '../../node-mesh/web/invokeMineSlot.ts'
import { ensureLocalMineDevice } from '../../../src/lib/mineBridge.ts'
import {
  executeSessionDataHttp,
  planSessionDataHttp,
  probeSessionDataService,
  SESSION_DATA_SLOT,
  type SessionDataVerb,
} from './sessionDataVerb.ts'

export type SessionDataBinding = {
  supportsRecordV1?:boolean
  kind: 'local' | 'peer'
  peerOrigin?: string
  sessionId?: string
  spaceId: string
  spaceName: string
  deviceName: string
  callerId: string
  callerName: string
  allowWrite: boolean
}

type SpacePickFn = (names: { id: string; name: string }[]) => Promise<string | null>
type ConsentFn = (opts: {
  appName: string
  spaceName: string
  allowWrite: boolean
}) => Promise<boolean>

let spacePickFn: SpacePickFn | null = null
let consentFn: ConsentFn | null = null
let healthCache: { at: number; ok: boolean } | null = null

export function bindSessionDataSpacePick(fn: SpacePickFn | null): void {
  spacePickFn = fn
}

export function bindSessionDataConsent(fn: ConsentFn | null): void {
  consentFn = fn
}

export function registerSessionDataHealthProbe(): void {
  registerLocalHostSlotProbe(SESSION_DATA_SLOT as HostCapabilitySlot, () => {
    if (healthCache && Date.now() - healthCache.at < 3000) {
      return healthCache.ok
    }
    return healthCache?.ok === true
  })
  scheduleSessionDataProbe(PROBE_OK_MS)
}

const PROBE_OK_MS = 5000
const PROBE_MAX_MS = 60000

/** Probe on a timer: 5s while healthy, doubling to 60s while the local service is down, skipped while hidden. */
function scheduleSessionDataProbe(delayMs: number): void {
  if (typeof document === 'undefined') return
  setTimeout(() => {
    if (typeof document !== 'undefined' && document.hidden) {
      scheduleSessionDataProbe(delayMs)
      return
    }
    void refreshSessionDataHealth().then((ok) => {
      scheduleSessionDataProbe(ok ? PROBE_OK_MS : Math.min(delayMs * 2, PROBE_MAX_MS))
    })
  }, delayMs === PROBE_OK_MS && !healthCache ? 0 : delayMs)
}

async function refreshSessionDataHealth(): Promise<boolean> {
  return (await refreshSessionDataService()).ok
}

async function refreshSessionDataService() {
  const service = await probeSessionDataService()
  healthCache = { at: Date.now(), ok: service.ok }
  return service
}

export async function isSessionDataLocalReady(): Promise<boolean> {
  return refreshSessionDataHealth()
}

type SpaceRow = { id: string; name: string }

function parseSpaces(body: Record<string, unknown>): SpaceRow[] {
  const raw = body.spaces
  if (!Array.isArray(raw)) return []
  const out: SpaceRow[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const r = row as Record<string, unknown>
    const id = String(r.id || '').trim()
    if (!id) continue
    const name = String(r.name || r.title || id).trim() || id
    out.push({ id, name })
  }
  return out
}

async function listSpacesLocal(
  callerId: string,
  callerName: string,
): Promise<SpaceRow[]> {
  const plan = planSessionDataHttp(
    'listSpaces',
    {},
    {
      spaceId: '',
      callerId,
      callerName,
      allowWrite: false,
    },
  )
  const res = await executeSessionDataHttp(plan)
  if (!res.ok) {
    const detail =
      typeof res.body.error === 'string'
        ? res.body.error
        : typeof res.body.title === 'string'
          ? res.body.title
          : ''
    throw Object.assign(
      new Error(detail ? `空间列表读取失败：${detail}` : '空间列表读取失败'),
      {
        code: 'spaces_failed',
        status: res.status,
      },
    )
  }
  return parseSpaces(res.body)
}

async function pickSpace(spaces: SpaceRow[]): Promise<SpaceRow> {
  if (spaces.length === 0) {
    throw Object.assign(new Error('还没有空间'), { code: 'no_spaces' })
  }
  if (spaces.length === 1) return spaces[0]!
  if (!spacePickFn) {
    throw Object.assign(new Error('还没有选空间'), { code: 'space_pick_required' })
  }
  const id = await spacePickFn(spaces.map((s) => ({ id: s.id, name: s.name })))
  const hit = spaces.find((s) => s.id === id)
  if (!hit) {
    throw Object.assign(new Error('还没有选空间'), { code: 'space_pick_required' })
  }
  return hit
}

async function askConsent(opts: {
  appName: string
  spaceName: string
  allowWrite: boolean
}): Promise<void> {
  if (!consentFn) {
    throw Object.assign(new Error('需要同意才能继续'), { code: 'consent_required' })
  }
  const ok = await consentFn(opts)
  if (!ok) {
    throw Object.assign(new Error('没有允许访问会话数据'), {
      code: 'consent_denied',
    })
  }
}

/**
 * Open a bound session: resolve device, list spaces, consent, ensure identity.
 */
export async function openSessionDataBinding(opts: {
  callerId: string
  callerName: string
  allowWrite: boolean
}): Promise<SessionDataBinding> {
  const callerId = String(opts.callerId || '').trim()
  const callerName = String(opts.callerName || callerId).trim() || callerId
  if (!callerId || callerId === 'admin') {
    throw Object.assign(new Error('调用方身份无效'), { code: 'bad_caller' })
  }

  const local = await refreshSessionDataService()
  registerLocalHostSlotProbe(
    SESSION_DATA_SLOT as HostCapabilitySlot,
    () => healthCache?.ok === true,
  )

  let target: Awaited<ReturnType<typeof resolveMineSlot>>
  try {
    target = await resolveMineSlot(SESSION_DATA_SLOT)
  } catch (err) {
    const message = err instanceof Error ? err.message : '还没有选设备'
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : 'unavailable'
    throw Object.assign(new Error(message), { code })
  }

  if (target.kind === 'local') {
    const spaces = await listSpacesLocal(callerId, callerName)
    const space = await pickSpace(spaces)
    await askConsent({
      appName: callerName,
      spaceName: space.name,
      allowWrite: opts.allowWrite,
    })
    const ensurePlan = planSessionDataHttp(
      'ensureIdentity',
      {},
      {
        spaceId: space.id,
        callerId,
        callerName,
        allowWrite: opts.allowWrite,
      },
    )
    const ensured = await executeSessionDataHttp(ensurePlan)
    if (!ensured.ok) {
      throw Object.assign(
        new Error(
          typeof ensured.body.error === 'string' ||
            typeof ensured.body.title === 'string'
            ? String(ensured.body.error || ensured.body.title)
            : '身份写入失败',
        ),
        { code: 'ensure_failed', status: ensured.status },
      )
    }
    const localName =
      target.deviceName || ensureLocalMineDevice().name || '本机'
    return {
      kind: 'local',
      supportsRecordV1: local.supportsRecordV1,
      spaceId: space.id,
      spaceName: space.name,
      deviceName: localName,
      callerId,
      callerName,
      allowWrite: opts.allowWrite,
    }
  }

  // peer: owner lists/picks/consents/ensures; initiator never receives other space ids
  const peerOrigin = target.origin
  const deviceName = target.deviceName
  const opened = await callHostCapability({
    id: SESSION_DATA_SLOT,
    method: 'open',
    target: peerOrigin,
    body: {
      callerId,
      callerName,
      allowWrite: opts.allowWrite,
    },
  })
  if (!opened.ok) {
    throw Object.assign(
      new Error(
        typeof opened.body.error === 'string'
          ? opened.body.error
          : '对面没有允许使用会话数据',
      ),
      { code: 'consent_denied', status: opened.status },
    )
  }
  const sessionId =
    typeof opened.body.sessionId === 'string' ? opened.body.sessionId : ''
  const spaceName =
    typeof opened.body.spaceName === 'string' ? opened.body.spaceName.trim() : ''
  const spaceId =
    typeof opened.body.spaceId === 'string' ? opened.body.spaceId.trim() : ''
  if (!sessionId || !spaceId || !spaceName) {
    if (sessionId) {
      await callHostCapability({
        id: SESSION_DATA_SLOT,
        method: 'close',
        target: peerOrigin,
        body: { sessionId },
      })
    }
    throw Object.assign(new Error('对面没有打开会话'), {
      code: 'host_session_failed',
    })
  }

  return {
    kind: 'peer',
    supportsRecordV1:opened.body.recordContractVersion===1,
    peerOrigin,
    sessionId,
    spaceId,
    spaceName,
    deviceName,
    callerId,
    callerName,
    allowWrite: opts.allowWrite,
  }
}

export async function runSessionDataVerb(
  binding: SessionDataBinding,
  verb: SessionDataVerb | string,
  args: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }> {
  if (binding.kind === 'local') {
    const plan = planSessionDataHttp(verb, args, {
      spaceId: binding.spaceId,
      callerId: binding.callerId,
      callerName: binding.callerName,
      allowWrite: binding.allowWrite,
    })
    return executeSessionDataHttp(plan)
  }
  const env = await callHostCapability({
    id: SESSION_DATA_SLOT,
    method: verb,
    target: binding.peerOrigin!,
    body: {
      ...args,
      sessionId: binding.sessionId,
      spaceId: binding.spaceId,
      callerId: binding.callerId,
      callerName: binding.callerName,
      allowWrite: binding.allowWrite,
    },
  })
  return { ok: env.ok, status: env.status, body: env.body }
}

export async function closeSessionDataBinding(
  binding: SessionDataBinding,
): Promise<void> {
  if (binding.kind !== 'peer' || !binding.peerOrigin || !binding.sessionId) return
  await callHostCapability({
    id: SESSION_DATA_SLOT,
    method: 'close',
    target: binding.peerOrigin,
    body: { sessionId: binding.sessionId },
  })
}
