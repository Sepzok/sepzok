import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { buildEmptyApp } from '../durableStore/emptyApp.ts'
import { EMPTY_STARTER_ATTR } from './emptyStarter.ts'
import { DRAW_PACKAGE_PREFIX } from '../draw/identity.ts'
import { VOXEL_PACKAGE_PREFIX } from '../voxel/identity.ts'
import { shouldOpenEmptyStarterInStudio } from './openEmptyStarter.ts'

const here = dirname(fileURLToPath(import.meta.url))

function landedFiles(): Record<string, string> {
  return {
    'index.html': '<!doctype html><html><body><h1>记账</h1></body></html>',
    'styles.css': 'body{margin:0}',
    'main.js': 'document.body.dataset.ready = "1"\n',
  }
}

describe('shouldOpenEmptyStarterInStudio', () => {
  it('redirects createEmptyApp, legacy stub, and page-studio starters', () => {
    const prefab = buildEmptyApp({ name: '测试应用', hint: 'hint' })
    assert.equal(shouldOpenEmptyStarterInStudio(prefab), true)

    assert.equal(
      shouldOpenEmptyStarterInStudio({
        files: {
          'index.html': '<main id="app"><h1>x</h1><p>hint</p></main>',
          'styles.css': 'body{margin:0}',
          'main.js':
            "const el = document.getElementById('app');\nconsole.log('Sepzok app ready', el);",
        },
      }),
      true,
    )

    assert.equal(
      shouldOpenEmptyStarterInStudio({
        files: {
          'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>未命名一页</h1><p>hint</p></main>`,
          'page.data.json':
            '{"title":"未命名一页","lines":["hint"]}\n',
          'page.theme.json':
            '{"name":"默认","css":"","tokens":{"bg":"#f5efe4","ink":"#3d2b1f"},"format":{"kind":"poster"}}',
        },
      }),
      true,
    )
  })

  it('does not redirect a landed page, play, draw, voxel, or home skin', () => {
    assert.equal(
      shouldOpenEmptyStarterInStudio({ files: landedFiles() }),
      false,
    )
    const starter = buildEmptyApp({ name: '空', hint: 'hint' }).files
    assert.equal(
      shouldOpenEmptyStarterInStudio({
        packageKey: `${DRAW_PACKAGE_PREFIX}demo:hash`,
        files: starter,
      }),
      false,
    )
    assert.equal(
      shouldOpenEmptyStarterInStudio({
        packageKey: `${VOXEL_PACKAGE_PREFIX}demo`,
        files: starter,
      }),
      false,
    )
    assert.equal(
      shouldOpenEmptyStarterInStudio({
        role: 'home',
        files: starter,
      }),
      false,
    )
    assert.equal(
      shouldOpenEmptyStarterInStudio({
        presetId: 'home-v1',
        files: starter,
      }),
      false,
    )
  })
})

describe('openRun empty-starter wiring', () => {
  it('toasts and opens Studio before navigating to run', () => {
    const app = readAppSource()
    assert.match(app, /shouldOpenEmptyStarterInStudio\(app\)/)
    assert.match(
      app,
      /if \(shouldOpenEmptyStarterInStudio\(app\)\) \{[\s\S]*?consumePendingQuickAction\(id\)[\s\S]*?chrome\.inUse\.emptyStarterOpen[\s\S]*?openStudio\(app, \{ intent: 'edit', openChat: true \}\)[\s\S]*?return[\s\S]*?\}/,
    )
    assert.match(app, /<HostToast[\s\S]*overApp/)
    const redirect = app.match(
      /if \(shouldOpenEmptyStarterInStudio\(app\)\) \{[\s\S]*?return[\s\S]*?\}/,
    )
    assert.ok(redirect)
    assert.doesNotMatch(redirect[0], /navigateView\('run'/)
    const voxelThenRedirect = app.search(/if \(isVoxelWorldApp\(app\)\)/)
    const emptyRedirect = app.search(/if \(shouldOpenEmptyStarterInStudio\(app\)\)/)
    const trial = app.search(/if \(isTrialApp\(app\)\)/)
    assert.ok(voxelThenRedirect >= 0)
    assert.ok(emptyRedirect > voxelThenRedirect)
    assert.ok(trial > emptyRedirect)
  })
})
