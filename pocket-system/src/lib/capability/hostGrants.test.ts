import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  grantableNow,
  grantActionNeedsGateway,
  hasHostGrant,
  listHostGrantedRows,
  loadHostGrantSnapshot,
  revokeHostGrantsForPrincipal,
  upsertHostGrant,
} from './hostGrants.ts'
import {
  hasLightAppGrant,
  resetLightAppGrantsForTests,
} from './lightAppGrants.ts'

describe('hostGrants', () => {
  it('upserts light grants on unpaired web and skips speech', async () => {
    resetLightAppGrantsForTests()
    let gwUpserts = 0
    const light = await upsertHostGrant(
      {
        principal: 'app:59410aea-4f34-488e-bee2-2e748fb4eb2c',
        connectionId: 'light:4de55814-330a-4a20-ace9-899b9368922e',
        capabilities: ['add-todo'],
        enabled: true,
      },
      {
        isPaired: () => false,
        upsertGateway: async () => {
          gwUpserts += 1
        },
      },
    )
    const speech = await upsertHostGrant(
      {
        principal: 'app:59410aea-4f34-488e-bee2-2e748fb4eb2c',
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize'],
        enabled: true,
      },
      {
        isPaired: () => false,
        upsertGateway: async () => {
          gwUpserts += 1
        },
      },
    )
    assert.equal(light, 'light')
    assert.equal(speech, 'skipped')
    assert.equal(gwUpserts, 0)
    assert.equal(
      hasHostGrant(
        'app:59410aea-4f34-488e-bee2-2e748fb4eb2c',
        'light:4de55814-330a-4a20-ace9-899b9368922e',
        'add-todo',
      ),
      true,
    )
    assert.equal(
      hasHostGrant(
        'app:59410aea-4f34-488e-bee2-2e748fb4eb2c',
        'sepzok-speech',
        'speech_recognize',
      ),
      false,
    )
    resetLightAppGrantsForTests()
  })

  it('grantableNow keeps light rows and drops speech when unpaired', () => {
    const mixed = [
      { connectionId: 'light:box', capabilities: ['add-todo'] },
      { connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] },
    ]
    assert.deepEqual(grantableNow(mixed, false), [
      { connectionId: 'light:box', capabilities: ['add-todo'] },
    ])
    assert.deepEqual(grantableNow(mixed, true).map((row) => row.connectionId), [
      'light:box',
      'sepzok-speech',
    ])
    assert.deepEqual(
      grantableNow(
        [{ connectionId: 'sepzok-speech', capabilities: ['speech_recognize'] }],
        false,
      ),
      [],
    )
  })

  it('lists light rows when unpaired and does not call the gateway', async () => {
    resetLightAppGrantsForTests()
    await upsertHostGrant(
      {
        principal: 'app:caller',
        connectionId: 'pkg:notes',
        capabilities: ['write'],
        enabled: true,
      },
      { isPaired: () => false },
    )
    let listed = 0
    const rows = await listHostGrantedRows('app:caller', {
      isPaired: () => false,
      listGateway: async () => {
        listed += 1
        return [{ connectionId: 'sepzok-speech', name: 'speech_recognize' }]
      },
    })
    assert.equal(listed, 0)
    assert.deepEqual(rows, [{ connectionId: 'pkg:notes', name: 'write' }])
    resetLightAppGrantsForTests()
  })

  it('keeps light rows when the paired gateway list throws', async () => {
    resetLightAppGrantsForTests()
    await upsertHostGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    const rows = await listHostGrantedRows('app:caller', {
      isPaired: () => true,
      listGateway: async () => {
        throw new Error('gateway down')
      },
    })
    assert.deepEqual(rows, [{ connectionId: 'pkg:notes', name: 'write' }])
    resetLightAppGrantsForTests()
  })

  it('upserts outbound when paired', async () => {
    const grants: Array<{ connectionId: string }> = []
    const wrote = await upsertHostGrant(
      {
        principal: 'app:slm',
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
        enabled: true,
      },
      {
        isPaired: () => true,
        upsertGateway: async (grant) => {
          grants.push({ connectionId: grant.connectionId })
        },
      },
    )
    assert.equal(wrote, 'outbound')
    assert.deepEqual(grants, [{ connectionId: 'sepzok-reply' }])
  })

  it('revoke unpaired only clears light grants', async () => {
    resetLightAppGrantsForTests()
    await upsertHostGrant(
      {
        principal: 'app:caller',
        connectionId: 'pkg:notes',
        capabilities: ['write'],
        enabled: true,
      },
      { isPaired: () => false },
    )
    let revoked = 0
    await revokeHostGrantsForPrincipal('app:caller', {
      isPaired: () => false,
      revokeGateway: async () => {
        revoked += 1
      },
    })
    assert.equal(revoked, 0)
    assert.equal(hasLightAppGrant('app:caller', 'pkg:notes', 'write'), false)
    resetLightAppGrantsForTests()
  })

  it('marks outbound rows as needing the gateway', () => {
    assert.equal(grantActionNeedsGateway('sepzok-speech'), true)
    assert.equal(grantActionNeedsGateway('pkg:notes'), false)
    assert.equal(grantActionNeedsGateway('sepzok-camera'), false)
  })

  it('skips host-device upserts without touching the gateway', async () => {
    let gwUpserts = 0
    const wrote = await upsertHostGrant(
      {
        principal: 'app:cam',
        connectionId: 'sepzok-camera',
        capabilities: ['camera_preview'],
        enabled: true,
      },
      {
        isPaired: () => true,
        upsertGateway: async () => {
          gwUpserts += 1
        },
      },
    )
    assert.equal(wrote, 'skipped')
    assert.equal(gwUpserts, 0)
  })

  it('loadHostGrantSnapshot lists light grants when unpaired and skips the gateway', async () => {
    resetLightAppGrantsForTests()
    await upsertHostGrant(
      {
        principal: 'app:caller',
        connectionId: 'pkg:notes',
        capabilities: ['write'],
        enabled: true,
      },
      { isPaired: () => false },
    )
    let fetched = 0
    const snap = await loadHostGrantSnapshot({
      isPaired: () => false,
      fetchGatewayConfig: async () => {
        fetched += 1
        return {
          connections: [],
          grants: [
            {
              principal: 'app:caller',
              connectionId: 'sepzok-speech',
              capabilities: ['speech_recognize'],
              enabled: true,
            },
          ],
        }
      },
    })
    assert.equal(fetched, 0)
    assert.deepEqual(snap.connections, [])
    assert.equal(
      snap.grants.some((row) => row.connectionId === 'pkg:notes'),
      true,
    )
    assert.equal(
      snap.grants.some((row) => row.connectionId === 'sepzok-speech'),
      false,
    )
    resetLightAppGrantsForTests()
  })

  it('loadHostGrantSnapshot keeps light grants when the paired gateway throws', async () => {
    resetLightAppGrantsForTests()
    await upsertHostGrant({
      principal: 'app:caller',
      connectionId: 'pkg:notes',
      capabilities: ['write'],
      enabled: true,
    })
    const snap = await loadHostGrantSnapshot({
      isPaired: () => true,
      fetchGatewayConfig: async () => {
        throw new Error('gateway down')
      },
    })
    assert.equal(
      snap.grants.some((row) => row.connectionId === 'pkg:notes'),
      true,
    )
    resetLightAppGrantsForTests()
  })

  it('callers list and write through the dispatcher', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const modal = readFileSync(
      join(here, '../../components/StudioAppCapabilitiesModal.tsx'),
      'utf8',
    )
    assert.match(modal, /upsertHostGrant/)
    assert.match(modal, /loadHostGrantSnapshot/)
    assert.match(modal, /grantActionNeedsGateway/)
    assert.doesNotMatch(modal, /upsertGatewayGrant/)
    assert.doesNotMatch(modal, /revokeGatewayGrants/)
    const page = readFileSync(
      join(here, '../../components/LibraryPermissionsPage.tsx'),
      'utf8',
    )
    assert.match(page, /loadHostGrantSnapshot/)
    const db = readFileSync(join(here, '../db.ts'), 'utf8')
    assert.match(db, /revokeHostGrantsForPrincipal/)
    const grant = readFileSync(join(here, '../gateway/grantAppRequested.ts'), 'utf8')
    assert.match(grant, /capabilityLane/)
    assert.doesNotMatch(grant, /isLightAppCapabilityRequest/)
    assert.doesNotMatch(grant, /await io\.upsertGatewayGrant/)
    const panel = readFileSync(
      join(here, '../../components/GatewaySettingsPanel.tsx'),
      'utf8',
    )
    assert.match(panel, /upsertHostGrant/)
    assert.match(panel, /revokeHostGrantsForPrincipal/)
    const agent = readFileSync(join(here, '../gateway/agent.ts'), 'utf8')
    assert.match(agent, /hasHostGrant/)
    assert.match(agent, /if \(!paired\) \{\s*return grantedLight/)
  })
})
