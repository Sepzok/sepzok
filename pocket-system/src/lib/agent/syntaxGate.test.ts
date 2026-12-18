import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { assertScriptSyntax } from './syntaxGate.ts'

describe('assertScriptSyntax', () => {
  it('accepts valid js', () => {
    assert.doesNotThrow(() =>
      assertScriptSyntax('main.js', 'const x = 1;\nfunction f() { return x; }\n'),
    )
  })

  it('rejects invalid token in js', () => {
    assert.throws(
      () => assertScriptSyntax('main.js', 'const x = ;\n'),
      /语法错误（main\.js）/,
    )
  })

  it('rejects duplicate identifier in js', () => {
    assert.throws(
      () => assertScriptSyntax('main.js', 'const $ = 1;\nconst $ = 2;\n'),
      /语法错误（main\.js）/,
    )
  })

  it('checks classic scripts inside html', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<!doctype html><script>const x = ;</script>',
        ),
      /语法错误（index\.html <script>#1）/,
    )
  })

  it('rejects type=module scripts', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<script type="module">import x from "./a.js"; const y = ;</script>',
        ),
      /about:srcdoc/,
    )
  })

  it('rejects importmap and ESM three import from the 3D repair ticket', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.js" } }</script>\n' +
            '<script type="module" src="./main.js"></script>',
        ),
      /lib\/three\.min\.js/,
    )
    assert.throws(
      () => assertScriptSyntax('main.js', "import * as THREE from 'three'\n"),
      /import … from 'three'/,
    )
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>',
        ),
      /CDN Three/,
    )
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.js" } }</script>',
          true,
        ),
      /voxel-runtime/,
    )
    assert.throws(
      () => assertScriptSyntax('main.js', "import * as THREE from 'three'\n", true),
      /placeStamp/,
    )
    assert.doesNotMatch(
      (() => {
        try {
          assertScriptSyntax('main.js', "import * as THREE from 'three'\n", true)
          return ''
        } catch (err) {
          return err instanceof Error ? err.message : String(err)
        }
      })(),
      /three\.min\.js/,
    )
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<script type=module src="./main.js"></script>',
        ),
      /about:srcdoc/,
    )
  })

  it('accepts classic UMD three script and typeof THREE guard', () => {
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'index.html',
        '<script src="./lib/three.min.js"></script><script src="./main.js"></script>',
      ),
    )
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        'if (typeof THREE === "undefined") { throw new Error("Three.js 未加载") }\n',
      ),
    )
  })

  it('ignores css and other paths', () => {
    assert.doesNotThrow(() =>
      assertScriptSyntax('styles.css', 'body { color: ; }'),
    )
  })

  it('rejects global function $( helper in js', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'main.js',
          'function $(id) { return document.getElementById(id); }\n',
        ),
      /禁止声明全局 function \$\(|byId/,
    )
  })

  it('rejects function $( with whitespace before paren', () => {
    assert.throws(
      () => assertScriptSyntax('util.js', 'function $ (id){ return id; }\n'),
      /Identifier '\$' has already been declared|byId/,
    )
  })

  it('accepts byId helper', () => {
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        'function byId(id) { return document.getElementById(id); }\nbyId("x");\n',
      ),
    )
  })

  it('rejects function $( inside classic html script', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'index.html',
          '<!doctype html><script>function $(id){ return id; }</script>',
        ),
      /禁止声明全局 function \$\(/,
    )
  })

  it('allows function $( only in comments or strings', () => {
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        '// migrated from function $(id) { ... }\nfunction byId(id){ return id; }\n',
      ),
    )
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        'const note = "legacy function $(id)";\nfunction byId(id){ return id; }\n',
      ),
    )
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        'var o = { run: function $(id){ return id } };\no.run(1);\n',
      ),
    )
  })

  it('rejects iframe getUserMedia and MediaRecorder calls', () => {
    assert.throws(
      () =>
        assertScriptSyntax(
          'main.js',
          'navigator.mediaDevices.getUserMedia({ audio: true })\n',
        ),
      /getUserMedia/,
    )
    assert.throws(
      () => assertScriptSyntax('main.js', 'var rec = new MediaRecorder(stream)\n'),
      /MediaRecorder/,
    )
    assert.doesNotThrow(() =>
      assertScriptSyntax(
        'main.js',
        '// 勿在 iframe 里 getUserMedia / MediaRecorder\nfunction byId(id){ return id; }\n',
      ),
    )
  })
})
