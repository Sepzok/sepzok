import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { sortChannels } from './public/util.js'

const dir = join(dirname(fileURLToPath(import.meta.url)), 'public')
const read = (name) => readFileSync(join(dir, name), 'utf8')
const all = readdirSync(dir)
  .map((name) => read(name))
  .join('\n')

test('the board has three separate tabs and loads offline', () => {
  const html = read('index.html')
  assert.match(html, /data-tab="assembly"/)
  assert.match(html, /data-tab="impact"/)
  assert.match(html, /data-tab="progress"/)
  assert.match(html, /type="module" src="\/app\.js"/)
  assert.doesNotMatch(all, /cdn\.jsdelivr|unpkg\.com|mermaid/)
})

test('assembly shows layers, concrete plugins, and relations; no change state', () => {
  const app = read('app.js')
  const matrix = read('matrix.js')
  const detail = read('detail.js')
  assert.match(app, /data-testid="layer-assembly"/)
  assert.match(app, /seg\('pool-filter'/)
  assert.match(app, /data-testid="detail"/)
  assert.match(matrix, /data-testid="matrix"/)
  assert.match(matrix, /data-select="plugin:/)
  assert.match(matrix, /data-select="channel:/)
  assert.match(detail, /data-testid="kernel-layer"/)
  assert.match(detail, /data-testid="issues"/)
  assert.match(detail, /被依赖/)
  assert.match(detail, /装配在/)
  assert.match(read('graph.js'), /data-testid="dependency-graph"/)
  const assemblyShell = app.slice(app.indexOf('function assemblyShell'), app.indexOf('function filteredPlugins'))
  assert.doesNotMatch(assemblyShell, /changes|impact|波及/)
})

test('change impact separates code change, wave, and assembly edits', () => {
  const app = read('app.js')
  const view = read('impact-view.js')
  assert.match(app, /data-testid="lens-presets"/)
  assert.match(app, /data-testid="commit-picker"/)
  assert.match(app, /起点（不含这一次）/)
  assert.match(app, /终点（含这一次）/)
  assert.match(app, /data-once=/)
  assert.match(app, /let gen = 0/)
  for (const id of ['band-kernel', 'band-plugins', 'band-channels', 'band-matrix', 'impact-tiles']) {
    assert.match(view, new RegExp(`data-testid="${id}"`))
  }
  assert.match(view, /tag chg/)
  assert.match(view, /tag wave/)
  assert.match(view, /tag add/)
  assert.match(view, /契约变化/)
  assert.match(view, /只动了工具链/)
})

test('buttons share one size and nothing uses native select', () => {
  const css = read('app.css')
  assert.match(css, /\.btn\s*\{[^}]*min-width:\s*7\.5rem/)
  assert.match(css, /\.custom\[hidden\]\s*\{[^}]*display:\s*none/)
  assert.doesNotMatch(all, /<select/)
})

test('every module in public/ parses', async () => {
  const { spawnSync } = await import('node:child_process')
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const out = spawnSync(process.execPath, ['--check', join(dir, name)], { encoding: 'utf8' })
    assert.equal(out.status, 0, `${name}: ${out.stderr}`)
  }
})

test('each preview column sits directly after the official channel it mirrors', () => {
  const ids = sortChannels([
    { id: 'android-oss-release', product: 'oss', platform: 'android', officialId: 'android-oss-sideload' },
    { id: 'ios-oss', product: 'oss', platform: 'ios', officialId: null },
    { id: 'android-cn-sideload', product: 'commercial', platform: 'android', officialId: null },
    { id: 'android-oss-sideload', product: 'oss', platform: 'android', officialId: null },
  ]).map((c) => c.id)
  assert.deepEqual(ids, ['android-oss-sideload', 'android-oss-release', 'ios-oss', 'android-cn-sideload'])
})
