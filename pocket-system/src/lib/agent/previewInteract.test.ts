import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'
import { AGENT_TOOLS, createWorkspace, executeTool, toolsForStudioMode } from './tools.ts'
import { formatPreviewCheckContent } from './previewCheck.ts'
import {
  clampInteractWaitMs,
  disposePreviewInteract,
  formatInteractContent,
  hashInteractWorkspace,
  MAX_INTERACT_PREVIEW_PER_RUN,
  runPreviewInteract,
  setPreviewInteractRunner,
  shouldReuseInteractSession,
  staleRefAfterRebuild,
} from './previewInteract.ts'
import {
  buildRuntimeDocument,
  isInteractReadyMessage,
  isInteractResponseMessage,
} from '../runtime.ts'

const here = dirname(fileURLToPath(import.meta.url))
const interactSrc = readFileSync(join(here, 'previewInteract.ts'), 'utf8')
const toolSrc = readFileSync(
  join(here, 'tools/execute/previewInteractTools.ts'),
  'utf8',
)
const runtimeSrc = readFileSync(join(here, '../runtime/buildDocument.ts'), 'utf8')
const runtimeMessagesSrc = readFileSync(join(here, '../runtime/messages.ts'), 'utf8')

const FORM_HTML = `<!doctype html><html><body>
<form>
  <label for="name">姓名</label>
  <input id="name" />
  <button type="button" id="go">提交</button>
  <p id="out"></p>
</form>
</body></html>`

const OVERLAY_HTML = `<!doctype html><html><body>
<button id="ghost" style="display:none">隐藏</button>
<div class="overlay"><button id="ok">确定</button></div>
<p id="status">待确认</p>
</body></html>`

function formSnapshot(name: string, submitted: boolean): string {
  const out = submitted ? '已提交' : ''
  return [
    `- textbox "姓名" [ref=e1] value="${name}"`,
    '- button "提交" [ref=e2]',
    out ? `- label "已提交" [ref=e3]` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

function overlaySnapshot(confirmed: boolean): string {
  return [
    '- button "确定" [ref=e1]',
    `- heading "${confirmed ? '已确认' : '待确认'}" [ref=e2]`,
  ].join('\n')
}

describe('interact_preview helpers', () => {
  it('reuses the session by file hash, not owner object identity', () => {
    const hash = hashInteractWorkspace({ 'index.html': FORM_HTML }, 'index.html')
    assert.equal(shouldReuseInteractSession(hash, hash), true)
    assert.equal(shouldReuseInteractSession(null, hash), false)
    assert.equal(shouldReuseInteractSession('other', hash), false)
    assert.doesNotMatch(interactSrc, /active\.owner !== owner/)
    assert.match(interactSrc, /shouldReuseInteractSession/)
    assert.equal(staleRefAfterRebuild(true, 'click', 'e3'), true)
    assert.equal(staleRefAfterRebuild(true, 'snapshot', 'e3'), false)
    assert.equal(staleRefAfterRebuild(false, 'click', 'e3'), false)
    assert.match(
      formatInteractContent({
        ok: true,
        snapshot: '- button "开始" [ref=e1]',
        logs: ['[log] hello from app'],
      }),
      /hello from app/,
    )
    assert.match(
      formatInteractContent({
        ok: true,
        snapshot: '- button "开始" [ref=e1]',
        logs: ['[log] hello from app'],
      }),
      /运行日志/,
    )
    const interactJs = readFileSync(
      join(here, '../runtime/agentHarness/interact.js'),
      'utf8',
    )
    assert.match(interactJs, /setTimeout\(tick, 50\)/)
    assert.match(interactJs, /'e' \+ n/)
    assert.match(
      formatInteractContent({
        ok: false,
        rebuilt: true,
        snapshot: '- button "我的图库" [ref=e3]',
        error: '查看预览已按最新文件重建，先前的 ref 已失效。请用下面最新 snapshot 的 ref 再点。',
      }),
      /重建[\s\S]*ref=e3/,
    )
  })

  it('clamps wait and hashes app files without tests/**', () => {
    assert.equal(clampInteractWaitMs(undefined), 1500)
    assert.equal(clampInteractWaitMs(9999), 4000)
    assert.equal(clampInteractWaitMs(-1), 1500)
    const a = hashInteractWorkspace(
      { 'index.html': 'a', 'tests/ui.js': 'NO', 'main.js': '1' },
      'index.html',
    )
    const b = hashInteractWorkspace(
      { 'index.html': 'a', 'tests/ui.js': 'CHANGED', 'main.js': '1' },
      'index.html',
    )
    const c = hashInteractWorkspace(
      { 'index.html': 'b', 'tests/ui.js': 'NO', 'main.js': '1' },
      'index.html',
    )
    assert.equal(a, b)
    assert.notEqual(a, c)
    assert.doesNotMatch(a, /tests\/ui/)
  })

  it('recognizes pocket-interact ready/response messages', () => {
    assert.equal(
      isInteractReadyMessage({ source: 'sepzap-interact', type: 'ready' }),
      true,
    )
    assert.equal(
      isInteractResponseMessage({
        source: 'sepzap-interact',
        type: 'response',
        id: 1,
        ok: true,
        result: { snapshot: '- button "x" [ref=e1]' },
      }),
      true,
    )
    assert.equal(
      isInteractResponseMessage({ source: 'sepzap-test', type: 'done', id: 1 }),
      false,
    )
  })
})

describe('interact harness srcdoc', () => {
  it('injects pocket-interact protocol and snapshot refs, not pocketTest.run', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body><button id="b">x</button></body></html>',
      },
      'index.html',
      { interactHarness: true, capabilityBridge: true },
    )
    assert.match(srcdoc, /__sepzokInteractInjected/)
    assert.match(srcdoc, /sepzap-interact/)
    assert.match(srcdoc, /\[ref=/)
    assert.match(srcdoc, /'e' \+ n/)
    assert.match(srcdoc, /isVisible/)
    assert.match(srcdoc, /display === 'none'/)
    assert.doesNotMatch(srcdoc, /pocketTest\.run/)
    const interactChunk = srcdoc.slice(srcdoc.indexOf('__sepzokInteractInjected'))
    assert.doesNotMatch(interactChunk, /contentDocument/)
    assert.doesNotMatch(interactChunk, /allow-same-origin/)
  })

  it('does not inject interact harness into normal preview', () => {
    const { srcdoc } = buildRuntimeDocument(
      {
        'index.html':
          '<!doctype html><html><head></head><body><h1>hi</h1></body></html>',
      },
      'index.html',
      {},
    )
    assert.doesNotMatch(srcdoc, /__sepzokInteractInjected/)
    assert.doesNotMatch(srcdoc, /sepzap-interact/)
  })
})

describe('thin-path guards', () => {
  it('does not implement interact via tests/ui.js, contentDocument, or arbitrary script', () => {
    const impl = interactSrc + '\n' + toolSrc
    assert.doesNotMatch(impl, /tests\/ui\.js/)
    assert.doesNotMatch(impl, /run_tests/)
    assert.doesNotMatch(impl, /runAppTests/)
    assert.doesNotMatch(impl, /contentDocument/)
    assert.doesNotMatch(impl, /allow-same-origin/)
    assert.doesNotMatch(impl, /\bevaluate\b/)
    assert.match(interactSrc, /allow-scripts allow-forms allow-modals allow-popups/)
    assert.match(interactSrc, /iframe\.srcdoc = srcdoc/)
    assert.match(interactSrc, /isInteractReadyMessage/)
    assert.match(runtimeSrc, /interactHarness/)
    assert.match(runtimeMessagesSrc, /source: 'sepzap-interact'/)
  })
})

describe('interact_preview tool', () => {
  it('is on the light-app tool list for every studio mode', () => {
    const names = AGENT_TOOLS.map((t) => t.function.name)
    assert.ok(names.includes('interact_preview'))
    for (const mode of ['app', 'skin', 'scene'] as const) {
      assert.equal(
        toolsForStudioMode(mode).some((t) => t.function.name === 'interact_preview'),
        true,
      )
    }
  })

  it('unsupported without DOM and without injected runner', async () => {
    setPreviewInteractRunner(null)
    disposePreviewInteract()
    const result = await runPreviewInteract({}, {
      files: { 'index.html': FORM_HTML },
      entry: 'index.html',
      request: { action: 'snapshot' },
    })
    assert.equal(result.unsupported, true)
    assert.equal(result.ok, false)
    assert.match(formatInteractContent(result), /没法查看预览/)
  })

  it('vertical form: snapshot refs, fill value, click text', async () => {
    let name = ''
    let submitted = false
    let lastHash = ''
    setPreviewInteractRunner(async ({ files, request }) => {
      lastHash = hashInteractWorkspace(files, 'index.html')
      if (request.action === 'fill') {
        if (request.ref && request.ref !== 'e1') {
          return { ok: false, error: `过期或未知 ref：${request.ref}` }
        }
        name = String(request.value ?? '')
        return { ok: true, snapshot: formSnapshot(name, submitted) }
      }
      if (request.action === 'click') {
        if (request.ref !== 'e2') {
          return { ok: false, error: `过期或未知 ref：${request.ref || ''}` }
        }
        submitted = true
        return { ok: true, snapshot: formSnapshot(name, submitted) }
      }
      return { ok: true, snapshot: formSnapshot(name, submitted) }
    })
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      const snap = await executeTool(ws, {
        id: '1',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      assert.equal(snap.isError, undefined)
      assert.match(snap.content, /textbox "姓名" \[ref=e1\]/)
      assert.match(snap.content, /button "提交" \[ref=e2\]/)

      const fill = await executeTool(ws, {
        id: '2',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'fill', ref: 'e1', value: '张三' }),
      })
      assert.equal(fill.isError, undefined)
      assert.match(fill.content, /value="张三"/)

      const click = await executeTool(ws, {
        id: '3',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'click', ref: 'e2' }),
      })
      assert.equal(click.isError, undefined)
      assert.match(click.content, /已提交/)
      assert.ok(lastHash)
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('overlay: hidden control stays out; visible overlay button is clickable', async () => {
    let confirmed = false
    setPreviewInteractRunner(async ({ files, request }) => {
      assert.match(files['index.html'] || '', /display:none/)
      if (request.action === 'click') {
        if (request.ref !== 'e1') {
          return { ok: false, error: `过期或未知 ref：${request.ref || ''}` }
        }
        confirmed = true
      }
      return { ok: true, snapshot: overlaySnapshot(confirmed) }
    })
    try {
      const ws = createWorkspace(
        { 'index.html': OVERLAY_HTML },
        { name: 'ov', description: '', entry: 'index.html' },
      )
      const snap = await executeTool(ws, {
        id: '1',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      assert.doesNotMatch(snap.content, /隐藏/)
      assert.match(snap.content, /button "确定" \[ref=e1\]/)

      const click = await executeTool(ws, {
        id: '2',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'click', ref: 'e1' }),
      })
      assert.match(click.content, /已确认/)
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('fails on missing ref instead of first match', async () => {
    setPreviewInteractRunner(async ({ request }) => {
      if (request.ref && request.ref !== 'e1') {
        return { ok: false, error: `过期或未知 ref：${request.ref}` }
      }
      return { ok: true, snapshot: formSnapshot('', false) }
    })
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      const miss = await executeTool(ws, {
        id: '1',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'click', ref: 'e99' }),
      })
      assert.equal(miss.isError, true)
      assert.match(miss.content, /过期或未知 ref/)
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('rebuilds when app files change', async () => {
    const hashes: string[] = []
    setPreviewInteractRunner(async ({ files }) => {
      hashes.push(hashInteractWorkspace(files, 'index.html'))
      return { ok: true, rebuilt: hashes.length > 1, snapshot: '- button "x" [ref=e1]' }
    })
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: '1',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      ws.files['index.html'] = OVERLAY_HTML
      const second = await executeTool(ws, {
        id: '2',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      assert.equal(hashes.length, 2)
      assert.notEqual(hashes[0], hashes[1])
      assert.match(second.content, /ref=e1/)
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('caps calls per run and does not block finish', async () => {
    setPreviewInteractRunner(async () => ({
      ok: true,
      snapshot: '- button "x" [ref=e1]',
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
        { maxInteractPreviewPerRun: 1 },
      )
      await executeTool(ws, {
        id: '1',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      const capped = await executeTool(ws, {
        id: '2',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      assert.equal(capped.isError, true)
      assert.match(capped.content, /已达上限/)
      assert.match(capped.content, /不挡 finish/)
      assert.equal(MAX_INTERACT_PREVIEW_PER_RUN, 80)
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('does not reject screenshots before the interact call circuit breaker', async () => {
    setPreviewInteractRunner(async () => ({
      ok: true,
      dataUrl: 'data:image/jpeg;base64,aaaa',
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      for (let i = 0; i < 8; i++) {
        const r = await executeTool(ws, {
          id: String(i),
          name: 'interact_preview',
          arguments: JSON.stringify({ action: 'screenshot' }),
        })
        assert.equal(r.isError, undefined)
        assert.ok(r.images?.length)
      }
      assert.equal(ws.interactPreviewScreenshotCount, 8)
      assert.doesNotMatch(
        AGENT_TOOLS.find((t) => t.function.name === 'interact_preview')
          ?.function.description || '',
        /每轮最多|截图最多|刷满限额/,
      )
    } finally {
      setPreviewInteractRunner(null)
    }
  })

  it('rejects interact only at the runaway call cap', async () => {
    setPreviewInteractRunner(async () => ({
      ok: true,
      snapshot: '- button "x" [ref=e1]',
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      for (let i = 0; i < MAX_INTERACT_PREVIEW_PER_RUN; i++) {
        const r = await executeTool(ws, {
          id: String(i),
          name: 'interact_preview',
          arguments: JSON.stringify({ action: 'snapshot' }),
        })
        assert.equal(r.isError, undefined)
      }
      const capped = await executeTool(ws, {
        id: 'cap',
        name: 'interact_preview',
        arguments: JSON.stringify({ action: 'snapshot' }),
      })
      assert.equal(capped.isError, true)
      assert.match(capped.content, /已达上限/)
      assert.match(capped.content, /不挡 finish/)
    } finally {
      setPreviewInteractRunner(null)
    }
  })
})

describe('interact_preview vs gates', () => {
  it('finish does not require interact_preview', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': FORM_HTML },
        { name: 'form', description: '', entry: 'index.html' },
      )
      ws.mutatedThisRun = true
      await executeTool(ws, {
        id: '1',
        name: 'check_preview',
        arguments: '{}',
      })
      const finish = await executeTool(ws, {
        id: '2',
        name: 'finish',
        arguments: JSON.stringify({ summary: '做好了' }),
      })
      assert.equal(finish.isError, undefined)
      assert.equal(ws.interactPreviewCount, 0)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('check_preview content is errors only, not a snapshot', () => {
    const text = formatPreviewCheckContent(
      { ok: true, waitMs: 500, errors: [], consoles: [] },
      1,
      3,
    )
    assert.doesNotMatch(text, /\[ref=e/)
    assert.doesNotMatch(text, /interact_preview/)
  })
})
