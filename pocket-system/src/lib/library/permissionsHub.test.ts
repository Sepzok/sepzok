import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { GatewayConnectionInfo, GatewayGrant } from '../gateway/types.ts'
import {
  collectAppGrantRows,
  hostLocalConnectionOn,
  hostLocalLabelKey,
  listAddableGrantRoutes,
  nextGrantAfterToggle,
  requestedHostLocalIds,
  summarizeAppGrantRows,
  summarizeAppPermissions,
} from './permissionsHub.ts'

const connections: GatewayConnectionInfo[] = [
  {
    id: 'sepzok-llm',
    type: 'http',
    enabled: true,
    label: 'AI',
    routes: [
      { name: 'chat_completions' },
      { name: 'embeddings' },
    ],
  },
  {
    id: 'custom-api-1',
    type: 'http',
    enabled: true,
    label: 'Custom API',
    routes: [{ name: 'read' }],
  },
]

describe('permissionsHub', () => {
  it('aggregates requested-only and already-granted rows', () => {
    const requestedOnly = collectAppGrantRows({
      appId: 'note',
      requests: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
        { connectionId: 'sepzok-camera', capabilities: ['preview'] },
      ],
      connections,
      grants: [],
    })
    assert.deepEqual(
      requestedOnly.map((row) => ({
        capability: row.capability,
        granted: row.granted,
        requested: row.requested,
      })),
      [{ capability: 'chat_completions', granted: false, requested: true }],
    )
    assert.deepEqual(summarizeAppGrantRows(requestedOnly), {
      granted: 0,
      pending: 1,
    })

    const grants: GatewayGrant[] = [
      {
        principal: 'app:note',
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions', 'embeddings'],
        enabled: true,
      },
    ]
    const mixed = collectAppGrantRows({
      appId: 'note',
      requests: [
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ],
      connections,
      grants,
    })
    assert.equal(
      mixed.find((row) => row.capability === 'chat_completions')?.granted,
      true,
    )
    assert.equal(
      mixed.find((row) => row.capability === 'embeddings')?.requested,
      false,
    )
    assert.deepEqual(summarizeAppGrantRows(mixed), { granted: 2, pending: 0 })

    const other = summarizeAppPermissions(
      {
        id: 'shop',
        files: {},
        requestedCapabilities: [
          { connectionId: 'custom-api-1', capabilities: ['read'] },
        ],
      },
      { connections, grants: [] },
    )
    assert.deepEqual(other, { appId: 'shop', granted: 0, pending: 1 })
  })

  it('toggles and lists addable routes through upsert-shaped grants', () => {
    const added = nextGrantAfterToggle({
      appId: 'note',
      connectionId: 'sepzok-llm',
      capability: 'embeddings',
      on: true,
      currentCapabilities: ['chat_completions'],
    })
    assert.deepEqual(added, {
      principal: 'app:note',
      connectionId: 'sepzok-llm',
      capabilities: ['chat_completions', 'embeddings'],
      enabled: true,
    })
    const removed = nextGrantAfterToggle({
      appId: 'note',
      connectionId: 'sepzok-llm',
      capability: 'chat_completions',
      on: false,
      currentCapabilities: ['chat_completions'],
    })
    assert.deepEqual(removed, {
      principal: 'app:note',
      connectionId: 'sepzok-llm',
      capabilities: [],
      enabled: false,
    })
    const addable = listAddableGrantRoutes({
      appId: 'note',
      connections,
      grants: [
        {
          principal: 'app:note',
          connectionId: 'sepzok-llm',
          capabilities: ['chat_completions'],
          enabled: true,
        },
      ],
    })
    assert.ok(
      addable.some(
        (row) =>
          row.connectionId === 'sepzok-llm' && row.capability === 'embeddings',
      ),
    )
    assert.ok(!addable.some((row) => row.capability === 'chat_completions'))
  })

  it('does not treat host-local slots as gateway grants', () => {
    assert.deepEqual(
      requestedHostLocalIds([
        { connectionId: 'sepzok-camera', capabilities: ['preview'] },
        { connectionId: 'sepzok-llm', capabilities: ['chat_completions'] },
      ]),
      ['sepzok-camera'],
    )
    assert.equal(
      hostLocalConnectionOn('sepzok-camera', [
        { id: 'sepzok-camera', enabled: true },
      ]),
      true,
    )
    assert.equal(
      hostLocalConnectionOn('sepzok-camera', [
        { id: 'sepzok-camera', enabled: false },
      ]),
      false,
    )
    assert.equal(
      hostLocalLabelKey('sepzok-camera'),
      'library.permissions.hostLocal.sepzok-camera',
    )
    assert.equal(
      hostLocalLabelKey('sepzok-media'),
      'library.permissions.hostLocal.sepzok-media',
    )
  })

  it('library permissions page mutates grants instead of opening settings', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const page = readFileSync(
      join(here, '../../components/LibraryPermissionsPage.tsx'),
      'utf8',
    )
    const view = readFileSync(join(here, '../../views/LibraryView.tsx'), 'utf8')
    assert.match(page, /loadHostGrantSnapshot/)
    assert.match(page, /upsertHostGrant/)
    assert.match(page, /revokeHostGrantsForPrincipal/)
    assert.match(page, /grantActionNeedsGateway/)
    assert.match(page, /nextGrantAfterToggle/)
    assert.match(
      page,
      /grantActionNeedsGateway\(row\.connectionId\) &&\s*!isGatewayPaired\(\)/,
    )
    assert.match(page, /revokeAll[\s\S]{0,160}disabled=\{busy\}/)
    assert.doesNotMatch(
      page,
      /grantRows\.map\(\(row\) => \(\s*<SettingsActionRow[\s\S]*?disabled=\{busy \|\| !isGatewayPaired\(\)\}/,
    )
    assert.match(page, /<SettingsSubPage/)
    assert.doesNotMatch(page, /gateway-appGrant/)
    assert.doesNotMatch(page, /openSettings\('gateway-appGrant'\)/)
    assert.match(view, /LibraryPermissionsPage/)
    assert.doesNotMatch(view, /onGoSettings\('gateway-appGrant'\)/)
  })
})
