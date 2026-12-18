import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { itAssembledFrom } from '../../packages/plugin-tools/assembly-mode.mjs'
import { channelSurface } from '../../packages/plugin-tools/channel-fields.mjs'
import { resolveAssemblyRoot } from '../../packages/plugin-tools/assembly-root.mjs'
import { bakeChannelCloud } from './channel-cloud.mjs'
import { channelSyncEnv, channelSyncShell, loadChannelDocument } from './android-channel-sync.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

const surface = {
  id: 'demo',
  localeFallback: 'en',
  localeGate: 'off',
  desktopDownloadUrl: '',
  homeDockVoice: 'on',
}

test('cloud fields are required and are not filled from region', () => {
  assert.throws(() => channelSurface({ ...surface, region: 'cn' }), /cloudRegion/)
  const declared = channelSurface({
    ...surface,
    region: 'cn',
    cloudRegion: 'global',
    cloudProvider: 'supabase',
    preferOfficial: 'own',
  })
  assert.equal(declared.cloudRegion, 'global')
  assert.equal(declared.cloudProvider, 'supabase')
  const baked = bakeChannelCloud(declared, {})
  assert.equal(baked.cloudRegion, 'global')
  assert.equal(baked.cloudProvider, 'supabase')
  assert.equal(baked.preferOfficial, 'own')
})

test('channelSurface keeps a declared appleIdentity so channel sync cannot drop it', () => {
  const declared = channelSurface({
    ...surface,
    cloudRegion: 'global',
    cloudProvider: 'supabase',
    preferOfficial: 'own',
    appleIdentity: 'current',
  })
  assert.equal(declared.appleIdentity, 'current')
  const plain = channelSurface({
    ...surface,
    cloudRegion: 'global',
    cloudProvider: 'supabase',
    preferOfficial: 'own',
  })
  assert.equal(Object.prototype.hasOwnProperty.call(plain, 'appleIdentity'), false)
})

test('an env value may repeat the channel and may not replace it', () => {
  const cloud = { cloudRegion: 'cn', cloudProvider: 'cloudbase', preferOfficial: 'cloud' }
  assert.deepEqual(bakeChannelCloud(cloud, { VITE_CLOUD_REGION: 'cn', VITE_CLOUD_PROVIDER: 'cloudbase' }), {
    cloudRegion: 'cn',
    cloudProvider: 'cloudbase',
    preferOfficial: 'cloud',
  })
  assert.throws(() => bakeChannelCloud(cloud, { VITE_CLOUD_REGION: 'global' }), /VITE_CLOUD_REGION/)
  assert.equal(bakeChannelCloud({ ...cloud, cloudProvider: 'none' }, {}).cloudProvider, '')
  assert.equal(
    bakeChannelCloud({ ...cloud, cloudProvider: 'none' }, { VITE_CLOUD_PROVIDER: 'none' }).cloudProvider,
    '',
  )
})

test('kernel boot bakes empty cloud settings', () => {
  assert.deepEqual(bakeChannelCloud(null, {}), {
    cloudRegion: '',
    cloudProvider: '',
    preferOfficial: '',
  })
  assert.throws(() => bakeChannelCloud(null, { VITE_CLOUD_REGION: 'cn' }), /kernel boot/)
})

test('android-oss-sideload shell exports the channel cloud settings', () => {
  const channel = loadChannelDocument(root, 'android-oss-sideload', null)
  const env = channelSyncEnv(channel)
  assert.equal(env.CHANNEL_REGION, 'oss')
  assert.equal(env.VITE_CLOUD_REGION, 'global')
  assert.equal(env.VITE_CLOUD_PROVIDER, 'none')
  assert.equal(env.CHANNEL_PREFER_OFFICIAL, 'own')
  const shell = channelSyncShell(root, 'android-oss-sideload', null)
  assert.match(shell, /export VITE_CLOUD_REGION='global'/)
  assert.match(shell, /export VITE_CLOUD_PROVIDER='none'/)
})

const itAssembled = itAssembledFrom(test)

itAssembled('ios and macos channels export the cloud settings from their documents', () => {
  const assembly = resolveAssemblyRoot(root)
  assert.ok(assembly)
  const ios = channelSyncEnv(loadChannelDocument(root, 'ios-cn-sideload', assembly))
  assert.equal(ios.CHANNEL_PLATFORM, 'ios')
  assert.equal(ios.CHANNEL_REGION, 'cn')
  assert.equal(ios.VITE_CLOUD_REGION, 'cn')
  assert.equal(ios.VITE_CLOUD_PROVIDER, 'cloudbase')
  assert.equal(ios.CHANNEL_PREFER_OFFICIAL, 'cloud')
  const mac = channelSyncEnv(loadChannelDocument(root, 'macos-intl', assembly))
  assert.equal(mac.CHANNEL_PLATFORM, 'macos')
  assert.equal(mac.CHANNEL_REGION, 'intl')
  assert.equal(mac.VITE_CLOUD_REGION, 'global')
  assert.equal(mac.VITE_CLOUD_PROVIDER, 'supabase')
  assert.equal(mac.CHANNEL_PREFER_OFFICIAL, 'own')
})
