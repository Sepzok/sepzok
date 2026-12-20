import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { OFFICIAL_ASSET_KIT_MODULES_BASE } from './cloud/officialEndpoints.ts'
import { setLocaleForTests } from './i18n/runtime.ts'
import {
  buildRuntimeDocument,
  ensureMobileViewportMeta,
  escapeScriptForHtmlEmbed,
  formatRuntimeErrors,
} from './runtime.ts'
import type { RuntimeErrorPayload } from '../types.ts'
import { UNFOCUSED_STALE_VV_PX } from './viewportMath.ts'

/** HTML script bodies via end-tag scan (fails closed early if </script> not escaped). */
function extractScriptBodies(html: string): string[] {
  const bodies: string[] = []
  const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) bodies.push(m[1])
  return bodies
}

describe('formatRuntimeErrors', () => {
  it('labels srcdoc locations without @ prefix', () => {
    setLocaleForTests('zh-CN')
    const errors: RuntimeErrorPayload[] = [
      {
        type: 'error',
        message: "Cannot read properties of undefined (reading 'a')",
        source: 'about:srcdoc',
        lineno: 561,
        colno: 34,
        stack:
          "TypeError: Cannot read properties of undefined (reading 'a')\n    at answer (about:srcdoc:561:34)",
      },
    ]
    const out = formatRuntimeErrors(errors)
    assert.match(out, /非源文件行号/)
    assert.match(out, /预览内联文档 约 561:34/)
    assert.match(out, /堆栈：/)
    assert.doesNotMatch(out, / @ about:srcdoc/)
    assert.doesNotMatch(out, /^1\. \[error\].* @ /m)
  })

  it('labels other sources as preview locations', () => {
    setLocaleForTests('zh-CN')
    const out = formatRuntimeErrors([
      {
        type: 'error',
        message: 'boom',
        source: 'https://example.com/app.js',
        lineno: 10,
        colno: 2,
      },
    ])
    assert.match(out, /预览定位 https:\/\/example.com\/app.js:10:2/)
    assert.doesNotMatch(out, / @ https:/)
  })

  it('omits location when absent', () => {
    const out = formatRuntimeErrors([
      { type: 'console', message: 'warn only' },
    ])
    assert.match(out, /\[console\] warn only/)
    assert.doesNotMatch(out, /位置：/)
  })

  it('formats resource-load failures', () => {
    const out = formatRuntimeErrors([
      { type: 'resource', message: '加载失败: img https://x/b.png' },
    ])
    assert.match(out, /\[resource\] 加载失败: img/)
    assert.doesNotMatch(out, /位置：/)
  })
})

describe('light-app runtime error bridge', () => {
  it('captures script errors, rejections, console.error and resource loads', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body><img src="https://x/b.png" /></body></html>',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /source: 'sepzok-runtime'/)
    assert.match(srcdoc, /type: 'error'/)
    assert.match(srcdoc, /type: 'unhandledrejection'/)
    assert.match(srcdoc, /type: 'console'/)
    // Resource-load capture: capture-phase listener keyed on target tagName.
    assert.match(srcdoc, /document\.addEventListener\('error'/)
    assert.match(srcdoc, /加载失败/)
    assert.match(srcdoc, /currentSrc \|\| target\.src \|\| target\.href/)
    assert.match(srcdoc, /, true\);/)
  })

  it('relays sepzok-runtime messages from nested frames to the host', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    const body = extractScriptBodies(srcdoc).find((b) =>
      b.includes("source: 'sepzok-runtime'"),
    )
    assert.ok(body)
    // Cross-origin nested frames cannot be instrumented; the bridge relays
    // child-posted sepzok-runtime payloads up to the host instead.
    assert.match(body, /d\.source !== 'sepzok-runtime'/)
    assert.match(body, /event\.source === window\) return;/)
    assert.match(body, /parent\.postMessage\(d, '\*'\)/)
  })

  it('does not double-count script errors as resource loads', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    const body = extractScriptBodies(srcdoc).find((b) =>
      b.includes("source: 'sepzok-runtime'"),
    )
    assert.ok(body)
    // The capture listener must skip events that carry event.error (script errors).
    assert.match(body, /if \(!target \|\| !target\.tagName \|\| event\.error\) return;/)
  })
})

describe('mobile layout runtime helpers', () => {
  it('upgrades viewport meta with viewport-fit and interactive-widget', () => {
    const html =
      '<!doctype html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body></body>'
    const out = ensureMobileViewportMeta(html)
    assert.match(out, /viewport-fit=cover/)
    assert.match(out, /interactive-widget=resizes-content/)
  })

  it('injects layout assist into runtime documents', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head><meta charset="UTF-8" /></head><body><input /></body></html>',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /__sepzokLayoutAssistInjected/)
    assert.match(srcdoc, /__sepzokUnloadGuardInjected/)
    assert.match(srcdoc, /__sepzokNetworkAuditInjected/)
    assert.match(srcdoc, /beforeunload/)
    assert.match(srcdoc, /__sepzokPreviewCaptureInjected/)
    assert.match(srcdoc, /preview-capture-result/)
    assert.match(srcdoc, /sepzok-host/)
    assert.match(srcdoc, /sepzok-preview/)
    assert.match(srcdoc, /data-sepzok-layout/)
    assert.match(srcdoc, /overflow-wrap:break-word/)
    assert.match(srcdoc, /viewport-fit=cover/)
    assert.match(srcdoc, /visualViewport/)
    assert.match(srcdoc, /--keyboard-inset/)
    assert.match(srcdoc, /sepzok-host-layout/)
    assert.match(srcdoc, /keyboard-open/)
    assert.match(srcdoc, /paddingBottom/)
    assert.match(srcdoc, /var imeOpen = inset > 0/)
    assert.match(srcdoc, /textFocused/)
    assert.match(
      srcdoc,
      new RegExp(`vvInset >= ${UNFOCUSED_STALE_VV_PX}`),
    )
    assert.match(srcdoc, /hostImeOpen === false/)
    assert.match(srcdoc, /typeof data\.hostImeOpen === 'boolean'/)
    assert.match(srcdoc, /postFocusInput/)
    assert.match(srcdoc, /viewportHeight: window\.innerHeight/)
    assert.match(srcdoc, /rect: \{ top: r\.top, bottom: r\.bottom, height: r\.height \}/)
    assert.doesNotMatch(srcdoc, /innerHeight \* 0\.82/)
    assert.match(srcdoc, /setTimeout\(settle, 560\)/)
  })

  it('layout assist scrolls focused fields inside the iframe only', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head><meta charset="UTF-8" /></head><body><input /></body></html>',
      },
      'index.html',
      {},
    )
    const layoutBody = extractScriptBodies(srcdoc).find((b) =>
      b.includes('__sepzokLayoutAssistInjected'),
    )
    assert.ok(layoutBody, 'expected layout assist script body')
    assert.match(layoutBody, /function scrollFocusedInFrame/)
    assert.match(layoutBody, /scrollFocusedInFrame\(t\)/)
    assert.doesNotMatch(layoutBody, /scrollIntoView/)
    assert.match(layoutBody, /t\.parentElement/)
    assert.match(layoutBody, /overflowY/)
    assert.match(layoutBody, /scroller\.scrollTop \+= Math\.round\(delta\)/)
    assert.match(layoutBody, /bandTop = Math\.max\(vTop, nr\.top\)/)
    assert.match(
      layoutBody,
      /scroller !== document\.scrollingElement[\s\S]*scroller !== document\.body/,
    )
  })

  it('injects sepzok.speech only with capability bridge', () => {
    const without = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(without.srcdoc, /window\.sepzok\.speech/)

    const withCap = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { capabilityBridge: true },
    )
    assert.match(withCap.srcdoc, /window\.sepzok\.speech/)
    assert.match(withCap.srcdoc, /speech_synthesis/)
    assert.match(withCap.srcdoc, /speech_recognize/)
    assert.match(withCap.srcdoc, /recognizeStream/)
    assert.match(withCap.srcdoc, /listen:\s*function/)
    assert.match(withCap.srcdoc, /sepzok-speech-record/)
    assert.match(withCap.srcdoc, /record:\s*function/)
    assert.match(withCap.srcdoc, /sepzok-host-perm/)
    assert.match(withCap.srcdoc, /__sepzokHostPermBridge/)
    assert.match(withCap.srcdoc, /window\.sepzok\.image/)
    assert.match(withCap.srcdoc, /sepzok-image/)
    assert.match(withCap.srcdoc, /image_generation/)
  })

  it('injects pocket.device bridge into runtime documents', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /__sepzokDeviceInjected/)
    assert.match(srcdoc, /sepzok\.device/)
    assert.match(srcdoc, /keepAwake/)
    assert.match(srcdoc, /sepzok-device/)
    assert.doesNotMatch(srcdoc, /navigator\.wakeLock/)
    assert.doesNotMatch(srcdoc, /__sepzokActivityInjected/)
    assert.doesNotMatch(srcdoc, /__sepzokClipboardInjected/)
    assert.doesNotMatch(srcdoc, /__sepzokConnectionsInjected/)
  })

  it('injects clipboard and connections only when the app calls them', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html': '<!doctype html><html><body></body></html>',
        'main.js':
          'sepzok.clipboard.write({ text: "x" }); sepzok.connections.list()',
      },
      'index.html',
    )
    assert.match(srcdoc, /__sepzokClipboardInjected/)
    assert.match(srcdoc, /__sepzokConnectionsInjected/)
  })

  it('injects pocket.translate when translateBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { translateBridge: true },
    )
    assert.match(srcdoc, /__sepzokTranslateInjected/)
    assert.match(srcdoc, /sepzok\.translate/)
    assert.match(srcdoc, /sepzok-translate/)
    assert.doesNotMatch(srcdoc, /sepzok\.ai|sepzok\.slm/)
  })

  it('injects pocket.activity when activityBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { activityBridge: true },
    )
    assert.match(srcdoc, /__sepzokActivityInjected/)
    assert.match(srcdoc, /sepzok\.activity/)
    assert.match(srcdoc, /getSteps/)
    assert.doesNotMatch(srcdoc, /activityRpc/)
  })

  it('injects sepzok.gamepad when gamepadBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { gamepadBridge: true },
    )
    assert.match(srcdoc, /__sepzokGamepadInjected/)
    assert.match(srcdoc, /sepzok\.gamepad/)
    assert.match(srcdoc, /getState/)
  })

  it('injects sepzok.motion when motionBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { motionBridge: true },
    )
    assert.match(srcdoc, /__sepzokMotionInjected/)
    assert.match(srcdoc, /sepzok\.motion/)
    assert.match(srcdoc, /getReading/)
    assert.doesNotMatch(srcdoc, /motionRpc/)
  })

  it('injects sepzok.camera when cameraBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { cameraBridge: true },
    )
    assert.match(srcdoc, /__sepzokCameraInjected/)
    assert.match(srcdoc, /sepzok\.camera/)
    assert.match(srcdoc, /frame-ack/)
    assert.match(srcdoc, /frame\.dataUrl === 'string'/)
    const cameraAt = srcdoc.indexOf('data-sepzok-camera')
    const cameraSlice = srcdoc.slice(cameraAt, cameraAt + 2800)
    assert.doesNotMatch(cameraSlice, /toDataURL|image\/jpeg/)
    assert.doesNotMatch(cameraSlice, /detectFrame/)
  })

  it('injects sepzok.detect with the capability bridge', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { capabilityBridge: true },
    )
    assert.match(srcdoc, /__sepzokDetectInjected/)
    assert.match(srcdoc, /sepzok\.detect/)
    const detectAt = srcdoc.indexOf('__sepzokDetectInjected')
    const detectSlice = srcdoc.slice(detectAt, detectAt + 2200)
    assert.doesNotMatch(detectSlice, /detectFrame/)
  })

  it('injects sepzok.shake when shakeBridge is on', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { shakeBridge: true },
    )
    assert.match(srcdoc, /__sepzokShakeInjected/)
    assert.match(srcdoc, /sepzok\.shake/)
    assert.match(srcdoc, /subscribe/)
    assert.match(srcdoc, /type === 'shake'/)
    assert.doesNotMatch(srcdoc, /motionRpc/)
    assert.doesNotMatch(srcdoc, /reading\.ax/)
  })

  it('always injects storage bridge even without storageSnapshot', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.match(srcdoc, /__sepzokStorageInjected/)
    assert.doesNotMatch(srcdoc, /Sepzok storage bridge unavailable/)
  })
})

describe('escapeScriptForHtmlEmbed', () => {
  it('breaks HTML end-tag matching while keeping JS string semantics', () => {
    const raw = 'var s = "</script><script>throw new Error(1)</script>";'
    const escaped = escapeScriptForHtmlEmbed(raw)
    assert.match(escaped, /<\\\/script/)
    assert.doesNotMatch(escaped, /<\/script/i)
    assert.equal(eval(escaped + '; s'), '</script><script>throw new Error(1)</script>')
  })

  it('keeps regex literals valid and preserves script letter case', () => {
    const raw = 'var re = /</SCRIPT>/i;'
    const escaped = escapeScriptForHtmlEmbed(raw)
    assert.match(escaped, /\/<\\\/SCRIPT>/i)
    const re = eval(escaped + '; re') as RegExp
    assert.equal(re.test('</SCRIPT>'), true)
  })
})

describe('hosted fat kit script src', () => {
  it('emits CloudBase script src for catalog kits and does not inline them', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body>' +
          '<script src="./lib/starterAssets.js"></script>' +
          '<script src="./lib/cc0Pbr.js"></script>' +
          '<script src="./main.js"></script>' +
          '</body></html>',
        'lib/starterAssets.js': 'window.__coreKit = "inline-core";',
        'lib/cc0Pbr.js': 'window.__fatKit = "must-not-inline";',
        'main.js': 'window.__app = 1;',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(srcdoc, /inline-core/)
    assert.match(srcdoc, /window\.__app = 1/)
    assert.doesNotMatch(srcdoc, /asset-kits\/modules\//)
    assert.doesNotMatch(srcdoc, /must-not-inline/)
  })
})

describe('srcdoc ESM flatten', () => {
  it('keeps 口信-style code after a one-line import before an ASI semicolon', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body>' +
          '<script type="module" src="./main.js"></script>' +
          '</body></html>',
        'main.js': [
          "import { parseQrInput } from './parseQr.js'",
          '',
          'const PREFIX = "pocket-weixin-chat-"',
          'const APP_NAME = "口信"',
          'function setTab(name) {',
          '  const titles = { chats: APP_NAME }',
          "  ;['chats'].forEach(function (key) { void key; void name; void titles })",
          '}',
          'function resume() { return PREFIX }',
          'resume()',
        ].join('\n'),
        'parseQr.js':
          'export function parseQrInput(raw) { return String(raw || "") }\n',
      },
      'index.html',
      {},
    )
    const bodies = extractScriptBodies(srcdoc)
    const appBody = bodies.find((b) => b.includes('pocket-weixin-chat-'))
    assert.ok(appBody, 'expected PREFIX to survive flatten')
    assert.match(appBody, /function setTab/)
    assert.match(appBody, /function resume/)
    assert.doesNotMatch(appBody, /^\s*import\s/m)
    const qrBody = bodies.find((b) => b.includes('function parseQrInput'))
    assert.ok(qrBody, 'expected parseQrInput to flatten to a classic function')
    assert.doesNotMatch(qrBody, /^\s*export\s/m)
    for (const body of bodies) {
      new Function(body)
    }
  })

  it('strips a multi-line named import without eating later ASI semicolons', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body>' +
          '<script type="module" src="./main.js"></script>' +
          '</body></html>',
        'main.js': [
          'import {',
          '  parseQrInput,',
          "} from './parseQr.js'",
          'const PREFIX = "pocket-weixin-chat-"',
          "  ;['chats'].forEach(function (key) { void key })",
          'void parseQrInput',
        ].join('\n'),
        'parseQr.js':
          'export function parseQrInput(raw) { return String(raw || "") }\n',
      },
      'index.html',
      {},
    )
    const bodies = extractScriptBodies(srcdoc)
    const appBody = bodies.find((b) => b.includes('pocket-weixin-chat-'))
    assert.ok(appBody)
    assert.doesNotMatch(appBody, /^\s*import\s/m)
    assert.match(appBody, /const PREFIX/)
    for (const body of bodies) {
      new Function(body)
    }
  })
})

describe('srcdoc script HTML boundary', () => {
  it('does not let workspace JS close the host script tag early', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
        'main.js':
          'var marker = "</script><script>window.__pwned=1</script>";',
      },
      'index.html',
      {},
    )
    const bodies = extractScriptBodies(srcdoc)
    const appBody = bodies.find((b) => b.includes('var marker'))
    assert.ok(appBody, 'expected inlined main.js script body')
    assert.match(appBody, /var marker = "<\\\/script><script>window\.__pwned=1<\\\/script>";/)
    assert.equal(
      bodies.some((b) => /^\s*window\.__pwned=1\s*$/.test(b)),
      false,
    )
  })

  it('stamps sepzok.cloud.getApiBase when cloudApiBase is passed', () => {
    const withBase = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { cloudApiBase: 'https://example.invalid/pocket-api' },
    )
    assert.match(withBase.srcdoc, /__sepzokCloudInjected/)
    assert.match(withBase.srcdoc, /https:\/\/example\.invalid\/pocket-api/)
    assert.match(withBase.srcdoc, /getApiBase/)
    assert.match(withBase.srcdoc, /createRoom/)
    assert.match(withBase.srcdoc, /source !== 'sepzok-cloud-fn'/)

    const offline = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { cloudApiBase: null },
    )
    assert.match(offline.srcdoc, /getApiBase: function \(\) \{ return null; \}/)

    const omitted = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(omitted.srcdoc, /__sepzokCloudInjected/)
  })

  it('stamps sepzok.files when filesBridge is on', () => {
    const withFiles = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { filesBridge: true },
    )
    assert.match(withFiles.srcdoc, /__sepzokFilesInjected/)
    for (const method of ['readPrivate', 'writePrivate', 'removePrivate']) {
      assert.ok(withFiles.srcdoc.includes("call('" + method + "'"))
    }
    assert.match(withFiles.srcdoc, /sepzok\.files/)
    assert.match(withFiles.srcdoc, /function save\(/)
    assert.match(withFiles.srcdoc, /call\('append'/)
    assert.doesNotMatch(withFiles.srcdoc, /dest:/)

    const omitted = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(omitted.srcdoc, /__sepzokFilesInjected/)
  })

  it('stamps sepzok.store when storeBridge is on and not by default', () => {
    const withStore = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { storeBridge: true },
    )
    assert.match(withStore.srcdoc, /__sepzokStoreInjected/)
    assert.match(withStore.srcdoc, /sepzok\.store/)
    assert.match(withStore.srcdoc, /call\('search'/)
    assert.doesNotMatch(withStore.srcdoc, /call\('open'/)

    const omitted = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(omitted.srcdoc, /__sepzokStoreInjected/)
  })

  it('stamps sepzok.media when mediaBridge is on', () => {
    const withMedia = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      { mediaBridge: true },
    )
    assert.match(withMedia.srcdoc, /__sepzokMediaInjected/)
    assert.match(withMedia.srcdoc, /sepzok\.media/)
    assert.match(withMedia.srcdoc, /function \(options\) \{ return call\('pick'/)
    assert.match(withMedia.srcdoc, /return call\('ingest'/)

    const omitted = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(omitted.srcdoc, /__sepzokMediaInjected/)
  })

  it('escapes </script> inside storageSnapshot JSON', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body></body></html>',
      },
      'index.html',
      {
        storageSnapshot: {
          k: '</script><script>window.__fromStorage=1</script>',
        },
      },
    )
    const bodies = extractScriptBodies(srcdoc)
    const storageBody = bodies.find((b) => b.includes('__sepzokStorageInjected'))
    assert.ok(storageBody, 'expected storage bridge script body')
    assert.match(
      storageBody,
      /<\\\/script><script>window\.__fromStorage=1<\\\/script>/,
    )
    assert.equal(
      bodies.some((b) => /^\s*window\.__fromStorage=1\s*$/.test(b)),
      false,
    )
  })
})
