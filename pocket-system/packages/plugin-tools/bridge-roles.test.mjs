import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  bridgeRoleErrors,
  collectBridgeRoles,
  extraBridgeRoleAlias,
  extraBridgeRolesForDev,
  EXTRA_BRIDGE_MODULE,
  channelDistributions,
  openBridgeRoleChannelErrors,
  partitionBridgeRoles,
  renderBridgeRolesTs,
} from './bridge-roles.mjs'
import { kernelMentionReport } from './guards/kernel-mentions.mjs'
import { loadCommercialCatalog, resolveAssemblyRoot } from './assembly-root.mjs'
import { allPlugins } from './catalog.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const assembly = resolveAssemblyRoot()
const commercial = loadCommercialCatalog()

function idForRole(role) {
  const id = allPlugins().find((plugin) => plugin.distribution === 'commercial' && plugin.bridgeRole === role)?.id
  if (!id) throw new Error(`missing bridge role ${role}`)
  return id
}

function writePlugin(dir, id, extra = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'plugin.json'),
    JSON.stringify({
      apiVersion: '1',
      id,
      distribution: 'open',
      provides: [],
      ...extra,
    }),
  )
}

test('bridge role output is stable and matches the generated module', { skip: !assembly }, () => {
  const first = renderBridgeRolesTs(collectBridgeRoles({ openRoot: root, assemblyRoot: assembly }))
  const second = renderBridgeRolesTs(collectBridgeRoles({ openRoot: root, assemblyRoot: assembly }))
  assert.equal(first, second)
  assert.deepEqual(bridgeRoleErrors(root, assembly), [])
  const roles = collectBridgeRoles({ openRoot: root, assemblyRoot: assembly })
  const parts = partitionBridgeRoles(roles, root, assembly)
  const distributions = channelDistributions(root, assembly)
  for (const id of parts.openRoles.permissions.channels) {
    assert.equal(distributions.get(id), 'open', id)
  }
  assert.equal(parts.openRoles.permissions.channels.includes('android-cn-sideload'), false)
  assert.equal(parts.extraRoles.permissions.channels.includes('android-cn-sideload'), true)
  assert.equal(parts.extraRoles.permissions.channels.includes('android-oss-sideload'), false)
  assert.equal(parts.openRoles.permissions.pluginId, 'host-permissions')
  assert.equal(parts.openRoles['account-fusion'], undefined)
  assert.equal(parts.extraRoles['account-fusion'].pluginId, idForRole('account-fusion'))
  assert.deepEqual(extraBridgeRoleAlias('full-oss', root, assembly), [])
  assert.deepEqual(extraBridgeRoleAlias('kernel', root, assembly), [])
  assert.deepEqual(extraBridgeRoleAlias('full-cn', root, assembly), [
    [EXTRA_BRIDGE_MODULE, join(assembly, 'generated/web/pluginBridgeRoles.extra.ts')],
  ])
  assert.deepEqual(extraBridgeRolesForDev(root, assembly), extraBridgeRoleAlias('full-cn', root, assembly))
  assert.deepEqual(extraBridgeRolesForDev(root, null), [])
  assert.equal(roles['account-fusion'].pluginId, idForRole('account-fusion'))
  assert.equal(roles['account-fusion'].channels.includes('android-cn-sideload'), true)
  assert.equal(roles['account-fusion'].channels.includes('android-oss-sideload'), false)
  assert.equal(roles['account-oauth'].pluginId, idForRole('account-oauth'))
  assert.equal(roles['app-update'].channels.includes('android-intl-store'), false)
  assert.equal(roles['app-update'].channels.includes('android-cn-sideload'), true)
  assert.equal(roles.permissions.pluginId, 'host-permissions')
  assert.equal(roles['billing-domestic'].pluginId, idForRole('billing-domestic'))
})

test('a point file can declare the role, and a plugin id cannot be a role', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-roles-'))
  try {
    writePlugin(join(dir, 'plugins/alpha'), 'alpha')
    writeFileSync(
      join(dir, 'plugins/alpha/alpha.point.json'),
      JSON.stringify({ id: 'alpha-point', bridgeRole: 'alpha-bridge' }),
    )
    writeFileSync(
      join(dir, 'plugins/alpha/absent.json'),
      JSON.stringify({ methods: { ping: { ok: true } }, default: { ok: false, code: 'no' } }),
    )
    writePlugin(join(dir, 'plugins/beta'), 'beta')
    mkdirSync(join(dir, 'channels'), { recursive: true })
    writeFileSync(
      join(dir, 'channels/one.json'),
      JSON.stringify({ id: 'chan-one', plugins: ['alpha'] }),
    )
    writeFileSync(
      join(dir, 'channels/two.json'),
      JSON.stringify({ id: 'chan-two', plugins: ['beta'] }),
    )
    const roles = collectBridgeRoles({ openRoot: dir, assemblyRoot: join(dir, 'missing') })
    assert.deepEqual(roles['alpha-bridge'].channels, ['chan-one'])
    assert.equal(roles['alpha-bridge'].pluginId, 'alpha')
    assert.equal(roles['alpha-bridge'].absent.default.code, 'no')
    const again = renderBridgeRolesTs(collectBridgeRoles({ openRoot: dir, assemblyRoot: join(dir, 'missing') }))
    assert.equal(again, renderBridgeRolesTs(roles))
    writePlugin(join(dir, 'plugins/named'), 'named', { bridgeRole: 'named' })
    assert.throws(
      () => collectBridgeRoles({ openRoot: dir, assemblyRoot: join(dir, 'missing') }),
      /bridgeRole named is a plugin id/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('two plugins cannot declare the same bridge role', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-roles-dup-'))
  try {
    writePlugin(join(dir, 'plugins/one'), 'one', { bridgeRole: 'shared-role' })
    writePlugin(join(dir, 'plugins/two'), 'two', { bridgeRole: 'shared-role' })
    assert.throws(
      () => collectBridgeRoles({ openRoot: dir, assemblyRoot: join(dir, 'missing') }),
      /shared-role is declared by/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('open bridge roles omit commercial channel ids', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-roles-open-'))
  try {
    writePlugin(join(dir, 'plugins/alpha'), 'alpha', { bridgeRole: 'alpha-bridge' })
    mkdirSync(join(dir, 'channels'), { recursive: true })
    writeFileSync(
      join(dir, 'channels/open-one.json'),
      JSON.stringify({ id: 'open-one', distribution: 'open', plugins: ['alpha'] }),
    )
    writeFileSync(
      join(dir, 'channels/paid-one.json'),
      JSON.stringify({ id: 'paid-one', distribution: 'commercial', plugins: ['alpha'] }),
    )
    const roles = collectBridgeRoles({ openRoot: dir, assemblyRoot: null })
    const parts = partitionBridgeRoles(roles, dir, null)
    assert.deepEqual(parts.openRoles['alpha-bridge'].channels, ['open-one'])
    assert.deepEqual(parts.extraRoles['alpha-bridge'].channels, ['paid-one'])
    const errors = openBridgeRoleChannelErrors(
      { 'alpha-bridge': { pluginId: 'alpha', channels: ['paid-one'], absent: {} } },
      channelDistributions(dir, null),
    )
    assert.equal(errors.some((error) => error.includes('paid-one')), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('an unselected role returns its absent envelope', async () => {
  const { callPluginByRole } = await import('../../src/lib/nativeHostBridge.ts')
  const { BRIDGE_ROLES, bridgeRolePluginId } = await import('../../src/lib/capability/pluginBridgeRoles.generated.ts')
  const prev = globalThis.window
  try {
    let calls = 0
    const bridge = {
      pluginCall() {
        calls += 1
        return JSON.stringify({ ok: true })
      },
    }
    globalThis.window = {
      __sepzokShipping: 'android-player-cn-sideload',
      __sepzokHostBridgeToken: 't',
      SepzokAndroid: bridge,
    }
    assert.deepEqual(JSON.parse(callPluginByRole('permissions', 'list', '{}')), BRIDGE_ROLES.permissions.absent.default)
    assert.equal(calls, 0)
    globalThis.window.__sepzokShipping = 'android-oss-sideload'
    /** @type {unknown[] | null} */
    let seen = null
    bridge.pluginCall = function pluginCall(token, pluginId, method, body) {
      if (this !== bridge) throw new Error('non-injected object')
      seen = [token, pluginId, method, body]
      return JSON.stringify({ ok: true, available: true })
    }
    assert.deepEqual(JSON.parse(callPluginByRole('permissions', 'list', '{}')), {
      ok: true,
      available: true,
    })
    assert.deepEqual(seen, ['t', bridgeRolePluginId('android-oss-sideload', 'permissions'), 'list', '{}'])
    globalThis.window.__sepzokShipping = 'android-player-cn-sideload'
    calls = 0
    assert.deepEqual(JSON.parse(callPluginByRole('permissions', 'list', '{}')), BRIDGE_ROLES.permissions.absent.default)
    assert.equal(calls, 0)
    const unknown = JSON.parse(callPluginByRole('no-such-role', 'ping', '{}'))
    assert.equal(unknown.ok, false)
    assert.equal(unknown.body.code, 'bridge_role_absent')
  } finally {
    if (prev === undefined) delete globalThis.window
    else globalThis.window = prev
  }
})

test('a plugin id literal in kernel source fails the mention guard', () => {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-roles-mention-'))
  try {
    writePlugin(join(dir, 'plugins/ledger-sync'), 'ledger-sync')
    mkdirSync(join(dir, 'src/lib'), { recursive: true })
    writeFileSync(join(dir, 'src/lib/pay.ts'), "export const id = 'ledger-sync'\n")
    writeFileSync(join(dir, 'src/lib/ok.generated.ts'), "export const id = 'ledger-sync'\n")
    const report = kernelMentionReport({ openRoot: dir, assemblyRoot: join(dir, 'missing') })
    assert.ok(report.errors.some((error) => error.includes('ledger-sync') && error.includes('src/lib/pay.ts')))
    assert.equal(report.errors.some((error) => error.includes('ok.generated.ts')), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
