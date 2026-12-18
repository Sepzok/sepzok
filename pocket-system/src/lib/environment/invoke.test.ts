import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { LightAppInvokeError } from '../capability/lightAppInvokeError.ts'
import {
  resetLightAppInvokeForTests,
  setLightAppListApps,
} from '../capability/lightAppInvoke.ts'
import type { PocketApp } from '../../types.ts'
import { applyHostPlugin } from '../capability/context.ts'
import { HOST_PLUGIN_UNITS } from '../capability/hostPlugins.assembled.ts'
import { registerCatalogHostPlugin } from '../capability/hostUnitRegistration.ts'
import '../mineBridge.install.test.ts'
import { invokeInEnvironment } from './invoke.ts'

const meshUnit = HOST_PLUGIN_UNITS.find((item) => item.plugin.id === 'node-mesh')
if (!meshUnit?.registration.install) throw new Error('mesh host unit missing')
registerCatalogHostPlugin(meshUnit.plugin, meshUnit.registration)
applyHostPlugin(meshUnit.plugin.id)

function app(over: Partial<PocketApp> = {}): PocketApp {
  return {
    id: 'local-notes',
    name: '本机笔记',
    description: '',
    files: { 'index.html': '<p>x</p>' },
    entry: 'index.html',
    messages: [],
    createdAt: 1,
    updatedAt: 1,
    packageKey: 'demo.notes',
    quickActions: [{ id: 'write', label: '记一笔' }],
    ...over,
  }
}

describe('invokeInEnvironment', () => {
  it('local routes to light-app pending', async () => {
    resetLightAppInvokeForTests()
    setLightAppListApps(async () => [app()])
    const r = await invokeInEnvironment({
      envId: 'local',
      packageKey: 'demo.notes',
      actionOrPortId: 'write',
      apps: [app()],
    })
    assert.equal(r.ok, true)
    if ('kind' in r && r.kind === 'opened') {
      assert.equal(r.appId, 'local-notes')
    }
  })

  it('peer undeclared action fails without calling local same package_key', async () => {
    resetLightAppInvokeForTests()
    setLightAppListApps(async () => [app()])
    let threw = false
    try {
      await invokeInEnvironment({
        envId: 'peer:http://192.168.1.8:8765',
        packageKey: 'demo.notes',
        actionOrPortId: 'write',
        apps: [app()],
      })
    } catch (err) {
      threw = true
      assert.ok(err instanceof LightAppInvokeError || err instanceof Error)
      // Non-mine peers are rejected first; mine-but-undeclared uses 未暴露.
      assert.match(
        String((err as Error).message),
        /未暴露|我的设备|unreachable|配对|peer|unavailable|alignment|not available/i,
      )
      assert.doesNotMatch(String((err as Error).message), /local-notes/)
    }
    assert.equal(threw, true)
  })

  it('cloud undeclared action does not fall back to local', async () => {
    resetLightAppInvokeForTests()
    setLightAppListApps(async () => [app()])
    let threw = false
    try {
      await invokeInEnvironment({
        envId: 'cloud:sepzok-official',
        packageKey: 'demo.notes',
        actionOrPortId: 'write',
        apps: [app()],
      })
    } catch {
      threw = true
    }
    assert.equal(threw, true)
  })
})
