import assert from 'node:assert/strict'
import { afterEach, before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { createEmptyApp } from '../db.ts'
import {
  AGENT_TOOLS,
  createWorkspace,
  executeTool,
} from './tools.ts'
import {
  clampPreviewWaitMs,
  DEFAULT_PREVIEW_WAIT_MS,
  formatPreviewCheckContent,
  MAX_CHECK_PREVIEW_PER_RUN,
  MAX_PREVIEW_WAIT_MS,
  partitionRuntimePayloads,
  runPreviewCheck,
  setPreviewCheckRunner,
} from './previewCheck.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

afterEach(() => {
  setPreviewCheckRunner(null)
})

describe('clampPreviewWaitMs', () => {
  it('defaults and caps', () => {
    assert.equal(clampPreviewWaitMs(undefined), DEFAULT_PREVIEW_WAIT_MS)
    assert.equal(clampPreviewWaitMs(-1), DEFAULT_PREVIEW_WAIT_MS)
    assert.equal(clampPreviewWaitMs(99999), MAX_PREVIEW_WAIT_MS)
    assert.equal(clampPreviewWaitMs(800), 800)
  })
})

describe('partitionRuntimePayloads', () => {
  it('splits console from serious errors', () => {
    const { errors, consoles } = partitionRuntimePayloads([
      { type: 'error', message: 'boom' },
      { type: 'console', message: 'warnish' },
      { type: 'unhandledrejection', message: 'rej' },
    ])
    assert.equal(errors.length, 2)
    assert.equal(consoles.length, 1)
  })
})

describe('runPreviewCheck', () => {
  it('returns unsupported without DOM or injected runner', async () => {
    const result = await runPreviewCheck({
      files: { 'index.html': '<!doctype html><title>t</title>' },
      entry: 'index.html',
      waitMs: 100,
    })
    assert.equal(result.unsupported, true)
    assert.equal(result.ok, false)
  })

  it('uses injected runner for ok / fail cases', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const ok = await runPreviewCheck({
      files: { 'index.html': '<!doctype html>' },
      entry: 'index.html',
    })
    assert.equal(ok.ok, true)

    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: false,
      waitMs,
      errors: [{ type: 'error', message: 'ReferenceError: x is not defined' }],
      consoles: [],
    }))
    const bad = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script>throw new Error("x")</script>',
      },
      entry: 'index.html',
    })
    assert.equal(bad.ok, false)
    assert.match(bad.errors[0]?.message || '', /ReferenceError|x/)
  })

  it('fails when JS still references HTML ids that are gone', async () => {
    setLocaleForTests('zh-CN')
    const result = await runPreviewCheck({
      files: {
        'index.html': '<button id="btnPlay">播放</button>',
        'main.js': "byId('ideaStrip').onclick = open\n",
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, false)
    assert.equal(result.unsupported, undefined)
    assert.match(result.errors[0]?.message || '', /ideaStrip/)
    assert.match(result.errors[0]?.message || '', /先改 JS/)
  })

  it('uses English copy when locale is en', async () => {
    const result = await runPreviewCheck({
      files: {
        'index.html': '<button id="btnPlay">播放</button>',
        'main.js': "byId('ideaStrip').onclick = open\n",
      },
      entry: 'index.html',
      locale: 'en',
    })
    assert.equal(result.ok, false)
    assert.match(result.errors[0]?.message || '', /ideaStrip/)
    assert.match(result.errors[0]?.message || '', /update JS\/tests first/)
  })

  it('surfaces boot errors when entry missing (no iframe needed)', async () => {
    setLocaleForTests('zh-CN')
    const result = await runPreviewCheck({ files: {}, entry: 'index.html' })
    assert.equal(result.ok, false)
    assert.equal(result.unsupported, undefined)
    assert.match(result.bootError || '', /应用缺少首页文件/)
  })

  it('fails on missing relative files without treating Node as unsupported', async () => {
    setLocaleForTests('zh-CN')
    const result = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script src="./questions.js"></script>',
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, false)
    assert.equal(result.unsupported, undefined)
    assert.equal(result.unresolved?.[0]?.kind, 'missing')
    assert.equal(result.unresolved?.[0]?.path, 'questions.js')
    assert.match(result.errors[0]?.message || '', /questions\.js/)
    assert.doesNotMatch(result.errors[0]?.message || '', /不可用/)
  })

  it('fails on relative page links even when the other HTML file exists', async () => {
    setLocaleForTests('zh-CN')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const result = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><a href="about.html">关于</a>',
        'about.html': '<p>另一页</p>',
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, false)
    assert.equal(result.unresolved?.[0]?.kind, 'page')
    assert.equal(result.unresolved?.[0]?.path, 'about.html')
    assert.match(result.errors[0]?.message || '', /about\.html/)
    assert.match(result.errors[0]?.message || '', /单页/)
  })

  it('fails on relative media even when the file exists in the workspace', async () => {
    setLocaleForTests('zh-CN')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const result = await runPreviewCheck({
      files: {
        'index.html': '<!doctype html><img src="./cover.png" alt="封面" />',
        'cover.png': 'data:image/png;base64,aa',
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, false)
    assert.equal(result.unresolved?.[0]?.kind, 'media')
    assert.equal(result.unresolved?.[0]?.path, 'cover.png')
    assert.match(result.errors[0]?.message || '', /data URL/)
  })

  it('does not fail present files, scheme URLs, or in-page hashes', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const result = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script src="./main.js"></script>' +
          '<script src="https://cdn.example/app.js"></script>' +
          '<a href="#top">回顶</a>' +
          '<img src="data:image/png;base64,aa" alt="内嵌" />',
        'main.js': 'window.__main = 1',
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, true)
    assert.deepEqual(result.unresolved, [])
  })

  it('fails statically on importmap / ESM three / CDN three without the iframe', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const ticket = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.js" } }</script>' +
          '<script type="module" src="./main.js"></script>',
        'main.js': "import * as THREE from 'three'\n",
      },
      entry: 'index.html',
    })
    assert.equal(ticket.ok, false)
    assert.match(ticket.errors[0]?.message || '', /lib\/three\.min\.js/)

    const cdn = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>',
      },
      entry: 'index.html',
    })
    assert.equal(cdn.ok, false)
    assert.match(cdn.errors[0]?.message || '', /CDN Three/)
  })

  it('passes classic UMD three tags with a passing runner', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const result = await runPreviewCheck({
      files: {
        'index.html':
          '<!doctype html><script src="./lib/three.min.js"></script><script src="./main.js"></script>',
        'lib/three.min.js': 'var THREE = {};',
        'main.js': 'if (typeof THREE === "undefined") throw new Error("missing")',
      },
      entry: 'index.html',
    })
    assert.equal(result.ok, true)
  })
})

describe('formatPreviewCheckContent', () => {
  it('formats pass and fail', () => {
    const pass = formatPreviewCheckContent(
      { ok: true, waitMs: 500, errors: [], consoles: [] },
      1,
    )
    assert.match(pass, /预览检查通过/)
    assert.match(pass, /第 1 次（无次数上限）/)

    const fail = formatPreviewCheckContent(
      {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error', message: 'boom' }],
        consoles: [],
      },
      2,
    )
    assert.match(fail, /预览检查失败/)
    assert.match(fail, /boom/)
    assert.match(fail, /堆栈函数名/)
    assert.match(fail, /about:srcdoc/)
  })

  it('omits count cap when maxPerRun is null', () => {
    const text = formatPreviewCheckContent(
      {
        ok: false,
        waitMs: 500,
        errors: [{ type: 'error', message: 'boom' }],
        consoles: [],
      },
      5,
      null,
    )
    assert.match(text, /第 5 次（无次数上限）/)
    assert.doesNotMatch(text, /已达上限/)
  })

  it('includes console.log in the agent-facing report', () => {
    const text = formatPreviewCheckContent(
      {
        ok: true,
        waitMs: 500,
        errors: [],
        consoles: [{ type: 'console', message: '[log] hello from app' }],
      },
      1,
    )
    assert.match(text, /hello from app/)
    assert.match(text, /运行日志/)
    assert.match(text, /预览检查通过/)
  })

  it('observeConsole injects the console.log ring', async () => {
    const { buildRuntimeDocument } = await import('../runtime.ts')
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><body><div id="app"></div></body></html>',
      },
      'index.html',
      { observeConsole: true },
    )
    assert.match(srcdoc, /hookConsole\('log'\)/)
    assert.match(srcdoc, /hookConsole\('error'\)/)
  })
})

describe('check_preview tool', () => {
  it('is registered on AGENT_TOOLS', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('check_preview'))
    const desc =
      AGENT_TOOLS.find((t) => t.function.name === 'check_preview')?.function
        .description || ''
    assert.match(desc, /同一错误勿空转/)
    assert.doesNotMatch(desc, /每轮最多/)
    assert.doesNotMatch(desc, /达上限/)
  })

  it('reports ok via injected runner and tracks workspace flags', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>ok</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'check_preview',
      arguments: '{}',
    })
    assert.equal(result.isError, undefined)
    assert.match(result.content, /预览检查通过/)
    assert.equal(ws.checkPreviewCount, 1)
    assert.equal(ws.lastPreviewCheckOk, true)
  })

  it('rejects the empty starter even when the iframe has no errors', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(app.files, {
      name: 't',
      description: '',
      entry: 'index.html',
    })
    const result = await executeTool(ws, {
      id: '1',
      name: 'check_preview',
      arguments: '{}',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /空白起始页|空应用先写/)
    assert.equal(ws.lastPreviewCheckOk, false)
  })

  it('fails on runtime errors and has no default per-run limit', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: false,
      waitMs,
      errors: [{ type: 'error', message: 'boom' }],
      consoles: [],
    }))
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><script>throw new Error("boom")</script>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    for (let i = 0; i < MAX_CHECK_PREVIEW_PER_RUN + 2; i++) {
      const r = await executeTool(ws, {
        id: String(i),
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(r.isError, true)
      assert.match(r.content, /预览检查失败/)
      assert.match(r.content, /无次数上限/)
      assert.doesNotMatch(r.content, /已达上限/)
    }
    assert.equal(ws.checkPreviewCount, MAX_CHECK_PREVIEW_PER_RUN + 2)
    assert.equal(ws.maxCheckPreviewPerRun, null)
  })

  it('enforces an explicit per-run limit when the pack sets one', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: false,
      waitMs,
      errors: [{ type: 'error', message: 'boom' }],
      consoles: [],
    }))
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><script>throw new Error("boom")</script>' },
      { name: 't', description: '', entry: 'index.html' },
      { maxCheckPreviewPerRun: MAX_CHECK_PREVIEW_PER_RUN },
    )
    for (let i = 0; i < MAX_CHECK_PREVIEW_PER_RUN; i++) {
      const r = await executeTool(ws, {
        id: String(i),
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(r.isError, true)
      assert.match(r.content, /预览检查失败/)
    }
    assert.equal(ws.checkPreviewCount, MAX_CHECK_PREVIEW_PER_RUN)

    const capped = await executeTool(ws, {
      id: 'cap',
      name: 'check_preview',
      arguments: '{}',
    })
    assert.equal(capped.isError, true)
    assert.match(capped.content, /已达上限/)
    assert.match(capped.content, /禁止 finish/)
    assert.doesNotMatch(capped.content, /请修复后 finish/)
    assert.equal(ws.checkPreviewCount, MAX_CHECK_PREVIEW_PER_RUN)
  })

  it('fails the tool when HTML references a file that is not in the workspace', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    const ws = createWorkspace(
      {
        'index.html':
          '<!doctype html><script src="./questions.js"></script>',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'check_preview',
      arguments: '{}',
    })
    assert.equal(result.isError, true)
    assert.equal(ws.lastPreviewCheckOk, false)
    assert.match(result.content, /questions\.js/)
    assert.match(result.content, /write_file/)
  })

  it('uncapped workspace has no check_preview count limit', async () => {
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: false,
      waitMs,
      errors: [{ type: 'error', message: 'boom' }],
      consoles: [],
    }))
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><script>throw new Error("boom")</script>' },
      { name: 't', description: '', entry: 'index.html' },
      { maxCheckPreviewPerRun: null },
    )
    for (let i = 0; i < MAX_CHECK_PREVIEW_PER_RUN + 2; i++) {
      const r = await executeTool(ws, {
        id: String(i),
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(r.isError, true)
      assert.match(r.content, /预览检查失败/)
      assert.match(r.content, /无次数上限/)
      assert.doesNotMatch(r.content, /已达上限/)
    }
    assert.equal(ws.checkPreviewCount, MAX_CHECK_PREVIEW_PER_RUN + 2)
  })
})
