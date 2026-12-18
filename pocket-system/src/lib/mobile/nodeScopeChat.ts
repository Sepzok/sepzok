/**
 * Operator chat against a mine peer node's workspace host-rpc.
 * Authority = node (sepzok.workspace); bindKey is the scope conversation id key.
 * Local VoiceChat storage must not be treated as this session.
 */

import { callModuleCapability } from '../meshBridge.ts'

export const NODE_WORKSPACE_SLOT = 'sepzok.workspace'

export type NodeScopeChatRef = {
  peerOrigin: string
  spaceId: string
  /** SV / menu scope key — node session authority key. */
  bindKey: string
  /** Display only; node resolves cwd from spaceId. */
  spacePath?: string
  title?: string
  slot?: string
}

export type NodeEnsureResult =
  | {
      ok: true
      sessionId: string
      cwd: string
      bindKey: string
      spaceId: string
    }
  | { ok: false; error: string; code?: string }

function rpc(
  ref: NodeScopeChatRef,
  method: string,
  body: Record<string, unknown>,
): ReturnType<typeof callModuleCapability> {
  return callModuleCapability({
    peerOrigin: ref.peerOrigin,
    slot: String(ref.slot || NODE_WORKSPACE_SLOT).trim() || NODE_WORKSPACE_SLOT,
    method,
    body,
  })
}

/** Ensure node-side coding session for this bindKey (tools/cwd on the node). */
export async function ensureNodeScopeChat(
  ref: NodeScopeChatRef,
): Promise<NodeEnsureResult> {
  const bindKey = String(ref.bindKey || '').trim()
  const spaceId = String(ref.spaceId || '').trim()
  if (!bindKey) return { ok: false, error: 'bindKey_required', code: 'validation' }
  if (!spaceId) return { ok: false, error: 'spaceId_required', code: 'validation' }
  if (!String(ref.peerOrigin || '').trim()) {
    return { ok: false, error: 'peerOrigin_required', code: 'validation' }
  }
  const env = await rpc(ref, 'ensure', {
    spaceId,
    bindKey,
  })
  if (!env.ok) {
    return {
      ok: false,
      error: String(env.body.error || 'ensure_failed'),
      code: String(env.body.code || ''),
    }
  }
  const sessionId = String(env.body.sessionId || '').trim()
  const cwd = String(env.body.cwd || '').trim()
  if (!sessionId) {
    return { ok: false, error: 'session_missing', code: 'node_session' }
  }
  return {
    ok: true,
    sessionId,
    cwd,
    bindKey: String(env.body.bindKey || bindKey).trim() || bindKey,
    spaceId: String(env.body.spaceId || spaceId).trim() || spaceId,
  }
}

export type NodeAskResult =
  | { ok: true; turnId: string; sessionId?: string }
  | { ok: false; error: string }

export async function askNodeScopeChat(
  ref: NodeScopeChatRef,
  prompt: string,
): Promise<NodeAskResult> {
  const text = String(prompt || '').trim()
  if (!text) return { ok: false, error: 'prompt_required' }
  const env = await rpc(ref, 'ask', {
    spaceId: ref.spaceId,
    bindKey: ref.bindKey,
    prompt: text,
    text,
  })
  if (!env.ok) {
    return { ok: false, error: String(env.body.error || 'ask_failed') }
  }
  const turnId = String(
    env.body.turnId ||
      (env.body.turn && typeof env.body.turn === 'object'
        ? (env.body.turn as { id?: string }).id
        : '') ||
      '',
  ).trim()
  if (!turnId) return { ok: false, error: 'turn_missing' }
  return {
    ok: true,
    turnId,
    sessionId: String(env.body.sessionId || '').trim() || undefined,
  }
}

export async function pollNodeScopeTurn(
  ref: NodeScopeChatRef,
  turnId: string,
): Promise<{
  ok: boolean
  status?: string
  text?: string
  error?: string
  sessionId?: string
}> {
  const id = String(turnId || '').trim()
  if (!id) return { ok: false, error: 'turnId_required' }
  const env = await rpc(ref, 'state', {
    spaceId: ref.spaceId,
    bindKey: ref.bindKey,
    turnId: id,
  })
  if (!env.ok) {
    return { ok: false, error: String(env.body.error || 'poll_failed') }
  }
  const turn = env.body.turn as
    | { status?: string; text?: string; error?: string; sessionId?: string }
    | null
    | undefined
  if (!turn || typeof turn !== 'object') {
    return { ok: true, status: 'unknown' }
  }
  return {
    ok: true,
    status: String(turn.status || ''),
    text: turn.text != null ? String(turn.text) : undefined,
    error: turn.error != null ? String(turn.error) : undefined,
    sessionId: turn.sessionId != null ? String(turn.sessionId) : undefined,
  }
}

export type NodeHistoryMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  segmentStart?: boolean
  sessionId?: string
}

export type NodeHistoryResult =
  | {
      ok: true
      messages: NodeHistoryMessage[]
      nextBefore: number | null
      sessionId?: string
    }
  | { ok: false; error: string }

/** One page of the menu session log. The node does not keep a second transcript. */
export async function loadNodeScopeHistory(
  ref: NodeScopeChatRef,
  before?: number | null,
): Promise<NodeHistoryResult> {
  const env = await rpc(ref, 'history', {
    spaceId: ref.spaceId,
    bindKey: ref.bindKey,
    ...(before != null ? { before } : {}),
  })
  if (!env.ok) {
    return { ok: false, error: String(env.body.error || 'history_failed') }
  }
  const raw = Array.isArray(env.body.messages) ? env.body.messages : []
  const messages: NodeHistoryMessage[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const item = row as Record<string, unknown>
    const role = item.role === 'user' ? 'user' : item.role === 'assistant' ? 'assistant' : ''
    const createdAt = Number(item.createdAt || 0)
    if (!role || !Number.isFinite(createdAt) || createdAt <= 0) continue
    messages.push({
      id: String(item.id || `${createdAt}:${role}`),
      role,
      content: String(item.content || ''),
      createdAt,
      segmentStart: Boolean(item.segmentStart),
      sessionId: item.sessionId != null ? String(item.sessionId) : undefined,
    })
  }
  const nextRaw = env.body.nextBefore
  const nextBefore =
    nextRaw == null || nextRaw === ''
      ? null
      : Number(nextRaw)
  return {
    ok: true,
    messages,
    nextBefore: nextBefore != null && Number.isFinite(nextBefore) ? nextBefore : null,
    sessionId: String(env.body.sessionId || '').trim() || undefined,
  }
}

/** Local voice-chat key must never equal a node session id (negative contract). */
export function isLocalVoiceChatAuthority(sessionId: string | null | undefined): boolean {
  const id = String(sessionId || '').trim()
  if (!id) return false
  return id === 'sepzok.voice.chat' || id.startsWith('local:')
}
