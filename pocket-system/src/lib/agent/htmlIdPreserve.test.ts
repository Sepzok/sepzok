import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  assertHtmlIdsPreserved,
  collectHtmlIds,
  collectLiteralIdRefs,
  htmlIdPreserveError,
  htmlIdsDroppedWhileReferenced,
  missingHtmlIds,
} from './htmlIdPreserve.ts'
import { createWorkspace, executeTool } from './tools.ts'

describe('htmlIdPreserve', () => {
  it('collects quoted HTML ids and literal JS / test refs', () => {
    const ids = collectHtmlIds(
      '<button id="btnPlay"></button><div id=\'ideaStrip\'></div>',
    )
    assert.equal(ids.has('btnPlay'), true)
    assert.equal(ids.has('ideaStrip'), true)
    const refs = collectLiteralIdRefs(`
      byId('ideaStrip').onclick = open
      document.getElementById("btnPlay")
      await page.click('#ideaDrawer')
      await page.textContent('#ideaBrief')
      byId(id)
      el.style.color = '#eef1f4'
    `)
    assert.equal(refs.has('ideaStrip'), true)
    assert.equal(refs.has('btnPlay'), true)
    assert.equal(refs.has('ideaDrawer'), true)
    assert.equal(refs.has('ideaBrief'), true)
    assert.equal(refs.has('id'), false)
    assert.equal(refs.has('eef1f4'), false)
  })

  it('rejects HTML that drops ids still referenced by JS and tests', () => {
    const files = {
      'index.html': '<button id="btnPlay">播放</button>',
      'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
      'tests/ui.js': "await page.click('#ideaStrip')\n",
    }
    const missing = missingHtmlIds(files)
    assert.deepEqual(missing, ['ideaStrip'])
    const err = htmlIdPreserveError(files)
    assert.match(err || '', /ideaStrip/)
    assert.match(err || '', /先改 JS/)
    assert.throws(() => assertHtmlIdsPreserved(files), /ideaStrip/)
  })

  it('allows dropping an id after JS and tests no longer reference it', () => {
    const files = {
      'index.html': '<button id="btnPlay">播放</button>',
      'main.js': "byId('btnPlay').onclick = play\n",
      'tests/ui.js': "await page.click('#btnPlay')\n",
    }
    assert.equal(htmlIdPreserveError(files), null)
    assertHtmlIdsPreserved(files)
  })

  it('ignores in-page href hashes in HTML', () => {
    assert.equal(
      htmlIdPreserveError({
        'index.html': '<!doctype html><a href="#top">回顶</a><script src="./main.js"></script>',
        'main.js': 'window.__main = 1\n',
      }),
      null,
    )
  })

  it('only treats an id as dropped when this HTML write removes it', () => {
    const before = {
      'index.html': '<div id="ideaStrip"></div><button id="btnPlay"></button>',
      'other.html': '',
      'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
    }
    assert.deepEqual(
      htmlIdsDroppedWhileReferenced(before, 'index.html', '<button id="btnPlay"></button>'),
      ['ideaStrip'],
    )
    assert.deepEqual(
      htmlIdsDroppedWhileReferenced(
        { ...before, 'other.html': '<div id="ideaStrip"></div>' },
        'index.html',
        '<button id="btnPlay"></button>',
      ),
      [],
    )
    assert.deepEqual(
      htmlIdsDroppedWhileReferenced(
        before,
        'main.js',
        "byId('addBtn')\nbyId('amount')\nbyId('voiceBtn')\n",
      ),
      [],
    )
  })

  it('still flags dropped ids when the HTML has none left', () => {
    const err = htmlIdPreserveError({
      'index.html': '<!doctype html><title>t</title>',
      'main.js': "byId('ideaStrip').onclick = open\n",
    })
    assert.match(err || '', /ideaStrip/)
  })
})

describe('write_file html id gate', () => {
  it('rejects dropping ids still referenced by JS and tests', async () => {
    const ws = createWorkspace(
      {
        'index.html':
          '<button id="btnPlay">播放</button><div id="ideaStrip"></div>',
        'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
        'tests/ui.js': "const ideaSel = '#ideaStrip'\n",
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const html = await executeTool(ws, {
      id: 'h',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        contents: '<button id="btnPlay">播放</button>',
      }),
    })
    assert.equal(html.isError, true)
    assert.match(html.content, /ideaStrip/)
    assert.match(html.content, /先改 JS/)
    assert.match(ws.files['index.html'], /ideaStrip/)
  })

  it('allows dropping an id after JS and tests drop the reference', async () => {
    const ws = createWorkspace(
      {
        'index.html':
          '<button id="btnPlay">播放</button><div id="ideaStrip"></div>',
        'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
        'tests/ui.js': "const ideaSel = '#ideaStrip'\n",
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'rj',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'main.js' }),
    })
    await executeTool(ws, {
      id: 'rt',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'tests/ui.js' }),
    })
    const js = await executeTool(ws, {
      id: 'j',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents: "byId('btnPlay').onclick = play\n",
      }),
    })
    assert.equal(js.isError, undefined, js.content)
    const tests = await executeTool(ws, {
      id: 't',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'tests/ui.js',
        contents: "const playSel = '#btnPlay'\n",
      }),
    })
    assert.equal(tests.isError, undefined, tests.content)
    await executeTool(ws, {
      id: 'rh',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const html = await executeTool(ws, {
      id: 'h',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        contents: '<button id="btnPlay">播放</button>',
      }),
    })
    assert.equal(html.isError, undefined, html.content)
    assert.doesNotMatch(ws.files['index.html'], /ideaStrip/)
  })

  it('lets main.js land when it names ids the page does not have yet', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<div id="app"></div>',
        'main.js': 'window.__main = 1\n',
        'tests/ui.js': "await page.click('#toast')\n",
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'main.js' }),
    })
    const js = await executeTool(ws, {
      id: 'j',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents:
          "byId('addBtn')\nbyId('amount')\nbyId('clearBtn')\nbyId('voiceBtn')\n",
      }),
    })
    assert.equal(js.isError, undefined, js.content)
    assert.match(js.content, /页面上还没有/)
    assert.match(js.content, /addBtn/)
    assert.match(js.content, /toast/)
    assert.match(ws.files['main.js'] || '', /addBtn/)
    assert.match(ws.files['index.html'] || '', /id="app"/)
  })
})
