import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { channelCatalogAvailable, loadChannelCatalog } from '../channel-catalog.mjs'
import { loadChannels, loadPlugins } from '../contract.mjs'

const root = join(fileURLToPath(new URL('.', import.meta.url)), '../../..')

const shippingExtOk = channelCatalogAvailable()
const { buildCatalog } = shippingExtOk
  ? await loadChannelCatalog()
  : { buildCatalog: null }

function read(path) {
  return readFileSync(join(root, path), 'utf8')
}

const forbiddenIntent =
  /application\/json|application\/octet-stream|\.sepzok\.json/

test('main Android manifest has no external package intent filters', () => {
  const main = read('apps/mobile-shell/android/app/src/main/AndroidManifest.xml')
  const mainActivityBlock = main.slice(
    main.indexOf('<activity'),
    main.indexOf('</activity>') + '</activity>'.length,
  )
  assert.doesNotMatch(mainActivityBlock, forbiddenIntent)
  assert.match(main, /text\/plain/)
  assert.match(main, /image\/\*/)
})

test('file-import-android manifest claims external package intent filters', () => {
  const plugin = read(
    'plugins/file-import-android/android/src/main/AndroidManifest.xml',
  )
  assert.match(plugin, /app\.sepzok\.runtime\.MainActivity/)
  assert.match(plugin, /application\/json/)
  assert.match(plugin, /application\/octet-stream/)
  assert.match(plugin, /\.sepzok\.json/)
})

/** Sibling channel repos exist in the full workspace; an open-only checkout has only `channels`. */
function allChannels() {
  const dirs = [
    join(root, 'channels'),
    join(root, '../regional-channel-fixture/channels'),
    join(root, '../external-channel-fixture/channels'),
  ].filter((dir) => existsSync(dir))
  assert.ok(dirs.length > 0)
  return dirs.flatMap((dir) => loadChannels(dir))
}

const STORE_WITHOUT_FILE_IMPORT = new Set([
  'android-cn-store',
  'ios-cn-store',
  'ios-intl-store',
  'ios-intl-testflight',
])

test('store channels that hold external file import off list neither file-import plugin', { skip: !shippingExtOk }, () => {
  const rows = allChannels().filter((c) => STORE_WITHOUT_FILE_IMPORT.has(c.id))
  assert.ok(rows.length > 0 || !existsSync(join(root, '../regional-channel-fixture')))
  for (const channel of rows) {
    assert.equal(channel.plugins.includes('file-import'), false, channel.id)
    assert.equal(channel.plugins.includes('file-import-android'), false, channel.id)
  }
  const profile = buildCatalog().profiles.find((p) => p.id === 'android-cn-store')
  assert.equal(profile.capabilities['fileImport.external'], 'off')
})

test('other shipping profiles keep fileImport.external on', { skip: !shippingExtOk }, () => {
  for (const profile of buildCatalog().profiles) {
    const want = STORE_WITHOUT_FILE_IMPORT.has(profile.id) ? 'off' : 'on'
    assert.equal(profile.capabilities['fileImport.external'], want, profile.id)
    const system = profile.platform === 'android' ? want : 'off'
    assert.equal(profile.capabilities['fileImport.systemOpen'], system, profile.id)
  }
})

test('android channels list file-import-android exactly when they list file-import', () => {
  for (const channel of allChannels()) {
    if (channel.platform !== 'android') continue
    assert.equal(
      channel.plugins.includes('file-import-android'),
      channel.plugins.includes('file-import'),
      channel.id,
    )
    assert.equal(
      channel.plugins.includes('file-import'),
      !STORE_WITHOUT_FILE_IMPORT.has(channel.id),
      channel.id,
    )
  }
})
