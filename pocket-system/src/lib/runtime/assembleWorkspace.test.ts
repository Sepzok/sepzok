import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { formatAssetKitStub } from '../assetKits/stub.ts'
import { describe, it } from 'node:test'
import {
  EXTERNAL_ASSET_KIT_WORKSPACE,
  hostedScriptSrcForWorkspacePath,
} from '../assetKits/hosted.ts'
import { buildRuntimeDocument } from '../runtime.ts'
import {
  assembleAppHtml,
  getAssembleWorkspaceJs,
  HOSTED_ASSET_KIT_WORKSPACE as assembleWorkspace,
  hostedScriptSrcForWorkspacePath as assembleHostedSrc,
  isAppTestAssetPath,
  isRuntimeExternalAssetUrl,
  listUnresolvedWorkspaceRefs,
  normalizeWorkspaceRefPath,
  stripModuleSyntax,
  stripUnresolvedRelativeAssetTags,
} from './assembleWorkspace.mjs'

const PREVIEW_OFF = {
  deviceBridge: false,
  clipboardBridge: false,
  connectionsBridge: false,
} as const

describe('assembleWorkspace lockstep', () => {
  it('keeps hosted kit URLs aligned with hosted.ts', () => {
    assert.deepEqual(assembleWorkspace, { ...EXTERNAL_ASSET_KIT_WORKSPACE })
    for (const path of Object.values(EXTERNAL_ASSET_KIT_WORKSPACE)) {
      assert.equal(assembleHostedSrc(path), hostedScriptSrcForWorkspacePath(path))
    }
    assert.equal(assembleHostedSrc('lib/starterAssets.js'), null)
    assert.equal(hostedScriptSrcForWorkspacePath('lib/starterAssets.js'), null)
    const shelf = globalThis as { __SEPZOK_SHELF_HOST__?: string }
    const prevHost = shelf.__SEPZOK_SHELF_HOST__
    shelf.__SEPZOK_SHELF_HOST__ = 'https://packs.example'
    try {
      assert.equal(
        assembleHostedSrc('lib/starterAssets.js'),
        'https://packs.example/asset-kits/modules/textures-core.js',
      )
      assert.equal(
        assembleHostedSrc('lib/cc0Pbr.js'),
        'https://packs.example/asset-kits/modules/cc0-pbr.js',
      )
    } finally {
      shelf.__SEPZOK_SHELF_HOST__ = prevHost
    }
    assert.match(assembleHostedSrc.toString(), /\/asset-kits\/modules\//)
  })

  it('skips tests/** and flattens ESM the same way preview does', () => {
    const files = {
      'index.html':
        '<!doctype html><html><head></head><body>' +
        '<script type="module" src="./lib.js"></script>' +
        '<script type="module" src="./main.js"></script>' +
        '</body></html>',
      'lib.js': 'export function score() { return 1 }\n',
      'main.js': "import { score } from './lib.js'\nwindow.__score = score\n",
      'tests/ui.js': 'pocketTest.run(async function () {})',
    }
    const assembled = assembleAppHtml(files, 'index.html')
    const { srcdoc } = buildRuntimeDocument(files, 'index.html', PREVIEW_OFF)
    assert.doesNotMatch(assembled, /pocketTest/)
    assert.doesNotMatch(srcdoc, /pocketTest/)
    assert.match(assembled, /function score\(\)/)
    assert.match(srcdoc, /function score\(\)/)
    assert.match(assembled, /window\.__score = score/)
    assert.match(srcdoc, /window\.__score = score/)
    assert.doesNotMatch(assembled, /^\s*import\s/m)
  })

  it('keeps fat kits on the shelf host and omits them when the host is absent', () => {
    const g = globalThis as { __SEPZOK_SHELF_HOST__?: string }
    const prev = g.__SEPZOK_SHELF_HOST__
    const files = {
      'index.html':
        '<!doctype html><html><head></head><body>' +
        '<script src="./lib/cc0Pbr.js"></script>' +
        '</body></html>',
      'lib/cc0Pbr.js': 'window.__mustNotInline = 1',
    }
    g.__SEPZOK_SHELF_HOST__ = ''
    try {
      assert.doesNotMatch(assembleAppHtml(files, 'index.html'), /cc0-pbr\.js/)
      assert.doesNotMatch(assembleAppHtml(files, 'index.html'), /__mustNotInline/)
      g.__SEPZOK_SHELF_HOST__ = 'https://packs.example'
      const assembled = assembleAppHtml(files, 'index.html')
      const { srcdoc } = buildRuntimeDocument(files, 'index.html', PREVIEW_OFF)
      assert.match(assembled, /https:\/\/packs\.example\/asset-kits\/modules\/cc0-pbr\.js/)
      assert.match(srcdoc, /https:\/\/packs\.example\/asset-kits\/modules\/cc0-pbr\.js/)
      assert.doesNotMatch(assembled, /__mustNotInline/)
      assert.doesNotMatch(srcdoc, /__mustNotInline/)
    } finally {
      g.__SEPZOK_SHELF_HOST__ = prev
    }
  })

  it('compiles away missing relative scripts and styles without creating files', () => {
    const files = {
      'index.html':
        '<!doctype html><html><head>' +
        '<link rel="stylesheet" href="./missing.css" />' +
        '<link rel="stylesheet" href="https://cdn.example/app.css" />' +
        '</head><body>' +
        '<script src="./questions.js"></script>' +
        '<script src="music.js"></script>' +
        '<script src=pinyin.js></script>' +
        '<script src="https://cdn.example/app.js"></script>' +
        '<script src="./main.js"></script>' +
        '</body></html>',
      'main.js': 'window.__main = 1',
    }
    const assembled = assembleAppHtml(files, 'index.html')
    const { srcdoc } = buildRuntimeDocument(files, 'index.html', PREVIEW_OFF)
    assert.match(assembled, /window\.__main = 1/)
    assert.match(srcdoc, /window\.__main = 1/)
    assert.doesNotMatch(assembled, /questions\.js/)
    assert.doesNotMatch(assembled, /music\.js/)
    assert.doesNotMatch(assembled, /pinyin\.js/)
    assert.doesNotMatch(assembled, /missing\.css/)
    assert.doesNotMatch(srcdoc, /questions\.js/)
    assert.doesNotMatch(assembled, /appassets/)
    assert.match(assembled, /https:\/\/cdn\.example\/app\.js/)
    assert.match(assembled, /https:\/\/cdn\.example\/app\.css/)
    assert.equal(Object.keys(files).includes('questions.js'), false)
    assert.equal(Object.prototype.hasOwnProperty.call(files, 'missing.css'), false)
  })

  it('treats only scheme URLs as runtime-external', () => {
    assert.equal(isRuntimeExternalAssetUrl('https://cdn.example/a.js'), true)
    assert.equal(isRuntimeExternalAssetUrl('//cdn.example/a.js'), true)
    assert.equal(isRuntimeExternalAssetUrl('data:text/css,x'), true)
    assert.equal(isRuntimeExternalAssetUrl('blob:https://x/1'), true)
    assert.equal(isRuntimeExternalAssetUrl('./questions.js'), false)
    assert.equal(isRuntimeExternalAssetUrl('questions.js'), false)
    const leftover = stripUnresolvedRelativeAssetTags(
      '<script src="./gone.js"></script><script src="https://ok.example/a.js"></script>',
    )
    assert.doesNotMatch(leftover, /gone\.js/)
    assert.match(leftover, /https:\/\/ok\.example\/a\.js/)
    assert.match(
      stripUnresolvedRelativeAssetTags('<script data-src="./gone.js"></script>'),
      /data-src="\.\/gone\.js"/,
    )
    const queried = stripUnresolvedRelativeAssetTags('<script src=foo.js?v=1></script>')
    assert.doesNotMatch(queried, /foo\.js/)
  })

  it('strips relative media fetch attrs and keeps the element', () => {
    const files = {
      'index.html':
        '<!doctype html><html><body>' +
        '<img src="./cover.png" alt="封面" />' +
        '<img src="data:image/png;base64,aa" alt="内嵌" />' +
        '<img srcset="./a.png 1x, https://cdn.example/b.png 2x" alt="混合" />' +
        '<audio src="./sfx.mp3" controls></audio>' +
        '<video poster="./poster.jpg" src="https://cdn.example/v.mp4"></video>' +
        '<source src="./clip.webm" type="video/webm" />' +
        '</body></html>',
    }
    const assembled = assembleAppHtml(files, 'index.html')
    assert.match(assembled, /<img[^>]*alt="封面"/)
    assert.doesNotMatch(assembled, /cover\.png/)
    assert.match(assembled, /data:image\/png;base64,aa/)
    assert.doesNotMatch(assembled, /a\.png/)
    assert.doesNotMatch(assembled, /sfx\.mp3/)
    assert.doesNotMatch(assembled, /poster\.jpg/)
    assert.match(assembled, /https:\/\/cdn\.example\/v\.mp4/)
    assert.doesNotMatch(assembled, /clip\.webm/)
    assert.match(assembled, /<audio[^>]*controls/)
    assert.match(assembled, /<video[^>]*src="https:\/\/cdn\.example\/v\.mp4"/)
  })

  it('exports the same test-path and flatten helpers preview re-exports', () => {
    assert.equal(isAppTestAssetPath('tests/ui.js'), true)
    assert.equal(isAppTestAssetPath('main.js'), false)
    const flat = stripModuleSyntax(
      "import { x } from './x.js'\nexport function y() { return 1 }\n",
    )
    assert.doesNotMatch(flat, /import /)
    assert.match(flat, /function y\(\)/)
  })

  it('lists unresolved relative refs from source HTML, not the compiled document', () => {
    const files = {
      'index.html':
        '<!doctype html><html><body>' +
        '<script src="./questions.js"></script>' +
        '<script src="./main.js"></script>' +
        '<script src="https://cdn.example/app.js"></script>' +
        '<script data-src="./ghost.js"></script>' +
        '<img src="./cover.png" alt="封面" />' +
        '<img src="data:image/png;base64,aa" alt="内嵌" />' +
        '<a href="about.html">关于</a>' +
        '<a href="#top">回顶</a>' +
        '<a href="https://cdn.example/x">外链</a>' +
        '<iframe src="./embed.html"></iframe>' +
        '</body></html>',
      'main.js': 'window.__main = 1',
      'about.html': '<p>另一页</p>',
    }
    const refs = listUnresolvedWorkspaceRefs(files['index.html'], files)
    assert.deepEqual(
      refs.map((r) => `${r.kind}:${r.path}`).sort(),
      ['media:cover.png', 'missing:questions.js', 'page:about.html', 'page:embed.html'],
    )
    const withPng = { ...files, 'cover.png': 'data:image/png;base64,aa' }
    assert.deepEqual(
      listUnresolvedWorkspaceRefs(files['index.html'], withPng)
        .map((r) => `${r.kind}:${r.path}`)
        .sort(),
      ['media:cover.png', 'missing:questions.js', 'page:about.html', 'page:embed.html'],
    )
    assert.equal(normalizeWorkspaceRefPath('./about.html#x?v=1'), 'about.html')
    const assembled = assembleAppHtml(files, 'index.html')
    assert.doesNotMatch(assembled, /questions\.js/)
    assert.doesNotMatch(assembled, /cover\.png/)
    assert.doesNotMatch(assembled, /about\.html/)
    assert.doesNotMatch(assembled, /embed\.html/)
    assert.match(assembled, /window\.__main = 1/)
    assert.match(assembled, /data-src="\.\/ghost\.js"/)
    assert.match(assembled, /<a[^>]*href="#top"/)
    assert.match(assembled, /https:\/\/cdn\.example\/x/)
    assert.match(assembled, />关于</)
  })

  it("preserves $', $$, $&, and $` verbatim inside inlined JS and CSS", () => {
    const files = {
      'index.html':
        '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head>' +
        '<body><div id="cur"></div><script src="./budgets.js"></script></body></html>',
      'styles.css': ".cur::before { content: '$'; /* $$ $& $` $' */ }\n",
      'budgets.js':
        "function currency() {\n" +
        "  var a = '$';\n" +
        "  var b = '$$';\n" +
        "  var c = '$&';\n" +
        "  var d = \"$`\";\n" +
        "  return a + b + c + d;\n" +
        "}\n",
    }
    const assembled = assembleAppHtml(files, 'index.html')
    const { srcdoc } = buildRuntimeDocument(files, 'index.html', PREVIEW_OFF)
    for (const out of [assembled, srcdoc]) {
      assert.match(out, /var a = '\$';/)
      assert.match(out, /var b = '\$\$';/)
      assert.match(out, /var c = '\$&';/)
      assert.match(out, /content: '\$';/)
      const scripts = [...out.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
      assert.ok(scripts.length > 0)
      for (const m of scripts) {
        if (!m[1].trim()) continue
        assert.doesNotThrow(() => new Function(m[1]))
      }
    }
  })
})

it('runs saved scripts and resolves retired pack stubs in previews and guest pages only with a host', () => {
  const shelf = globalThis as { __SEPZOK_SHELF_HOST__?: string }
  const prevHost = shelf.__SEPZOK_SHELF_HOST__
  const path = 'lib/cc0Sample.js'
  const files = {
    'index.html': '<body><script src="./lib/cc0Sample.js"></script><script src="main.js"></script></body>',
    'main.js': 'useSavedKit()',
    [path]: 'window.savedKit = true',
  }
  try {
    shelf.__SEPZOK_SHELF_HOST__ = ''
    assert.match(assembleAppHtml(files), /window.savedKit = true[\s\S]*useSavedKit/)
    files[path] = formatAssetKitStub({ id: 'cc0-sample', bytes: 120, sha256: 'f'.repeat(64) })
    assert.doesNotMatch(assembleAppHtml(files), /src=|asset-kits/)
    shelf.__SEPZOK_SHELF_HOST__ = 'https://packs.example'
    const guest = runInNewContext(getAssembleWorkspaceJs() + '\nassembleAppHtml') as typeof assembleAppHtml
    for (const assemble of [guest, assembleAppHtml]) {
      assert.match(assemble(files), /https:\/\/packs\.example\/asset-kits\/modules\/cc0-sample\.js[\s\S]*useSavedKit/)
      assert.doesNotMatch(assemble({ ...files, [path]: files[path]!.replace('sample', 'other') }), /asset-kits/)
      assert.doesNotMatch(assemble({ ...files, [path]: files[path]!.replace('sample', '../other') }), /asset-kits/)
    }
  } finally {
    shelf.__SEPZOK_SHELF_HOST__ = prevHost
  }
})
