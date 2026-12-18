import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createEmptyApp } from '../db.ts'
import {
  allowsUnreadStarterOverwrite,
  EMPTY_STARTER_ATTR,
  EMPTY_STARTER_CSS,
  dropEmptyStarterOverlayFiles,
  emptyStarterEditRejectMessage,
  emptyStarterFinishGateMessage,
  emptyStarterPreviewGateMessage,
  voxelEmptyIslandFinishGateMessage,
  filesForPreviewRain,
  isEmptyStarterApp,
  isEmptyStarterFile,
  nextCreateCoverHold,
  shouldPreserveDiskFiles,
  shouldShowCreateCodeRain,
} from './emptyStarter.ts'

describe('emptyStarterEditRejectMessage', () => {
  it('steers edit_file on starter to write_file', () => {
    assert.match(emptyStarterEditRejectMessage('main.js', 'zh-CN'), /write_file/)
    assert.match(emptyStarterEditRejectMessage('main.js', 'zh-CN'), /空白起始/)
    assert.match(emptyStarterEditRejectMessage('main.js', 'en'), /write_file/)
    assert.match(emptyStarterEditRejectMessage('main.js', 'en'), /blank starter/)
  })
})

describe('isEmptyStarterApp', () => {
  it('detects createEmptyApp files', () => {
    const app = createEmptyApp('测试应用')
    assert.ok(app.files['index.html']?.includes(EMPTY_STARTER_ATTR))
    assert.equal(isEmptyStarterApp(app.files), true)
  })

  it('detects legacy empty apps without the HTML marker', () => {
    assert.equal(
      isEmptyStarterApp({
        'index.html': '<main id="app"><h1>x</h1><p>hint</p></main>',
        'styles.css': 'body{margin:0}',
        'main.js': "const el = document.getElementById('app');\nconsole.log('Sepzok app ready', el);",
      }),
      true,
    )
  })

  it('ignores generated apps that only reuse the ready log', () => {
    assert.equal(
      isEmptyStarterApp({
        'index.html': '<html><body><h1>Real app</h1></body></html>',
        'styles.css': 'body{margin:0}',
        'main.js': "console.log('Sepzok app ready')",
        'game.js': 'export function start() {}',
      }),
      false,
    )
  })

  it('detects page-studio starter files', () => {
    assert.equal(
      isEmptyStarterApp({
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>未命名一页</h1><p>hint</p></main>`,
        'page.data.json': '{"title":"未命名一页","lines":["hint"]}\n',
        'page.theme.json': '{"name":"默认","css":"","tokens":{"bg":"#f5efe4","ink":"#3d2b1f"},"format":{"kind":"poster"}}',
      }),
      true,
    )
    assert.equal(
      isEmptyStarterApp({
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>未命名一页</h1><p>hint</p></main>`,
        'page.data.json': '{"title":"未命名一页","lines":["hint"]}\n',
        'page.theme.json': '{"name":"默认","css":"","tokens":{"bg":"#f5efe4","ink":"#3d2b1f"},"format":{"kind":"poster"}}',
        'extra.js': 'void 0',
      }),
      false,
    )
  })

  it('treats share-seeded empty apps as starter', () => {
    assert.equal(
      isEmptyStarterApp({
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>新应用</h1><p>hint</p></main>`,
        'styles.css': 'body{}',
        'main.js': 'void 0',
        'shared/share-image.png': 'data:image/png;base64,xx',
      }),
      true,
    )
  })

  it('ignores plan.md and plans/n.md when judging empty starter', () => {
    const starter = createEmptyApp('测试应用').files
    assert.equal(
      isEmptyStarterApp({
        ...starter,
        'plan.md': '---\nname: 记花销\n---\n',
        'plans/1.md': '- [ ] 加一笔 <!-- id:i1 -->\n- [ ] 看合计 <!-- id:i2 -->\n',
      }),
      true,
    )
  })

  it('treats plan-only file maps as empty starter (need first app version)', () => {
    assert.equal(
      isEmptyStarterApp({
        'plans/1.md': '- [ ] 加一笔 <!-- id:i1 -->\n- [ ] 看合计 <!-- id:i2 -->\n',
      }),
      true,
    )
    assert.equal(
      isEmptyStarterApp({
        'plans/1.md': '- [ ] 加一笔\n',
        'main.js': 'export const real = 1',
      }),
      false,
    )
  })

  it('drops rain once the stub page gains real markup', () => {
    assert.equal(
      isEmptyStarterApp({
        'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>x</h1><p>hint</p><div id="root"></div></main>`,
        'main.js': "console.log('Sepzok app ready')",
      }),
      false,
    )
  })

  it('keeps disk when incoming is empty or a stale starter', () => {
    const starter = createEmptyApp('测试应用').files
    const real = {
      'index.html': '<html><body><canvas id="stage"></canvas></body></html>',
      'main.js': '/* 弹跳印章 */\n(function () {})();',
      'styles.css': 'body{margin:0}',
    }
    assert.equal(shouldPreserveDiskFiles({}, real), true)
    assert.equal(shouldPreserveDiskFiles(starter, real), true)
    assert.equal(shouldPreserveDiskFiles(starter, starter), false)
    assert.equal(shouldPreserveDiskFiles(starter, {}), false)
    assert.equal(shouldPreserveDiskFiles(real, starter), false)
  })

  it('native rain files keep the app map instead of the emptied preview map', () => {
    const appFiles = {
      'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>x</h1><p>hint</p></main>`,
    }
    assert.equal(
      filesForPreviewRain({
        nativeIsolatePreview: true,
        previewMap: {},
        appFiles,
      }),
      appFiles,
    )
    assert.deepEqual(
      filesForPreviewRain({
        nativeIsolatePreview: false,
        previewMap: { 'index.html': '<html></html>' },
        appFiles,
      }),
      { 'index.html': '<html></html>' },
    )
  })

  it('hides rain in skin mode and after index.html is replaced', () => {
    const files = {
      'index.html': `<main id="app" ${EMPTY_STARTER_ATTR}="1"><h1>x</h1><p>hint</p></main>`,
    }
    assert.equal(shouldShowCreateCodeRain({ skinMode: true, files }), false)
    assert.equal(shouldShowCreateCodeRain({ skinMode: false, files }), true)
    assert.equal(
      shouldShowCreateCodeRain({
        skinMode: false,
        files: { 'index.html': '<html><body>real</body></html>' },
      }),
      false,
    )
  })

  it('holds cover for the whole first-create turn', () => {
    assert.equal(
      nextCreateCoverHold({
        busy: true,
        filesAreStarter: true,
        coverAlreadyShowing: false,
      }),
      true,
    )
    assert.equal(
      nextCreateCoverHold({
        busy: true,
        filesAreStarter: false,
        coverAlreadyShowing: true,
      }),
      true,
    )
    assert.equal(
      nextCreateCoverHold({
        busy: true,
        filesAreStarter: false,
        coverAlreadyShowing: false,
      }),
      false,
    )
    assert.equal(
      nextCreateCoverHold({
        busy: false,
        filesAreStarter: true,
        coverAlreadyShowing: true,
      }),
      false,
    )
  })

  it('keeps rain after the first real files while the create turn is still held', () => {
    const real = { 'index.html': '<html><body>real</body></html>' }
    assert.equal(
      shouldShowCreateCodeRain({
        skinMode: false,
        files: real,
        holdCreateCover: true,
      }),
      true,
    )
    assert.equal(
      shouldShowCreateCodeRain({
        skinMode: true,
        files: real,
        holdCreateCover: true,
      }),
      false,
    )
    assert.equal(
      shouldShowCreateCodeRain({
        skinMode: false,
        files: real,
        holdCreateCover: false,
      }),
      false,
    )
  })
})

describe('unread starter overwrite', () => {
  it('allows slim packs to replace prefab files one by one', () => {
    const app = createEmptyApp('测试应用')
    assert.equal(isEmptyStarterFile('styles.css', app.files['styles.css'] || ''), true)
    assert.equal(app.files['styles.css'], EMPTY_STARTER_CSS)
    assert.equal(
      allowsUnreadStarterOverwrite('official.suite', 'index.html', app.files['index.html'] || ''),
      true,
    )
    assert.equal(
      allowsUnreadStarterOverwrite(
        'official.standalone',
        'styles.css',
        app.files['styles.css'] || '',
      ),
      true,
    )
    assert.equal(
      allowsUnreadStarterOverwrite('official.app', 'index.html', app.files['index.html'] || ''),
      true,
    )
    assert.equal(allowsUnreadStarterOverwrite('official.app', 'index.html', ''), true)
    assert.equal(
      allowsUnreadStarterOverwrite(
        'official.suite',
        'index.html',
        '<!doctype html><h1>倒数</h1>',
      ),
      false,
    )
    assert.equal(
      allowsUnreadStarterOverwrite(
        'official.suite',
        'styles.css',
        ':root { --primary: #4caf50; }',
      ),
      false,
    )
  })
})

describe('empty starter Agent gates', () => {
  it('blocks preview on the prefab and MiniCPM finish only', () => {
    const app = createEmptyApp('测试应用')
    assert.match(emptyStarterPreviewGateMessage(app.files) || '', /空白起始页/)
    assert.match(
      emptyStarterFinishGateMessage(app.files, 'official.standalone') || '',
      /空白起始页/,
    )
    assert.match(
      emptyStarterFinishGateMessage(app.files, 'official.minicpm') || '',
      /空白起始页/,
    )
    assert.match(
      emptyStarterFinishGateMessage(app.files, 'official.suite') || '',
      /围栏贴齐/,
    )
    assert.match(
      emptyStarterFinishGateMessage(app.files, 'official.minicpm2b') || '',
      /围栏贴齐/,
    )
    assert.equal(emptyStarterFinishGateMessage(app.files, 'official.app'), null)
    assert.match(
      emptyStarterFinishGateMessage(app.files, 'official.app', 'zh-CN', true) || '',
      /空白起始页/,
    )
    assert.match(
      voxelEmptyIslandFinishGateMessage(app.files, 'official.voxel') || '',
      /空白起始世界/,
    )
    assert.match(
      voxelEmptyIslandFinishGateMessage(
        { ...app.files, 'voxel.json': '{}' },
        'official.voxel',
      ) || '',
      /空白起始世界/,
    )
    assert.equal(
      voxelEmptyIslandFinishGateMessage(
        { ...app.files, 'world.pvox': 'x' },
        'official.voxel',
      ),
      null,
    )
    assert.match(
      voxelEmptyIslandFinishGateMessage(
        {
          ...app.files,
          'main.js':
            '(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: "tree", style: "oak", origin: [0, 0, 0] }); })();\n',
        },
        'official.voxel',
      ) || '',
      /lookAt/,
    )
    assert.equal(
      voxelEmptyIslandFinishGateMessage(
        {
          ...app.files,
          'main.js':
            '(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: "tree", style: "oak", origin: [0, 0, 0] }); await world.lookAt({ origin: { x: 0, y: 6, z: 0 } }); })();\n',
        },
        'official.voxel',
      ),
      null,
    )
    assert.match(
      emptyStarterPreviewGateMessage({ 'voxel.json': '{}' }) || '',
      /空白起始世界/,
    )
    const worldAndStarter = createEmptyApp('岛')
    worldAndStarter.files['voxel.json'] = '{}'
    assert.match(
      emptyStarterPreviewGateMessage(worldAndStarter.files, 'zh-CN', {
        harnessPackId: 'official.voxel',
      }) || '',
      /空白起始世界/,
    )
    assert.equal(
      emptyStarterPreviewGateMessage({
        'index.html': '<main id="app"><h1>倒数</h1><button>开始</button></main>',
      }),
      null,
    )
  })

  it('blocks preview and MiniCPM finish when HTML links leftover starter CSS or JS', () => {
    const starter = createEmptyApp('测试应用').files
    const linked = {
      'index.html':
        '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head><body><h1>倒数</h1><script src="./main.js"></script></body></html>',
      'styles.css': starter['styles.css'] || '',
      'main.js': starter['main.js'] || '',
    }
    assert.match(emptyStarterPreviewGateMessage(linked) || '', /\.\/styles\.css/)
    assert.match(
      emptyStarterFinishGateMessage(linked, 'official.standalone') || '',
      /\.\/main\.js/,
    )
    assert.equal(emptyStarterFinishGateMessage(linked, 'official.app'), null)
    const landed = {
      ...linked,
      'styles.css': 'body{margin:0;color:#14201a}',
      'main.js': 'function boot() {}\ndocument.addEventListener("DOMContentLoaded", boot)\n',
    }
    assert.equal(emptyStarterPreviewGateMessage(landed), null)
    assert.equal(emptyStarterFinishGateMessage(landed, 'official.standalone'), null)
  })

  it('drops prefab overlay files for a declared world', () => {
    const app = createEmptyApp('岛')
    const dropped = dropEmptyStarterOverlayFiles(app.files)
    assert.ok(dropped.includes('index.html'))
    assert.equal(app.files['index.html'], undefined)
  })
})
