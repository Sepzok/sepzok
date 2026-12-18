/**
 * DEV / CDP mine-environment probe actions.
 */

const mineEnvPeerCatalog = new Map<string, import('../../../src/lib/environment/types.ts').EnvironmentCatalogRow[]>()

export async function hostProbeMineEnv(
  action: string,
  body: Record<string, unknown> = {},
): Promise<{ ok: true; [k: string]: unknown } | { ok: false; error: string }> {
  try {
    if (import.meta.env.DEV !== true) {
      return { ok: false, error: 'DEV only' }
    }
    const act = String(action || '').trim()
    const {
      setPeerCatalogTestOverride,
      setPeerInvokeTestHooks,
      listMergedMineEnvironmentCapabilities,
      invokeInEnvironment,
      listMinePeerOrigins,
    } = await import('../../../src/lib/environment/index.ts')

    if (act === 'resetHooks') {
      mineEnvPeerCatalog.clear()
      setPeerCatalogTestOverride(null)
      setPeerInvokeTestHooks(null)
      const { setHostCapabilityMeshTestHooks } = await import('../../../src/lib/environment/index.ts')
      setHostCapabilityMeshTestHooks(null)
      return { ok: true }
    }
    if (act === 'seedPeerCatalog') {
      const origin = String(body.origin || '').trim().replace(/\/+$/, '')
      const packageKey = String(body.packageKey || '').trim()
      const name = String(body.name || packageKey || 'peer-app').trim()
      const actions = Array.isArray(body.actions)
        ? body.actions.map((x) => String(x).trim()).filter(Boolean)
        : []
      if (!origin || !packageKey || !actions.length) {
        return { ok: false, error: 'origin, packageKey, actions required' }
      }
      mineEnvPeerCatalog.set(origin, [
        {
          packageKey,
          name,
          exportable: true,
          actions,
          offline: false,
          peerId: origin,
        },
      ])
      setPeerCatalogTestOverride((bondId) => {
        const o = bondId.trim().replace(/\/+$/, '')
        return mineEnvPeerCatalog.get(o) ?? null
      })
      return { ok: true, origin, packageKey, actions }
    }
    if (act === 'listMerged') {
      const { loadLightAppApps } = await import('../../../src/lib/capability/lightAppInvoke.ts')
      const rows = await listMergedMineEnvironmentCapabilities({
        localApps: await loadLightAppApps(),
      })
      return {
        ok: true,
        rows: rows.map((r) => ({
          envId: r.envId,
          connectionId: r.connectionId,
          name: r.name,
          connectionLabel: r.connectionLabel,
        })),
        minePeers: listMinePeerOrigins(),
      }
    }
    if (act === 'invokePeer') {
      const envId = String(body.envId || '').trim()
      const packageKey = String(body.packageKey || '').trim()
      const actionOrPortId = String(
        body.actionOrPortId || body.name || '',
      ).trim()
      if (!envId || !packageKey || !actionOrPortId) {
        return { ok: false, error: 'envId, packageKey, actionOrPortId required' }
      }
      let invoked = false
      setPeerInvokeTestHooks({
        forceAvailable: true,
        invoke: () => {
          invoked = true
        },
      })
      try {
        const result = await invokeInEnvironment({
          envId,
          packageKey,
          actionOrPortId,
          payload: body.payload,
        })
        return { ok: true, result, invoked }
      } finally {
        setPeerInvokeTestHooks({ forceAvailable: true })
      }
    }
    const {
      setHostCapabilityMeshTestHooks,
      resolveHostCapabilitySlotNoPick,
      loadMineHostSharePrefs,
      saveMineHostSharePrefs,
    } = await import('../../../src/lib/environment/index.ts')
    const { callHostCapability } = await import('../../../src/lib/meshBridge.ts')
    if (act === 'resetHostMesh') {
      setHostCapabilityMeshTestHooks(null)
      return { ok: true }
    }
    if (act === 'seedHostMesh') {
      type Slot = import('../../../src/lib/meshBridge.ts').HostCapabilitySlot
      const localReady = (body.localReady || {}) as Partial<
        Record<Slot, boolean>
      >
      const peerOrigin = String(body.peerOrigin || '').trim().replace(/\/+$/, '')
      const slots = Array.isArray(body.slots)
        ? (body.slots as { slot: string; ready?: boolean }[])
        : []
      /** Multi-peer: body.peers = [{ origin, slots: [{ slot, ready? }] }] */
      const peersBody = Array.isArray(body.peers)
        ? (body.peers as {
            origin?: string
            slots?: { slot: string; ready?: boolean }[]
          }[])
        : []
      let peerAdverts: Partial<
        Record<string, { slot: Slot; ready: boolean }[]>
      > | undefined
      if (peersBody.length) {
        peerAdverts = {}
        for (const p of peersBody) {
          const o = String(p.origin || '')
            .trim()
            .replace(/\/+$/, '')
          const sl = Array.isArray(p.slots) ? p.slots : []
          if (!o || !sl.length) continue
          peerAdverts[o] = sl.map((s) => ({
            slot: s.slot as Slot,
            ready: s.ready !== false,
          }))
        }
        if (Object.keys(peerAdverts).length === 0) peerAdverts = undefined
      } else if (peerOrigin && slots.length) {
        peerAdverts = {
          [peerOrigin]: slots.map((s) => ({
            slot: s.slot as Slot,
            ready: s.ready !== false,
          })),
        }
      }
      setHostCapabilityMeshTestHooks({
        localReady,
        peerAdverts,
        hostRpc: (opts) => {
          if (String(opts.method).startsWith('hostSession.')) {
            return {
              ok: true,
              status: 200,
              body: {
                sessionId: 'hs_e2e',
                slot: opts.slot,
                consented: true,
              },
            }
          }
          // Mic oneshot after consent — mirror wire gate (consented sessionId required).
          if (
            opts.slot === 'speech.mic' &&
            (opts.method === 'oneshot' || opts.method === 'snapshot')
          ) {
            const sid =
              opts.body && typeof opts.body.sessionId === 'string'
                ? opts.body.sessionId.trim()
                : ''
            if (!sid || !sid.startsWith('hs_')) {
              return {
                ok: false,
                status: 403,
                body: { error: 'consent_required', code: 'consent_required' },
              }
            }
            return {
              ok: true,
              status: 200,
              body: {
                audioBase64:
                  'UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=',
                sampleRate: 16_000,
                format: 'wav',
                method: opts.method,
                slot: opts.slot,
              },
            }
          }
          // Camera still JPEG after consent (host-session + frame).
          if (
            opts.slot === 'device.camera' &&
            (opts.method === 'frame' ||
              opts.method === 'oneshot' ||
              opts.method === 'snapshot')
          ) {
            const sid =
              opts.body && typeof opts.body.sessionId === 'string'
                ? opts.body.sessionId.trim()
                : ''
            if (!sid || !sid.startsWith('hs_')) {
              return {
                ok: false,
                status: 403,
                body: { error: 'consent_required', code: 'consent_required' },
              }
            }
            return {
              ok: true,
              status: 200,
              body: {
                // 1×1 JPEG
                imageBase64:
                  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGcP//Z',
                mime: 'image/jpeg',
                maxShortSide: 720,
                format: 'jpeg',
                method: opts.method,
                slot: opts.slot,
              },
            }
          }
          return {
            ok: true,
            status: 200,
            body: { text: 'mesh-e2e', method: opts.method, slot: opts.slot },
          }
        },
        forceReplica: true,
      })
      return {
        ok: true,
        peerOrigin,
        slots: slots.map((s) => s.slot),
        peerCount: peerAdverts ? Object.keys(peerAdverts).length : 0,
      }
    }
    if (act === 'resolveSlot') {
      const slot = String(body.slot || 'chat.reply').trim()
      const resolved = await resolveHostCapabilitySlotNoPick(
        slot as import('../../../src/lib/meshBridge.ts').HostCapabilitySlot,
      )
      return { ok: true, resolved }
    }
    if (act === 'hostRpc') {
      const peerOrigin = String(body.peerOrigin || '').trim()
      const slot = String(body.slot || 'chat.reply').trim()
      const method = String(body.method || 'status').trim()
      const result = await callHostCapability({
        id: slot,
        method,
        target: peerOrigin,
        body: (body.body as Record<string, unknown>) || {},
      })
      return { ok: true, result }
    }
    if (act === 'hostSession') {
      const peerOrigin = String(body.peerOrigin || '').trim()
      const op = String(body.op || 'open').trim() as 'open' | 'close' | 'status'
      const slot = String(body.slot || 'speech.mic').trim()
      const result = await callHostCapability({
        id: slot,
        method: op,
        target: peerOrigin,
        body: body.sessionId ? { sessionId: String(body.sessionId) } : {},
      })
      return { ok: true, result }
    }
    if (act === 'getShare') {
      return { ok: true, prefs: loadMineHostSharePrefs() }
    }
    if (act === 'setShare') {
      const prefs = saveMineHostSharePrefs({
        allowCompute:
          typeof body.allowCompute === 'boolean'
            ? body.allowCompute
            : undefined,
        allowSensors:
          typeof body.allowSensors === 'boolean'
            ? body.allowSensors
            : undefined,
        allowSession:
          typeof body.allowSession === 'boolean'
            ? body.allowSession
            : undefined,
      })
      return { ok: true, prefs }
    }
    if (act === 'showDevicePick') {
      const { requestMineDevicePick } = await import('../../../src/lib/meshBridge.ts')
      const candidates = Array.isArray(body.candidates)
        ? (body.candidates as { origin: string; deviceName: string }[])
        : []
      const slot = String(body.slot || 'chat.reply').trim() as import('../../../src/lib/meshBridge.ts').HostCapabilitySlot
      // Fire-and-forget so e2e can screenshot the modal; resolve ignored.
      // force: always show even if sticky prefer would skip.
      void requestMineDevicePick(slot, candidates, { force: true })
      return { ok: true, shown: candidates.length > 0 }
    }
    if (act === 'showSensorConsent') {
      const { requestMineSensorConsent } = await import('../../../src/lib/meshBridge.ts')
      const slot =
        String(body.slot || 'speech.mic').trim() === 'device.camera'
          ? ('device.camera' as const)
          : ('speech.mic' as const)
      void requestMineSensorConsent({
        slot,
        sessionId: String(body.sessionId || 'hs_probe'),
      })
      return { ok: true, shown: true }
    }
    if (act === 'completeDevicePick') {
      const { completeMineDevicePick } = await import('../../../src/lib/meshBridge.ts')
      completeMineDevicePick(
        body.origin == null ? null : String(body.origin),
      )
      return { ok: true }
    }
    if (act === 'noteSlotActive') {
      const { noteMineSlotActive } = await import('../../../src/lib/meshBridge.ts')
      const slot = String(body.slot || 'speech.asr').trim() as import('../../../src/lib/meshBridge.ts').HostCapabilitySlot
      noteMineSlotActive({
        slot,
        deviceName: String(body.deviceName || 'Desk'),
        origin: String(body.origin || ''),
        showSwitch: body.showSwitch !== false,
      })
      return { ok: true }
    }
    if (act === 'switchDevice') {
      const { requestSwitchMineDevice } = await import('../../../src/lib/meshBridge.ts')
      const slot = String(body.slot || 'speech.asr').trim() as import('../../../src/lib/meshBridge.ts').HostCapabilitySlot
      // Fire-and-forget so e2e can screenshot the forced pick modal.
      void requestSwitchMineDevice(slot)
      return { ok: true }
    }
    if (act === 'completeSensorConsent') {
      const { completeMineSensorConsent } = await import('../../../src/lib/meshBridge.ts')
      completeMineSensorConsent(body.allowed === true)
      return { ok: true }
    }
    return { ok: false, error: `unknown mineEnv action: ${act}` }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * DEV: operator → node dual-mode chat via workspace host-rpc (bindKey).
 * Actions: installRpcMock | clearRpcMock | openScopedChat | ensure | ask
 */
