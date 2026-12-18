/**
 * Cloud API facade + self-hosted slot backends (official backend ships in commercial).
 */
import { listCloudFnBackendExtras } from '../../../src/lib/capability/cloudFnBackends.ts'
import {
  getBackendSessionToken,
  listSignedInBackendIds,
} from '../../../src/lib/cloud/backendSessions.ts'
import {
  getActiveCloudBackendId,
  listSelfhostServers,
  resolveBackendApiBase,
  resolveServiceApiBase,
  selfhostBackendId,
  subscribeServiceProfile,
  type SelfhostServer,
} from '../../../src/lib/cloud/serviceProfile.ts'
import {
  registerHostPlugin,
  type HostPluginDefinition,
} from '../../../src/lib/capability/context.ts'
import { appendFacadeLog } from '../../../src/lib/capability/facadeLog.ts'
import type {
  CloudApiFacade,
  CloudApiRequestParams,
  CloudFnAcl,
  CloudFnBackend,
  CloudFnPublic,
  PairInboxDigestItem,
} from '../../../src/lib/capability/cloudApiContract.ts'
import { HOST_PLUGINS, HOST_SPACES } from '../../../src/lib/capability/hostPlugins.ts'
import { catalogMetaForPluginId } from '../../../src/lib/capability/hostPluginMeta.ts'
import { HOST_SLOTS, registerSlotBackend, unregisterSlotBackend } from '../../../src/lib/capability/slots.ts'
import { invokeHostSlot, resolveWiredCloudBackendId } from '../../../src/lib/capability/slotRouter.ts'
import { notifyPairInboxPublishedIfPair } from '../../../src/lib/pairBridge.ts'
import { cloudApiOnlineSettingsContributions } from './host-units/cloud-api-online-settings.ts'

function cloudMeta(id: string) {
  const found = HOST_PLUGINS.find((p) => p.id === id)
  if (!found) throw new Error(`missing HOST_PLUGINS entry: ${id}`)
  return found
}

function activeSelfhostApiBase(): string | null {
  const id = getActiveCloudBackendId()
  if (!id || !id.startsWith('cloud-selfhost:')) return null
  return resolveBackendApiBase(id)
}

function requireSignedIn(backendId: string): void {
  if (getBackendSessionToken(backendId)) return
  if (getActiveCloudBackendId() === backendId) {
    return
  }
  throw new Error(`cloud.api: 请先在设置里登录 ${backendId}`)
}

async function invokeCloudRequest(
  apiBase: string | null,
  params: CloudApiRequestParams,
  backendId?: string,
): Promise<unknown> {
  if (!apiBase) {
    throw new Error('cloud.api: backend has no API base')
  }
  const { cloudRequest } = await import('../../../src/lib/cloud/index.ts')
  return cloudRequest(params.feature, params.path, {
    ...params.init,
    apiBase,
    backendId,
  })
}

function registerCloudBackend(
  id: string,
  resolveBase: () => string | null,
): void {
  const meta = cloudMeta('cloud-selfhost')
  registerHostPlugin({
    ...meta,
    id,
    catalog: catalogMetaForPluginId('cloud-selfhost'),
    settingsVisible: id === 'cloud-selfhost',
    slot: { id: HOST_SLOTS.cloudApi, policy: 'facade', role: 'backend' },
    ready: () => Boolean(resolveBase()),
    apply: (ctx) => {
      ctx.provide(meta.space, { id })
      registerSlotBackend({
        pluginId: id,
        slotId: HOST_SLOTS.cloudApi,
        ready: () => Boolean(resolveBase()),
        invoke: async (method, params) => {
          if (method === 'getApiBase') return resolveBase()
          if (method === 'request') {
            const req = params as CloudApiRequestParams
            return invokeCloudRequest(resolveBase(), req, id)
          }
          throw new Error(`cloud.api: unknown method ${method}`)
        },
      })
      ctx.effect(() => () => unregisterSlotBackend(id))
    },
  } as HostPluginDefinition)
}

function listFnBackends(): CloudFnBackend[] {
  const signed = new Set(listSignedInBackendIds())
  const selfhosts = listSelfhostServers().map((row: SelfhostServer) => {
    const id = selfhostBackendId(row.id)
    return {
      id,
      label: row.label || row.apiBase,
      kind: 'selfhost' as const,
      apiBase: row.apiBase,
      signedIn: signed.has(id),
    }
  })
  return [...listCloudFnBackendExtras(), ...selfhosts]
}

async function routedRequest<T>(
  backendId: string,
  params: CloudApiRequestParams,
): Promise<T> {
  const startedAt = Date.now()
  try {
    const base = resolveBackendApiBase(backendId)
    if (!base) {
      throw new Error(`cloud.api: ${backendId} 没有地址，请先在设置里添加`)
    }
    requireSignedIn(backendId)
    const out = await invokeCloudRequest(base, params, backendId)
    appendFacadeLog({
      scope: 'invoke',
      pluginId: 'cloud-api-facade',
      slotId: HOST_SLOTS.cloudApi,
      message: `${params.feature} ${params.path} ok ${Date.now() - startedAt}ms backend=${backendId}`,
    })
    return out as T
  } catch (err) {
    appendFacadeLog({
      scope: 'invoke',
      level: 'e',
      pluginId: 'cloud-api-facade',
      slotId: HOST_SLOTS.cloudApi,
      message: `${params.feature} ${params.path} fail ${Date.now() - startedAt}ms backend=${backendId}`,
      detail: err instanceof Error ? err.message : String(err ?? ''),
    })
    throw err
  }
}

function stampFn(row: Record<string, unknown>, backendId: string): CloudFnPublic {
  return {
    id: String(row.id || ''),
    name: String(row.name || ''),
    kind: row.kind === 'room' ? 'room' : row.kind === 'pair' ? 'pair' : 'rpc',
    appId: String(row.appId || ''),
    backendId,
    acl: {
      ownerInvoke: row.acl && typeof row.acl === 'object'
        ? (row.acl as CloudFnAcl).ownerInvoke !== false
        : true,
      inviteJoin: row.acl && typeof row.acl === 'object'
        ? (row.acl as CloudFnAcl).inviteJoin !== false
        : true,
    },
    owner: row.owner === true,
    createdAt: typeof row.createdAt === 'number' ? row.createdAt : undefined,
    updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : undefined,
  }
}

export function registerCloudApiPlugins(): void {
  registerCloudBackend('cloud-selfhost', activeSelfhostApiBase)
  for (const server of listSelfhostServers()) {
    const id = selfhostBackendId(server.id)
    registerCloudBackend(id, () => resolveBackendApiBase(id))
  }

  const facade = cloudMeta('cloud-api-facade')
  registerHostPlugin({
    ...facade,
    catalog: catalogMetaForPluginId('cloud-api-facade'),
    settingsVisible: false,
    slot: { id: HOST_SLOTS.cloudApi, policy: 'facade', role: 'facade' },
    contributions: [
      {
        point: 'ai.source',
        id: 'pocket-official',
        pluginId: 'cloud-api-facade',
        order: 10,
        aiSource: {
          kind: 'pocket_official',
          titleKey: 'settings.ai.channel.official',
        },
      },
      ...cloudApiOnlineSettingsContributions,
    ],
    ready: () => true,
    apply: (ctx) => {
      ctx.provide(HOST_SPACES.cloudApi, {
        getApiBase: resolveServiceApiBase,
        getBackendId: () => resolveWiredCloudBackendId(),
        request: async (params: CloudApiRequestParams) => {
          const backendId = params.backendId || resolveWiredCloudBackendId()
          if (!backendId) {
            throw new Error('cloud.api: no backend (offline)')
          }
          appendFacadeLog({
            scope: 'routing',
            pluginId: 'cloud-api-facade',
            slotId: HOST_SLOTS.cloudApi,
            message: `request ${params.feature}${params.path} backend=${backendId}`,
          })
          return invokeHostSlot(HOST_SLOTS.cloudApi, 'request', params, {
            preferredProviderId: backendId,
          })
        },
        listBackends: listFnBackends,
        publishFn: async (spec) => {
          const data = await routedRequest<{ fn: Record<string, unknown> }>(spec.backendId, {
            feature: 'cloud_fn',
            path: '/v1/fn',
            init: {
              method: 'POST',
              body: JSON.stringify({
                id: spec.id,
                name: spec.name,
                kind: spec.kind,
                appId: spec.appId,
                serviceAppId: spec.serviceAppId,
                pairId: spec.pairId,
                acl: spec.acl,
              }),
            },
          })
          const fn = stampFn(data.fn, spec.backendId)
          notifyPairInboxPublishedIfPair(spec.kind)
          return fn
        },
        listFns: async (opts = {}) => {
          const backends = opts.backendId
            ? [opts.backendId]
            : listFnBackends().filter((row) => row.signedIn).map((row) => row.id)
          const out: CloudFnPublic[] = []
          for (const backendId of backends) {
            const q = opts.appId ? `?appId=${encodeURIComponent(opts.appId)}` : ''
            const data = await routedRequest<{ fns: Record<string, unknown>[] }>(backendId, {
              feature: 'cloud_fn',
              path: `/v1/fn${q}`,
            })
            for (const row of data.fns || []) out.push(stampFn(row, backendId))
          }
          return out
        },
        discardFn: async (id, backendId) => {
          await routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}`,
            init: { method: 'DELETE' },
          })
        },
        invokeFn: (id, backendId, body) =>
          routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/invoke`,
            init: { method: 'POST', body: JSON.stringify(body || {}) },
          }),
        createRoom: (id, backendId, body) =>
          routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/rooms`,
            init: { method: 'POST', body: JSON.stringify(body || {}) },
          }),
        joinRoom: (id, backendId, inviteCode) =>
          routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/rooms/join`,
            init: { method: 'POST', body: JSON.stringify({ inviteCode }) },
          }),
        sendRoom: (id, backendId, roomId, text) =>
          routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/rooms/${encodeURIComponent(roomId)}/messages`,
            init: { method: 'POST', body: JSON.stringify({ text }) },
          }),
        pairOp: (id, backendId, body) =>
          routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/pair`,
            init: { method: 'POST', body: JSON.stringify(body || {}) },
          }),
        inboxDigest: async (backendId) => {
          const data = await routedRequest<{ items?: PairInboxDigestItem[] }>(backendId, {
            feature: 'cloud_fn',
            path: '/v1/fn/inbox-digest',
          })
          return { items: Array.isArray(data.items) ? data.items : [] }
        },
        pollRoom: (id, backendId, roomId, query) => {
          const qs = new URLSearchParams()
          if (query?.since) qs.set('since', query.since)
          if (query?.sinceAt) qs.set('sinceAt', String(query.sinceAt))
          const suffix = qs.toString() ? `?${qs}` : ''
          return routedRequest(backendId, {
            feature: 'cloud_fn',
            path: `/v1/fn/${encodeURIComponent(id)}/rooms/${encodeURIComponent(roomId)}/messages${suffix}`,
          })
        },
      } satisfies CloudApiFacade)
      ctx.effect(() =>
        subscribeServiceProfile(() => {
          void import('../../../src/lib/capability/kernel.ts').then((m) =>
            m.reconcileHostPluginsFromCache(),
          )
        }),
      )
    },
  } as HostPluginDefinition)
}