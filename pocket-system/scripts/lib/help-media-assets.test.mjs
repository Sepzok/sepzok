import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  HELP_ILLUSTRATED_PLUGIN_ID,
  channelKeepsIllustratedMedia,
  channelPluginIds,
  channelShipsIllustratedHelp,
  channelUploadsIllustratedHelp,
  copyHelpDocAssets,
  helpDocAssetsPresent,
  resolveHelpDocAsset,
  surfaceShipsIllustratedHelp,
} from './help-media-assets.mjs'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('a channel ships illustrated help only when it lists the plugin', () => {
  const root = mkdtempSync(join(tmpdir(), 'help-media-'))
  try {
    mkdirSync(join(root, 'channels'), { recursive: true })
    writeFileSync(
      join(root, 'channels/exp.json'),
      JSON.stringify({ id: 'exp', plugins: [HELP_ILLUSTRATED_PLUGIN_ID] }),
    )
    writeFileSync(join(root, 'channels/stable.json'), JSON.stringify({ id: 'stable', plugins: ['ai-access-byok'] }))
    assert.equal(channelShipsIllustratedHelp(root, 'exp', null), true)
    assert.equal(channelShipsIllustratedHelp(root, 'stable', null), false)
    assert.equal(channelShipsIllustratedHelp(root, 'missing', null), false)
    writeFileSync(
      join(root, 'channels/android-oss-x-sideload.json'),
      JSON.stringify({ id: 'android-oss-x-sideload', plugins: [HELP_ILLUSTRATED_PLUGIN_ID] }),
    )
    writeFileSync(
      join(root, 'channels/android-cn-release.json'),
      JSON.stringify({ id: 'android-cn-release', plugins: [HELP_ILLUSTRATED_PLUGIN_ID] }),
    )
    assert.equal(channelKeepsIllustratedMedia(root, 'android-oss-x-sideload', null), true)
    assert.equal(channelKeepsIllustratedMedia(root, 'android-cn-release', null), false)
    assert.equal(channelKeepsIllustratedMedia(root, '', null), false)
    assert.equal(channelUploadsIllustratedHelp(root, 'android-cn-release', null), true)
    assert.equal(channelUploadsIllustratedHelp(root, 'android-oss-x-sideload', null), false)
    assert.equal(channelUploadsIllustratedHelp(root, 'stable', null), false)
    assert.equal(surfaceShipsIllustratedHelp({ 'help.illustrated': 'on' }), true)
    assert.equal(surfaceShipsIllustratedHelp({ 'help.illustrated': 'off' }), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('asset lookup stays inside the plugin directory', () => {
  const root = mkdtempSync(join(tmpdir(), 'help-media-files-'))
  try {
    const dir = join(root, 'plugins/help-media/doc_assets/zh-CN/demo')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'illustrated.json'), '{}\n')
    writeFileSync(join(root, 'plugins/help-media/secret.txt'), 'nope')
    const hit = resolveHelpDocAsset(root, '/zh-CN/demo/illustrated.json')
    assert.equal(hit?.abs.endsWith('illustrated.json'), true)
    assert.equal(resolveHelpDocAsset(root, '/../../secret.txt'), null)
    assert.equal(copyHelpDocAssets(root, join(root, 'out')), true)
    assert.equal(readFileSync(join(root, 'out/help/doc_assets/zh-CN/demo/illustrated.json'), 'utf8'), '{}\n')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('experimental channels list the plugin and the other open channels do not', () => {
  for (const id of ['android-oss-x-sideload', 'web-oss-x']) {
    assert.equal(channelShipsIllustratedHelp(repoRoot, id, null), true, id)
  }
  for (const id of ['android-oss-sideload', 'android-player-oss-x-sideload']) {
    assert.equal(channelShipsIllustratedHelp(repoRoot, id, null), false, id)
  }
  assert.equal(channelPluginIds(repoRoot, 'android-oss-release', null), null)
  assert.equal(channelPluginIds(repoRoot, 'android-oss-x-release', null), null)
  const assembly = process.env.SEPZOK_ASSEMBLY_ROOT || null
  if (assembly) {
    assert.equal(channelShipsIllustratedHelp(repoRoot, 'android-oss-x-release', assembly), true)
    assert.equal(channelShipsIllustratedHelp(repoRoot, 'android-oss-release', assembly), false)
  }
  if (helpDocAssetsPresent(repoRoot)) {
    assert.equal(
      existsSync(join(repoRoot, 'plugins/help-media/doc_assets/zh-CN/account-login/illustrated.json')),
      true,
    )
  }
})

test('copy is a no-op when the asset directory is absent', () => {
  const root = mkdtempSync(join(tmpdir(), 'help-media-empty-'))
  try {
    assert.equal(copyHelpDocAssets(root, join(root, 'out')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
