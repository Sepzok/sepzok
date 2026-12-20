import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { DB_SCHEMA_FILE } from './storeContract.ts'
import {
  handleStoreBridgeRequest,
  isStoreBridgeRequest,
  storeCapsFromApp,
} from './storeBridgeHost.ts'
import { installDurableTestVfs, resetDurableRuntime, bootMemoryTreeForTests } from '../durableStore/runtime.ts'
import { MemoryVfs } from '../durableStore/memoryVfs.ts'

describe('storeBridgeHost', () => {
  it('admits only sepzok-store request methods from the contract', () => {
    assert.equal(
      isStoreBridgeRequest({
        source: 'sepzok-store',
        type: 'request',
        id: 1,
        method: 'search',
        params: {},
      }),
      true,
    )
    assert.equal(
      isStoreBridgeRequest({
        source: 'sepzok-session',
        type: 'request',
        id: 1,
        method: 'search',
      }),
      false,
    )
    assert.equal(
      isStoreBridgeRequest({
        source: 'sepzok-store',
        type: 'request',
        id: 1,
        method: 'open',
      }),
      false,
    )
  })

  it('reads capability points from sepzok-store requests', () => {
    const caps = storeCapsFromApp({
      files: { [DB_SCHEMA_FILE]: '{"version":1,"collections":{}}' },
      requestedCapabilities: [
        {
          connectionId: 'sepzok-store',
          capabilities: ['store_read'],
        },
      ],
    })
    assert.deepEqual(caps, { read: true, write: false, blob: false })
  })

  it('denies store requests without caps before durable IO', async () => {
    const vfs = new MemoryVfs()
    installDurableTestVfs(vfs)
    resetDurableRuntime()
    await bootMemoryTreeForTests()
    const schema = {
      [DB_SCHEMA_FILE]: JSON.stringify({
        version: 1,
        collections: {
          notes: {
            fields: { title: { type: 'string', required: true } },
          },
        },
      }),
    }
    let vfsReads = 0
    const orig = vfs.readBytes.bind(vfs)
    vfs.readBytes = async (path) => {
      vfsReads += 1
      return orig(path)
    }
    await assert.rejects(
      () =>
        handleStoreBridgeRequest(
          {
            source: 'sepzok-store',
            type: 'request',
            id: 1,
            method: 'search',
            params: { collection: 'notes' },
          },
          {
            appId: 'app-deny',
            files: schema,
            caps: { read: false, write: false, blob: false },
          },
        ),
      (err: unknown) =>
        err instanceof Error &&
        (err as Error & { code?: string }).code === 'store_capability_denied',
    )
    assert.equal(vfsReads, 0)
    installDurableTestVfs(null)
    resetDurableRuntime()
  })
})

it('uses the same model contract in each isolated preview and the installed bridge', async () => {
  const { previewStore } = await import('../agent/previewStore.ts')
  const { install } = await import('../agent/nativePreviewStore.ts')
  function nativeSearch(version: 1 | undefined) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'window')
    const frame = { sepzok: { store: {} as { search: (params: unknown) => Promise<unknown> } } }
    try {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: frame })
      install(files[DB_SCHEMA_FILE], caps, version)
      return frame.sepzok.store.search
    } finally {
      if (original) Object.defineProperty(globalThis, 'window', original)
      else Reflect.deleteProperty(globalThis, 'window')
    }
  }
  const { hashInteractWorkspace } = await import('../agent/previewInteract.ts')
  const files = { [DB_SCHEMA_FILE]: JSON.stringify({
    version: 1, collections: { notes: { fields: { title: { type: 'string' } } } },
  }) }
  const permissions = [{ connectionId: 'sepzok-store', capabilities: ['store_read'] }]
  const caps = storeCapsFromApp({ files, requestedCapabilities: permissions })
  assert.notEqual(hashInteractWorkspace(files, 'index.html', permissions),
    hashInteractWorkspace(files, 'index.html', permissions, 1))
  await bootMemoryTreeForTests()
  try {
    for (const recordContractVersion of [undefined, 1] as const) {
      const handler = previewStore(files, permissions, recordContractVersion)
      assert.ok(handler)
      const search = nativeSearch(recordContractVersion)
      for (const params of [{ collection: 'notes' }, { model: 'notes' }]) {
        const request = { source: 'sepzok-store', type: 'request', id: 1, method: 'search', params } as const
        const preview = await new Promise<{ result?: unknown; code?: string }>(resolve => {
          const frame = { postMessage: resolve } as unknown as Window
          handler(frame, { source: frame, data: request } as MessageEvent)
        })
        const actual = handleStoreBridgeRequest(request, {
          appId: 'app-model-check', files, caps, recordContractVersion,
        })
        if (recordContractVersion === 1 && !params.model) {
          assert.equal(preview.code, 'store_schema_mismatch')
          await assert.rejects(actual, { code: preview.code })
          await assert.rejects(search(params), { code: preview.code })
        } else {
          assert.equal(preview.code, undefined)
          assert.deepEqual(preview.result, await actual)
          assert.deepEqual(await search(params), preview.result)
        }
      }
    }
  } finally {
    installDurableTestVfs(null)
    resetDurableRuntime()
  }
})
