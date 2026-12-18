import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, it } from 'node:test'
import {
  applyKernelModuleAlias,
  channelViteAliasErrors,
  channelViteAliasTable,
  collectKernelAliases,
  implementPairsForBundle,
  implementPairsForDev,
  implementPairsForPlugins,
  kernelModuleAliasKeys,
} from './channel-vite-aliases.mjs'
import { assemblyRootFromEnv, itAssembledFrom } from './assembly-mode.mjs'
import { loadAllChannels } from './plugin-roots.mjs'

const root = join(import.meta.dirname, '../..')
const assembly = assemblyRootFromEnv()
const itAssembled = itAssembledFrom(it)

async function matrixProfiles() {
  const { loadMatrixSync } = await import('./commercial-extension.mjs')
  const matrix = await loadMatrixSync()
  return matrix.shippingCatalog().profiles
}

describe('channel vite aliases', () => {
  it('committed open bundles alias the official endpoint to the absent module', () => {
    const text = readFileSync(join(root, 'src/lib/capability/channelViteAliases.generated.ts'), 'utf8')
    const oss = text.slice(text.indexOf('"full-oss"'), text.indexOf('"full-oss-x"'))
    assert.match(oss, /src\/lib\/cloud\/officialEndpoints\.ts/)
    assert.match(oss, /src\/lib\/cloud\/officialEndpointsAbsent\.ts/)
    assert.equal(oss.includes('rewardedPluginId'), false)
    const cn = text.slice(text.indexOf('"full-cn"'), text.indexOf('"full-intl"'))
    assert.equal(cn.includes('officialEndpoints'), false)
  })

  itAssembled('matches the generated table', async () => {
    const profiles = await matrixProfiles()
    assert.deepEqual(channelViteAliasErrors(root, assembly, profiles), [])
  })

  itAssembled('aliases a kernel module only when every owning plugin is out of the bundle', async () => {
    const profiles = await matrixProfiles()
    const table = channelViteAliasTable(root, assembly, profiles)
    const paths = (id) => table[id].map((pair) => pair[0])
    const kernel = paths('kernel')
    assert.ok(kernel.includes('src/lib/imeHostBridge.ts'))
    assert.ok(kernel.includes('src/lib/onDeviceHostBridge.ts'))
    assert.ok(kernel.includes('src/lib/cloud/pocketPackHost.ts'))
    assert.ok(kernel.includes('src/views/drawEntry.ts'))
    const experimental = paths('full-oss-x')
    assert.equal(experimental.includes('src/lib/imeHostBridge.ts'), false)
    assert.equal(experimental.includes('src/lib/activityHostBridge.ts'), false)
    assert.equal(experimental.includes('src/lib/remindHostBridge.ts'), false)
    assert.equal(experimental.includes('src/lib/onDeviceHostBridge.ts'), false)
    assert.equal(experimental.includes('src/views/drawEntry.ts'), false)
    assert.ok(experimental.includes('src/lib/cloud/pocketPackHost.ts'))
    const cn = paths('full-cn')
    // 官网境内渠道清单 capabilities['composition.input'] 为 off，键盘插件不在 bundle 内，桥接必须指向 Absent。
    const imePair = table['full-cn'].find((pair) => pair[0] === 'src/lib/imeHostBridge.ts')
    assert.ok(imePair)
    assert.equal(imePair[1], 'src/lib/imeHostBridgeAbsent.ts')
    assert.equal(cn.includes('src/lib/cloud/pocketPackHost.ts'), false)
    assert.ok(paths('full-oss').includes('src/lib/cloud/officialEndpoints.ts'))
    assert.equal(cn.includes('src/lib/cloud/officialEndpoints.ts'), false)
    assert.equal(paths('kernel').includes('src/lib/cloud/officialNetwork.ts'), false)
    assert.equal(paths('kernel').includes('src/lib/commercial/rewardedPluginId.ts'), false)
    assert.equal(paths('full-oss').includes('src/lib/commercial/rewardedPluginId.ts'), false)
    assert.equal(paths('full-cn').includes('src/lib/commercial/rewardedPluginId.ts'), false)
    assert.ok(cn.includes('src/lib/onDeviceHostBridge.ts'))
    assert.ok(cn.includes('src/views/drawEntry.ts'))
  })

  itAssembled('points a commercial bundle at the plugin file and leaves the open bundle on the gateway', () => {
    const cn = implementPairsForBundle('full-cn', root, assembly)
    const endpoints = cn.find((pair) => pair[0] === 'src/lib/cloud/officialEndpoints.ts')
    assert.ok(endpoints)
    assert.equal(endpoints[1].endsWith('/web/officialEndpoints.ts'), true)
    const oss = implementPairsForBundle('full-oss', root, assembly).map((pair) => pair[0])
    assert.equal(oss.includes('src/lib/cloud/officialEndpoints.ts'), false)
    const intl = implementPairsForBundle('full-intl', root, assembly)
    const reward = intl.find((pair) => pair[0] === 'src/lib/commercial/rewardedPluginId.ts')
    assert.equal(reward, undefined)
    assert.equal(oss.includes('src/lib/commercial/rewardedPluginId.ts'), false)
    assert.equal(
      cn.some((pair) => pair[0] === 'src/lib/commercial/rewardedPluginId.ts'),
      false,
    )
    const dev = implementPairsForDev(root, assembly).map((pair) => pair[0])
    assert.ok(dev.includes('src/lib/commercial/rewardedPluginId.ts'))
    assert.ok(dev.includes('src/lib/cloud/officialNetwork.ts'))
    assert.ok(dev.includes('src/lib/billing/domesticPay.ts'))
    assert.ok(dev.includes('src/lib/billing/externalCheckout.ts'))
    assert.equal(dev.includes('src/lib/billing/storeCheckout.ts'), false)
    const play = implementPairsForBundle('store-intl', root, assembly)
    for (const module of ['storeCheckout', 'externalCheckout', 'domesticPay']) {
      assert.equal(play.some(([path]) => path === `src/lib/billing/${module}.ts`), false, module)
    }
    const apple = implementPairsForBundle('ios-intl', root, assembly).find(
      (pair) => pair[0] === 'src/lib/billing/storeCheckout.ts',
    )
    assert.ok(apple)
    assert.match(apple[1], /\/web\/storeCheckout\.ts$/)
    assert.equal(
      implementPairsForBundle('full-intl', root, assembly).find(
        (pair) => pair[0] === 'src/lib/billing/storeCheckout.ts',
      ),
      undefined,
    )
  })

  it('keeps a shared kernel module on the kernel file when dev has several owners', () => {
    const modulePath = 'src/lib/billing/storeCheckout.ts'
    const byModule = new Map([
      [
        modulePath,
        {
          absent: modulePath,
          owners: ['alpha', 'beta'],
          implementByOwner: new Map([
            ['alpha', '/plugins/alpha/web/storeCheckout.ts'],
            ['beta', '/plugins/beta/web/storeCheckout.ts'],
          ]),
        },
      ],
    ])
    assert.deepEqual(implementPairsForPlugins(byModule, new Set(['alpha', 'beta']), 'dev'), [])
    assert.deepEqual(implementPairsForPlugins(byModule, new Set(['beta'])), [
      [modulePath, '/plugins/beta/web/storeCheckout.ts'],
    ])
    assert.throws(
      () => implementPairsForPlugins(byModule, new Set(['alpha', 'beta'])),
      /two implementations in one bundle/,
    )
  })

  itAssembled('commercial capability readers bind in exactly the channels that carry a commercial capability', () => {
    const commercial = JSON.parse(readFileSync(join(assembly, 'generated/commercial/shipping-catalog.json'), 'utf8'))
    const byModule = collectKernelAliases(root, assembly)
    const readers = ['src/lib/distribution/commercialCapabilities.ts', 'src/lib/distribution/commercialComplianceSnapshot.ts']
    const channels = new Map(loadAllChannels().map((channel) => [channel.id, channel]))
    let carrying = 0
    let bare = 0
    for (const profile of commercial.profiles) {
      const channel = channels.get(profile.id)
      if (!channel) continue
      const bound = new Set(implementPairsForPlugins(byModule, new Set(channel.plugins)).map(([module]) => module))
      const anyOn = Object.values(profile.capabilities).some((state) => state === 'on')
      for (const reader of readers) {
        assert.equal(bound.has(reader), anyOn, `${profile.id} ${reader}`)
      }
      if (anyOn) carrying += 1
      else bare += 1
    }
    assert.ok(carrying > 0 && bare > 0)
  })

  it('skips the drift check when assembly plugins are not on disk', () => {
    assert.deepEqual(channelViteAliasErrors(root, join(root, 'missing-assembly-plugins')), [])
  })

  it('rejects two absent modules for one kernel file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'channel-alias-'))
    const assemblyDir = join(dir, 'assembly')
    mkdirSync(join(dir, 'plugins/one'), { recursive: true })
    mkdirSync(join(assemblyDir, 'plugins/two'), { recursive: true })
    mkdirSync(join(dir, 'src/lib'), { recursive: true })
    writeFileSync(join(dir, 'src/lib/real.ts'), 'export {}\n')
    writeFileSync(join(dir, 'src/lib/absent-a.ts'), 'export {}\n')
    writeFileSync(join(dir, 'src/lib/absent-b.ts'), 'export {}\n')
    writeFileSync(
      join(dir, 'plugins/one/kernel-aliases.json'),
      JSON.stringify([{ module: 'src/lib/real.ts', absent: 'src/lib/absent-a.ts' }]),
    )
    writeFileSync(
      join(assemblyDir, 'plugins/two/kernel-aliases.json'),
      JSON.stringify([{ module: 'src/lib/real.ts', absent: 'src/lib/absent-b.ts' }]),
    )
    assert.throws(() => collectKernelAliases(dir, assemblyDir), /two absent modules/)
    rmSync(dir, { recursive: true, force: true })
  })

  it('registers both openRoot/src and sibling sepzok-plugins/src keys for kernel modules', () => {
    const modulePath = 'src/lib/points/pointsOffers.ts'
    const keys = kernelModuleAliasKeys(root, modulePath)
    assert.equal(keys[0], resolve(root, modulePath))
    const sibling = resolve(root, '../sepzok-plugins', modulePath)
    if (existsSync(join(root, '../sepzok-plugins/src'))) {
      assert.ok(keys.includes(sibling))
      assert.equal(keys.length, 2)
    } else {
      assert.deepEqual(keys, [resolve(root, modulePath)])
    }
    const map = new Map()
    applyKernelModuleAlias(map, root, modulePath, '/tmp/target.ts')
    for (const key of keys) assert.equal(map.get(key), '/tmp/target.ts')
  })

  itAssembled('full-cn implements pointsOffers so plugin ../../../../src imports hit the real client', () => {
    const cn = implementPairsForBundle('full-cn', root, assembly)
    const pair = cn.find((row) => row[0] === 'src/lib/points/pointsOffers.ts')
    assert.ok(pair, 'full-cn must implement pointsOffers')
    assert.match(pair[1], /points-subscription\/web\/lib\/pointsOffers\.ts$/)
    const keys = kernelModuleAliasKeys(root, pair[0])
    assert.ok(keys.length >= 1)
    assert.ok(keys.every((key) => key.endsWith('/src/lib/points/pointsOffers.ts')))
  })
})
