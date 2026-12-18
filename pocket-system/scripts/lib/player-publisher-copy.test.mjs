import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import {
  neutralizePublisherDocument,
  neutralizePublisherScript,
  neutralizePublisherTree,
} from './player-publisher-copy.mjs'

describe('player publisher copy', () => {
  it('strips product names from shell copy and keeps the host API', () => {
    const src = [
      "const label = '登录随造账号'",
      "const cloud = '优先使用随造云'",
      "const title = 'Sepzok'",
      "const bridge = 'SepzokAndroid'",
      "const api = 'sepzok.reply'",
      "const host = 'https://sepzok.com'",
      'function hasSepzokCapability() { return true }',
    ].join('\n')
    const out = neutralizePublisherScript(src)
    assert.equal(out.includes('随造'), false)
    assert.equal(out.includes("'登录账号'"), true)
    assert.equal(out.includes("'优先使用云端'"), true)
    assert.equal(out.includes("'应用'"), true)
    assert.equal(out.includes("'SepzokAndroid'"), true)
    assert.equal(out.includes('sepzok.reply'), true)
    assert.equal(out.includes('https://sepzok.com'), true)
    assert.equal(out.includes('function hasSepzokCapability'), true)
  })

  it('replaces an empty document title', () => {
    const out = neutralizePublisherDocument(
      '<title>随造</title><meta content="随造 — 本地优先的 AI 轻应用运行时。">',
    )
    assert.equal(out.includes('随造'), false)
    assert.equal(out.includes('<title>应用</title>'), true)
    assert.equal(out.includes('本地优先'), true)
  })

  it('player builds strip copy and the host build does not', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
    const vite = fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8')
    const sync = fs.readFileSync(path.join(root, 'scripts/sync-mobile-shell-assets.sh'), 'utf8')
    assert.match(vite, /playerPublisherCopyPlugin\(isPlayer\)/)
    assert.match(sync, /neutralize-player-assets\.mjs/)
    assert.doesNotMatch(vite, /playerPublisherCopyPlugin\(true\)/)
  })

  it('does not rewrite the agreement copy under legal/', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'player-copy-'))
    fs.mkdirSync(path.join(root, 'legal'))
    fs.writeFileSync(path.join(root, 'legal', 'terms.html'), '<p>随造官方</p>')
    fs.writeFileSync(path.join(root, 'index.html'), '<title>随造</title>')
    neutralizePublisherTree(root)
    assert.equal(fs.readFileSync(path.join(root, 'legal', 'terms.html'), 'utf8'), '<p>随造官方</p>')
    assert.equal(fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('随造'), false)
  })
})
