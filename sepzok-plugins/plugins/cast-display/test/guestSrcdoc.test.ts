import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { renderDisplayGuestHtml } from '../web/displayCast/guestHtml.ts'
import {
  BUILD_GUEST_SRCDOC_JS,
  buildGuestSrcdoc,
  GUEST_IFRAME_SANDBOX,
} from '../web/displayCast/guestSrcdoc.ts'

describe('guest srcdoc', () => {
  it('inlines a fixture package and stamps a null cloud root on LAN', () => {
    const srcdoc = buildGuestSrcdoc(
      {
        app: {
          files: {
            'index.html': '<!doctype html><html><head></head><body><p>展板</p></body></html>',
            'app.js': 'window.__ok = 1',
          },
        },
      },
      null,
    )
    assert.match(srcdoc, /展板/)
    assert.match(srcdoc, /<\/script>/)
    assert.doesNotMatch(srcdoc, /<\\\/script>/)
    assert.equal(
      (srcdoc.match(/<script\b/gi) || []).length,
      (srcdoc.match(/<\/script>/gi) || []).length,
    )
    assert.match(srcdoc, /getApiBase:function\(\)\{return null;\}/)
    assert.match(srcdoc, /window\.__ok = 1/)
    assert.doesNotMatch(srcdoc, /sepzok\.speech/)
    assert.doesNotMatch(GUEST_IFRAME_SANDBOX, /same-origin/)
    assert.match(GUEST_IFRAME_SANDBOX, /allow-scripts/)
  })

  it('injects a parent-posted speech stub only when asked', () => {
    const srcdoc = buildGuestSrcdoc(
      {
        app: {
          files: {
            'index.html': '<!doctype html><html><head></head><body><p>展板</p></body></html>',
          },
        },
      },
      null,
      { speech: true },
    )
    assert.match(srcdoc, /window\.sepzok\.speech/)
    assert.match(srcdoc, /sepzok-speech-record/)
    assert.doesNotMatch(srcdoc, /capability\.invoke/)
  })

  it('seeds localStorage from displayStorage before app scripts run', () => {
    const srcdoc = buildGuestSrcdoc(
      {
        app: { files: { 'index.html': '<html><head></head></html>' } },
        displayStorage: { 'my-app-notes': '会议纪要', sneak: '</script>' },
      },
      null,
    )
    assert.match(srcdoc, /会议纪要/)
    assert.match(srcdoc, /\\u003c\/script>/)
    assert.doesNotMatch(srcdoc, /sneak":"</)
  })

  it('stamps the online api base when provided', () => {
    const srcdoc = buildGuestSrcdoc(
      { app: { files: { 'index.html': '<html><head></head></html>' } } },
      'https://example.test',
    )
    assert.match(srcdoc, /https:\/\/example.test/)
  })

  it('does not inline tests/** or leave import/export in classic scripts', () => {
    const srcdoc = buildGuestSrcdoc(
      {
        app: {
          files: {
            'index.html':
              '<!doctype html><html><head></head><body>' +
              '<script type="module" src="./lib.js"></script>' +
              '<script type="module" src="./main.js"></script>' +
              '</body></html>',
            'lib.js': 'export function score() { return 1 }\n',
            'main.js':
              "import { score } from '../web/displayCast/lib.js'\nwindow.__score = score\n",
            'tests/ui.js': 'pocketTest.run(async function () {})',
            'tests/unit.js': 'pocketTest.done()',
          },
        },
      },
      null,
    )
    assert.doesNotMatch(srcdoc, /pocketTest/)
    assert.doesNotMatch(srcdoc, /pocket-interact/)
    assert.doesNotMatch(srcdoc, /tests\/ui\.js/)
    assert.match(srcdoc, /function score\(\)/)
    assert.match(srcdoc, /window\.__score = score/)
    assert.doesNotMatch(srcdoc, /^\s*import\s/m)
    assert.doesNotMatch(srcdoc, /^\s*export\s/m)
    const libAt = srcdoc.indexOf('function score()')
    const mainAt = srcdoc.indexOf('window.__score')
    assert.ok(libAt >= 0 && mainAt > libAt)
  })

  it('drops missing relative scripts instead of leaving host-origin src', () => {
    const srcdoc = buildGuestSrcdoc(
      {
        app: {
          files: {
            'index.html':
              '<!doctype html><html><head></head><body>' +
              '<script src="./questions.js"></script>' +
              '<script src="./main.js"></script>' +
              '</body></html>',
            'main.js': 'window.__guest = 1',
          },
        },
      },
      null,
    )
    assert.match(srcdoc, /window\.__guest = 1/)
    assert.doesNotMatch(srcdoc, /questions\.js/)
    assert.doesNotMatch(srcdoc, /<script[^>]+src=["'][^"']*questions/)
  })

  it('omits fat kits when the shelf host is absent', () => {
    const g = globalThis as { __SEPZOK_SHELF_HOST__?: string }
    const prev = g.__SEPZOK_SHELF_HOST__
    g.__SEPZOK_SHELF_HOST__ = ''
    try {
      const srcdoc = buildGuestSrcdoc(
        {
          app: {
            files: {
              'index.html':
                '<!doctype html><html><head></head><body>' +
                '<script src="./lib/cc0Pbr.js"></script>' +
                '</body></html>',
              'lib/cc0Pbr.js': 'window.__mustNotInline = 1',
            },
          },
        },
        null,
      )
      assert.doesNotMatch(srcdoc, /asset-kits\/modules\/cc0-pbr\.js/)
      assert.doesNotMatch(srcdoc, /__mustNotInline/)
    } finally {
      g.__SEPZOK_SHELF_HOST__ = prev
    }
  })

  it('loads fat kits from the shelf host instead of inlining', () => {
    const g = globalThis as { __SEPZOK_SHELF_HOST__?: string }
    const prev = g.__SEPZOK_SHELF_HOST__
    g.__SEPZOK_SHELF_HOST__ = 'https://packs.example'
    try {
      const srcdoc = buildGuestSrcdoc(
        {
          app: {
            files: {
              'index.html':
                '<!doctype html><html><head></head><body>' +
                '<script src="./lib/cc0Pbr.js"></script>' +
                '</body></html>',
              'lib/cc0Pbr.js': 'window.__mustNotInline = 1',
            },
          },
        },
        null,
      )
      assert.match(srcdoc, /https:\/\/packs\.example\/asset-kits\/modules\/cc0-pbr\.js/)
      assert.doesNotMatch(srcdoc, /__mustNotInline/)
    } finally {
      g.__SEPZOK_SHELF_HOST__ = prev
    }
  })

  it('guest-page copy of the builder closes the stub script', () => {
    const html = new Function(
      BUILD_GUEST_SRCDOC_JS +
        '; return buildGuestSrcdoc({app:{files:{"index.html":"<p>x</p>"}}}, null)',
    )()
    assert.match(html, /<\/script>/)
    assert.match(html, /<p>x<\/p>/)
    assert.doesNotMatch(html, /<\\\/script>/)
  })

  it('embeds the same assembler in the computer guest page', () => {
    assert.doesNotMatch(BUILD_GUEST_SRCDOC_JS, /<\/script/i)
    assert.match(BUILD_GUEST_SRCDOC_JS, /isAppTestAssetPath/)
    assert.match(BUILD_GUEST_SRCDOC_JS, /stripModuleSyntax/)
    assert.match(BUILD_GUEST_SRCDOC_JS, /assembleAppHtml/)
    assert.match(BUILD_GUEST_SRCDOC_JS, /stripUnresolvedRelativeAssetTags/)
    const html = renderDisplayGuestHtml({
      apiBase: '',
      code: 'abcd1234',
      claimUrl: 'http://192.168.1.8:9/display',
      cloudApiBase: null,
    })
    assert.match(html, /isAppTestAssetPath/)
    assert.match(html, /assembleAppHtml/)
    assert.match(html, /tests\//)
  })
})
