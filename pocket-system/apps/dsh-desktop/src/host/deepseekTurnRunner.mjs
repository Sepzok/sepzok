/**
 * Cordis-backed DeepSeek turn runner for the workspace bridge.
 * Uses dsh-agent-loop agents — never external-tools / Agent Beat.
 *
 * Soft services (agents / llm / sessionProjections) are read via
 * `ctx.reflect.get(name, false)` so the Host plugin can inject only
 * `sessions` and still listen; missing DeepSeek fails visible on ensure/ask.
 */

import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { compactMenuGapIfDue } from './menuChatGap.mjs'
import { isMenuBindKey } from './menuChatOwner.mjs'

/**
 * Plugin is linked from the app repo; Node resolves imports from that file URL,
 * so bare `@deepseek-ai/dsh-llm` fails. Load from the Host/DSH install instead.
 */
/** Register the material request if the live agent exposes a tool table. */
function attachMaterialRequest(agent) {
  const spec = {
    name: 'request_material',
    description:
      'Ask the phone for a photo or recording. The node posts a todo; it does not dial the phone.',
    parameters: {
      type: 'object',
      properties: { purpose: { type: 'string' } },
    },
  }
  if (agent && typeof agent.registerTool === 'function') {
    agent.registerTool(spec)
    return
  }
  if (agent && agent.tools && typeof agent.tools.set === 'function') {
    agent.tools.set(spec.name, spec)
  }
}

function loadCreateUserMessage() {
  const roots = [
    process.env.DSH_PACKAGE_ROOT,
    '/opt/homebrew/lib/node_modules/@deepseek-ai/dsh',
    '/usr/local/lib/node_modules/@deepseek-ai/dsh',
    join(
      '/Applications/DeepSeek Harness.app/Contents/Resources/app.asar.unpacked/dsh',
    ),
  ].filter(Boolean)
  for (const root of roots) {
    const pkg = join(String(root), 'package.json')
    if (!existsSync(pkg)) continue
    try {
      const req = createRequire(pkg)
      const mod = req('@deepseek-ai/dsh-llm')
      if (typeof mod.createUserMessage === 'function') return mod.createUserMessage
    } catch {
      /* try next */
    }
  }
  throw new Error('dsh_llm_unavailable')
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} name
 */
function softService(ctx, name) {
  try {
    const direct = ctx[name]
    if (direct != null) return direct
  } catch {
    /* not in this fiber's inject */
  }
  try {
    if (ctx?.reflect && typeof ctx.reflect.get === 'function') {
      return ctx.reflect.get(name, false)
    }
  } catch {
    /* ignore */
  }
  return undefined
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {ReturnType<import('./workspaceBridgeStore.mjs').createWorkspaceBridgeStore>} store
 */
export function createDeepSeekTurnRunner(ctx, store) {
  /** @type {Map<string, { handle?: { agent: any, dispose: () => Promise<void> }, agent?: any }>} */
  const live = new Map()

  /**
   * Register as approval answerer for agents we own.
   * Parks decision until phone resolves via /v1/resolve.
   */
  function installApprovalAnswerer() {
    if (typeof ctx.on !== 'function') return () => {}
    return ctx.on(
      'approval/request',
      async (req, next) => {
        const agentId = String(req?.agent?.id || req?.agentId || '').trim()
        let turnId = ''
        for (const [tid, row] of live.entries()) {
          const id = String(row.agent?.id || row.handle?.agent?.id || '')
          if (id && id === agentId) {
            turnId = tid
            break
          }
        }
        if (!turnId) return next()
        const tool = String(
          req?.tool?.name || req?.toolName || req?.tool || 'tool',
        )
        const reason = String(req?.reason || req?.message || tool)
        const kind = tool === 'request_material' ? 'material' : 'approval'
        store.patchTurn(turnId, { status: 'pending' })
        const outcome = await store.waitApproval({
          turnId,
          sessionId: agentId,
          tool,
          reason,
          kind,
          purpose: kind === 'material' ? reason : '',
        })
        return outcome
      },
      true,
    )
  }

  const disposeAnswerer = installApprovalAnswerer()

  /**
   * Prefer an existing DeepSeek agent whose session cwd matches.
   * @param {{ spaceId: string, cwd: string }} opts
   */
  async function resolveDeepSeekRoute(opts) {
    const wantCwd = String(opts.cwd || '').trim()
    const agents = softService(ctx, 'agents')
    const sessionProjections = softService(ctx, 'sessionProjections')
    const llm = softService(ctx, 'llm')
    const listAgents =
      agents && typeof agents.list === 'function'
        ? () => agents.list()
        : agents && typeof agents.values === 'function'
          ? () => [...agents.values()]
          : null
    if (!listAgents) {
      return {
        ok: false,
        error: 'agents_unavailable',
        hint: 'Host 未加载 dsh-agent-loop；请在 DeepSeek Harness 中打开该空间',
      }
    }

    /** @type {Array<{ sessionId: string, provider: string, model: string, cwd: string }>} */
    const matches = []
    for (const agent of listAgents()) {
      try {
        const session = agent.session
        const options = agent.options || {}
        const provider = String(options.provider || '').trim()
        const model = String(options.model || '').trim()
        if (!/^deepseek$/i.test(provider) && !/^deepseek-/i.test(provider)) {
          continue
        }
        let cwd = ''
        if (session?.header?.cwd) cwd = String(session.header.cwd).trim()
        if (!cwd && sessionProjections && session) {
          try {
            const recorded = sessionProjections.stateOf(
              session,
              'workingDirectory',
            )
            if (recorded) cwd = String(recorded).trim()
          } catch {
            /* ignore */
          }
        }
        if (wantCwd && cwd && cwd !== wantCwd) continue
        if (!cwd) continue
        matches.push({
          sessionId: String(agent.id),
          provider,
          model,
          cwd,
        })
      } catch {
        /* skip */
      }
    }

    if (matches.length === 0) {
      // No live DeepSeek agent for this cwd → create with standard preset later.
      if (wantCwd && llm && typeof llm.listModels === 'function') {
        const providerIds = [
          'deepseek-official',
          'deepseek',
          'deepseek-api-key',
        ]
        for (const providerId of providerIds) {
          try {
            const models = await llm.listModels(providerId)
            const first = Array.isArray(models) && models[0]
            if (!first) continue
            const modelId = String(first.id || first.name || '').trim()
            if (!modelId) continue
            return {
              ok: true,
              sessionId: '',
              provider: providerId,
              model: modelId,
              cwd: wantCwd,
              create: true,
            }
          } catch {
            /* try next provider id */
          }
        }
      }
      const live = listAgents().length
      return {
        ok: false,
        error: 'no_deepseek_session',
        hint: '在 DSH 中为该工作区打开会话并选择 DeepSeek 模型',
        liveAgents: live,
        llm: Boolean(llm),
      }
    }

    // Prefer exact cwd match; else first DeepSeek
    const hit =
      (wantCwd && matches.find((m) => m.cwd === wantCwd)) || matches[0]
    return { ok: true, ...hit, create: !hit.sessionId }
  }

  /**
   * Collect assistant text from session events / projection.
   * @param {any} agent
   */
  function readAssistantText(agent) {
    try {
      const session = agent.session
      if (!session) return ''
      const events =
        typeof session.events === 'function'
          ? session.events()
          : session.log || []
      const list = Array.isArray(events) ? events : [...(events || [])]
      /** @type {string[]} */
      const parts = []
      for (const ev of list) {
        const type = ev?.type || ev?.kind
        const msg = ev?.message || ev?.data?.message || ev
        if (
          type === 'assistant/message' ||
          msg?.role === 'assistant' ||
          (ev?.type === 'session/event' && msg?.role === 'assistant')
        ) {
          const content = msg?.content
          if (Array.isArray(content)) {
            for (const block of content) {
              if (block?.type === 'text' && block.text) parts.push(block.text)
            }
          } else if (typeof content === 'string') {
            parts.push(content)
          }
        }
      }
      return parts.join('\n').trim()
    } catch {
      return ''
    }
  }

  /**
   * @param {{
   *   turnId: string,
   *   spaceId: string,
   *   cwd: string,
   *   prompt: string,
   *   sessionId?: string,
   *   provider?: string,
   *   model?: string,
   * }} opts
   */
  /** Live agents created for a menu before the first turn. */
  const held = new Map()

  /**
   * @param {any} agents
   * @param {string} sessionId
   * @param {{ cwd: string, provider: string, model: string }} opts
   */
  async function openAgentById(agents, sessionId, opts) {
    const heldHandle = held.get(sessionId)
    if (heldHandle?.agent) return { agent: heldHandle.agent, handle: null }
    if (typeof agents.list === 'function') {
      for (const liveAgent of agents.list()) {
        const liveId = String(liveAgent?.id || liveAgent?.sessionId || '').trim()
        if (liveId && liveId === sessionId) return { agent: liveAgent, handle: null }
      }
    }
    if (typeof agents.resume !== 'function') return null
    const presets = softService(ctx, 'agentPresets')
    const handle = await agents.resume({
      resumeSessionId: sessionId,
      agentOptions: { provider: opts.provider, model: opts.model },
      setup: async (agentCtx) => {
        const ap =
          softService(agentCtx, 'agentPresets') ||
          presets ||
          softService(ctx, 'agentPresets')
        if (!ap || typeof ap.mount !== 'function') {
          throw new Error('agent_presets_unavailable')
        }
        await ap.mount(agentCtx, 'standard')
      },
    })
    return { agent: handle.agent, handle }
  }

  /**
   * New menu session. Not registered until the first message.
   * @param {{ cwd: string, provider?: string, model?: string }} opts
   */
  async function createMenuSession(opts) {
    const cwd = String(opts.cwd || '').trim()
    const provider = String(opts.provider || 'deepseek').trim()
    const model = String(opts.model || 'deepseek-chat').trim()
    const agents = softService(ctx, 'agents')
    if (!agents || typeof agents.create !== 'function') {
      return { ok: false, error: 'agents_unavailable' }
    }
    if (!cwd) return { ok: false, error: 'cwd_required' }
    const sessionId = `sepzok-ws-${randomUUID()}`
    const presets = softService(ctx, 'agentPresets')
    const handle = await agents.create({
      sessionId,
      meta: { cwd, agentPreset: 'standard' },
      agentOptions: { provider, model },
      setup: async (agentCtx) => {
        const ap =
          softService(agentCtx, 'agentPresets') ||
          presets ||
          softService(ctx, 'agentPresets')
        if (!ap || typeof ap.mount !== 'function') {
          throw new Error('agent_presets_unavailable')
        }
        await ap.mount(agentCtx, 'standard')
      },
    })
    held.set(sessionId, handle)
    return { ok: true, sessionId }
  }

  /**
   * @param {string} sessionId
   */
  async function readSessionEvents(sessionId) {
    const id = String(sessionId || '').trim()
    if (!id) return []
    const agents = softService(ctx, 'agents')
    if (!agents) throw new Error('agents_unavailable')
    const opened = await openAgentById(agents, id, {
      cwd: '',
      provider: 'deepseek',
      model: 'deepseek-chat',
    })
    if (!opened?.agent) return []
    try {
      const raw =
        typeof opened.agent.session?.events === 'function'
          ? opened.agent.session.events()
          : []
      const events = Array.isArray(raw) ? raw : [...(raw || [])]
      return events.map((ev) => ({ ...ev, sessionId: id }))
    } finally {
      if (opened.handle) {
        try {
          await opened.handle.dispose()
        } catch {
          /* ignore */
        }
      }
    }
  }

  async function startTurn(opts) {
    const turnId = opts.turnId
    const cwd = String(opts.cwd || '').trim()
    const prompt = String(opts.prompt || '').trim()
    const provider = String(opts.provider || 'deepseek').trim()
    const model = String(opts.model || 'deepseek-chat').trim()
    if (!/^deepseek/i.test(provider)) {
      store.patchTurn(turnId, {
        status: 'error',
        error: 'model_not_deepseek',
      })
      return
    }
    if (!cwd) {
      store.patchTurn(turnId, { status: 'error', error: 'cwd_required' })
      return
    }

    const agents = softService(ctx, 'agents')
    if (!agents) {
      store.patchTurn(turnId, { status: 'error', error: 'agents_unavailable' })
      return
    }

    let agent = null
    let handle = null
    const menuTurn = isMenuBindKey(opts.bindKey)
    const requestedId = String(opts.sessionId || '').trim()
    if (menuTurn) {
      // Menu identity is the session id, not whichever live agent shares the cwd.
      if (!requestedId) {
        store.patchTurn(turnId, { status: 'error', error: 'session_missing' })
        return
      }
      const opened = await openAgentById(agents, requestedId, { cwd, provider, model })
      if (!opened?.agent) {
        store.patchTurn(turnId, { status: 'error', error: 'session_resume_failed' })
        return
      }
      agent = opened.agent
      handle = opened.handle
    } else if (typeof agents.list === 'function') {
      // Only reuse a *live* agent that already has a DeepSeek provider for this cwd
      // (opened in Harness UI). Disk session ids without tools must not be forced.
      for (const liveAgent of agents.list()) {
        try {
          const options = liveAgent.options || {}
          const providerLive = String(options.provider || '').trim()
          if (!/^deepseek/i.test(providerLive)) continue
          const session = liveAgent.session
          const liveCwd = String(session?.header?.cwd || '').trim()
          if (liveCwd && liveCwd === cwd) {
            agent = liveAgent
            break
          }
        } catch {
          /* skip */
        }
      }
    }

    if (!agent && !menuTurn) {
      if (typeof agents.create !== 'function') {
        store.patchTurn(turnId, { status: 'error', error: 'agents_unavailable' })
        return
      }
      // Fresh workbench agent: mount `standard` preset so fs/bash tools exist.
      const sessionId = `sepzok-ws-${randomUUID()}`
      const presets = softService(ctx, 'agentPresets')
      handle = await agents.create({
        sessionId,
        meta: { cwd, agentPreset: 'standard' },
        agentOptions: { provider, model },
        setup: async (agentCtx) => {
          const ap =
            softService(agentCtx, 'agentPresets') ||
            presets ||
            softService(ctx, 'agentPresets')
          if (!ap || typeof ap.mount !== 'function') {
            throw new Error('agent_presets_unavailable')
          }
          await ap.mount(agentCtx, 'standard')
        },
      })
      agent = handle.agent
    }

    live.set(turnId, { handle, agent })

    const createUserMessage = loadCreateUserMessage()
    const message = createUserMessage({
      content: [{ type: 'text', text: prompt }],
      source: { kind: 'user' },
    })
    attachMaterialRequest(agent)
    if (menuTurn) {
      const compaction = softService(ctx, 'compaction')
      try {
        await compactMenuGapIfDue(agent, {
          now: Date.now(),
          compactNow:
            compaction && typeof compaction.compactNow === 'function'
              ? (liveAgent) => compaction.compactNow(liveAgent)
              : undefined,
        })
      } catch (err) {
        if (handle) {
          try {
            await handle.dispose()
          } catch {
            /* ignore */
          }
        }
        throw err
      }
      if (typeof opts.onAccepted === 'function') {
        await opts.onAccepted(requestedId || String(agent.id || agent.sessionId || ''))
      }
    }
    agent.followup(message)

    // Poll until idle or cancelled (do not block host-rpc — bridge HTTP already async)
    const started = Date.now()
    const maxMs = 10 * 60 * 1000
    while (Date.now() - started < maxMs) {
      const turn = store.getTurn(turnId)
      if (!turn || turn.status === 'cancelled') {
        try {
          agent.cancel?.({ kind: 'user' }, {})
        } catch {
          /* ignore */
        }
        break
      }
      if (turn.status === 'pending') {
        await new Promise((r) => setTimeout(r, 400))
        continue
      }
      const status = String(agent.status || '')
      const text = readAssistantText(agent)
      if (text) store.patchTurn(turnId, { text })
      if (status === 'idle' || status === 'disposed') {
        store.patchTurn(turnId, {
          status: 'done',
          text: text || store.getTurn(turnId)?.text || '',
        })
        break
      }
      try {
        await Promise.race([
          agent.whenIdle?.() || new Promise((r) => setTimeout(r, 800)),
          new Promise((r) => setTimeout(r, 800)),
        ])
      } catch {
        await new Promise((r) => setTimeout(r, 400))
      }
      const again = readAssistantText(agent)
      if (again) store.patchTurn(turnId, { text: again })
      if (String(agent.status || '') === 'idle') {
        store.patchTurn(turnId, {
          status: 'done',
          text: again || store.getTurn(turnId)?.text || '',
        })
        break
      }
    }

    const final = store.getTurn(turnId)
    if (final && final.status === 'running') {
      store.patchTurn(turnId, {
        status: 'error',
        error: 'turn_timeout',
      })
    }
    live.delete(turnId)
    if (handle) {
      try {
        await handle.dispose()
      } catch {
        /* ignore */
      }
    }
  }

  async function cancelTurn(turnId) {
    const row = live.get(String(turnId || '').trim())
    if (!row) return
    try {
      row.agent?.cancel?.({ kind: 'user' }, {})
    } catch {
      /* ignore */
    }
  }

  return {
    resolveDeepSeekRoute,
    startTurn,
    cancelTurn,
    createMenuSession,
    readSessionEvents,
    dispose() {
      try {
        disposeAnswerer?.()
      } catch {
        /* ignore */
      }
      for (const handle of held.values()) {
        try {
          handle?.dispose?.()
        } catch {
          /* ignore */
        }
      }
      held.clear()
    },
  }
}

/**
 * Test double runner — does not call real DeepSeek (unit contract only).
 * Production Host must use createDeepSeekTurnRunner.
 */
export function createTestTurnRunner(store, hooks = {}) {
  return {
    async resolveDeepSeekRoute({ cwd }) {
      if (hooks.failRoute) {
        return { ok: false, error: String(hooks.failRoute) }
      }
      const path = String(cwd || hooks.cwd || '').trim()
      if (!path) return { ok: false, error: 'cwd_required' }
      return {
        ok: true,
        sessionId: 'test-session',
        provider: 'deepseek',
        model: 'deepseek-chat',
        cwd: path,
      }
    },
    async createMenuSession() {
      if (hooks.createMenuSession) return hooks.createMenuSession()
      hooks._menuSeq = (hooks._menuSeq || 0) + 1
      return { ok: true, sessionId: `menu-sess-${hooks._menuSeq}` }
    },
    async readSessionEvents(sessionId) {
      if (hooks.readSessionEvents) return hooks.readSessionEvents(sessionId)
      return []
    },
    async startTurn(opts) {
      const { turnId, prompt, cwd } = opts
      if (typeof opts.onAccepted === 'function') await opts.onAccepted(opts.sessionId)
      if (hooks.onStart) await hooks.onStart({ turnId, prompt, cwd, sessionId: opts.sessionId, bindKey: opts.bindKey })
      if (hooks.material) {
        store.patchTurn(turnId, { status: 'pending' })
        const purpose = String(hooks.material.purpose || '拍照')
        const outcome = await store.waitApproval({
          turnId,
          sessionId: 'test-session',
          tool: 'request_material',
          reason: purpose,
          kind: 'material',
          purpose,
        })
        if (outcome !== 'allowed-once') {
          store.patchTurn(turnId, {
            status: 'error',
            error: 'material_rejected',
          })
          return
        }
      }
      if (hooks.writeFile) {
        const { writeWorkspaceFile } = await import('./workspacePaths.mjs')
        const rel = String(hooks.writeFile.rel || 'note.txt')
        const text = String(hooks.writeFile.text || '')
        await writeWorkspaceFile(cwd, rel, Buffer.from(text, 'utf8'))
        store.noteTurnFile(turnId, rel)
      }
      if (hooks.pending) {
        store.patchTurn(turnId, { status: 'pending' })
        const outcome = await store.waitApproval({
          turnId,
          sessionId: 'test-session',
          tool: 'write_file',
          reason: hooks.pendingReason || 'write agent-bench/note.txt',
          kind: 'approval',
        })
        if (outcome !== 'allowed-once') {
          store.patchTurn(turnId, {
            status: 'error',
            error: 'approval_rejected',
          })
          return
        }
      }
      const text =
        typeof hooks.reply === 'function'
          ? await hooks.reply({ turnId, prompt, cwd })
          : String(hooks.reply || `ok:${prompt}`)
      store.patchTurn(turnId, { status: 'done', text })
    },
    async cancelTurn(turnId) {
      store.patchTurn(turnId, { status: 'cancelled' })
    },
    dispose() {},
  }
}
