import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { afterEach, describe, it } from 'node:test'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import { hostBridgeFinishBlockReason } from './hostBridgeContract.ts'
import {
  AGENT_TOOLS,
  askUserCopyNeedsRewrite,
  createWorkspace,
  executeTool,
  finishGatesAllow,
  testsFinishBlockReason,
  formatFileRead,
  grepWorkspaceFiles,
  normalizeAskUserOptions,
} from './tools.ts'
import { localizeToolList } from './tools/schemaLocale.ts'
import {
  getBuiltinAssetKitCatalog,
  resetActiveAssetKitCache,
  resetBuiltinAssetKitForTests,
  setBuiltinAssetKitForTests,
} from '../assetKits/index.ts'
import { APP_ICON_PAINT_PRESETS } from '../appIcons/paintPresets.ts'
import {
  applyCreatePlanUpdate,
  createPlanIconTickStatus,
  createPlanPatchFromToolArgs,
  hasUsableCreatePlan,
  seedCreatePlan,
} from '../studio/createPlan.ts'
import { createEmptyApp } from '../db.ts'
import {
  FILE_TOOL_COMPRESSED_NOTE,
  omittedFileToolStub,
  slimFileToolArgumentsForLlm,
} from './tools/paths.ts'

describe('formatFileRead', () => {
  it('returns numbered lines with offset/limit', () => {
    const content = ['a', 'b', 'c', 'd', 'e'].join('\n')
    const out = formatFileRead('main.js', content, { offset: 2, limit: 2 })
    assert.match(out, /文件 main\.js · 共 5 行/)
    assert.match(out, /本次 2–3 行/)
    assert.match(out, /^2\|b$/m)
    assert.match(out, /^3\|c$/m)
    assert.match(out, /truncated:.*offset=4/)
  })

  it('respects maxChars truncation', () => {
    const content = Array.from({ length: 50 }, (_, i) => `line-${i}`).join('\n')
    const out = formatFileRead('big.js', content, { maxChars: 80 })
    assert.match(out, /truncated:/)
    assert.ok(out.length < 200)
  })

  it('returns mid-size files in one shot when offset/limit omitted', () => {
    const content = Array.from({ length: 120 }, (_, i) => `L${i} ${'x'.repeat(40)}`).join(
      '\n',
    )
    assert.ok(content.length > 4000)
    assert.ok(content.length < 12_000)
    const out = formatFileRead('mid.js', content)
    assert.doesNotMatch(out, /自动分页/)
    assert.doesNotMatch(out, /truncated:/)
    assert.match(out, /本次 1–120 行/)
  })

  it('truncates over maxChars without forcing limit=80', () => {
    const content = Array.from({ length: 400 }, (_, i) => `L${i} ${'x'.repeat(40)}`).join(
      '\n',
    )
    assert.ok(content.length > 12_000)
    const out = formatFileRead('huge.js', content)
    assert.match(out, /truncated:.*offset=\d+/)
    assert.doesNotMatch(out, /limit=80/)
    assert.doesNotMatch(out, /自动分页/)
  })

  it('keeps explicit limit in continue hint when truncated by maxChars', () => {
    const content = Array.from({ length: 200 }, (_, i) => `L${i} ${'x'.repeat(80)}`).join(
      '\n',
    )
    const out = formatFileRead('wide.js', content, { offset: 1, limit: 100, maxChars: 200 })
    assert.match(out, /truncated:.*offset=\d+ limit=100/)
  })

  it('truncates a giant first line without returning the full line', () => {
    const content = `const x = "${'a'.repeat(20_000)}";`
    const out = formatFileRead('one.js', content, { maxChars: 80 })
    assert.ok(out.length < 400, `expected short read, got ${out.length}`)
    assert.doesNotMatch(out, /a{200}/)
    assert.match(out, /truncated: 单行过长/)
    assert.doesNotMatch(out, /offset=2/)
  })

  it('summarizes data URL files instead of dumping base64', () => {
    const content = `data:image/png;base64,${'A'.repeat(12_000)}`
    const out = formatFileRead('assets/icon.png', content)
    assert.ok(out.length < 400, `expected summary, got ${out.length}`)
    assert.match(out, /inline data URL/)
    assert.doesNotMatch(out, /AAAA/)
    assert.doesNotMatch(out, /offset=/)
  })

  it('summarizes an external-bin stub', () => {
    const content = '/* sepzap-external-bin: assets/icon.png chars=12000 */'
    const out = formatFileRead('assets/icon.png', content)
    assert.match(out, /官方或外置资源/)
    assert.doesNotMatch(out, /chars=12000/)
  })
})

describe('normalizeAskUserOptions', () => {
  it('keeps arrays and splits labeled strings', () => {
    assert.deepEqual(normalizeAskUserOptions(['红', '蓝']), ['红', '蓝'])
    assert.deepEqual(normalizeAskUserOptions('红 / 蓝'), ['红', '蓝'])
    assert.deepEqual(normalizeAskUserOptions('["横排","竖排"]'), ['横排', '竖排'])
    assert.equal(normalizeAskUserOptions('要不要现在改到应用里？'), undefined)
    assert.equal(normalizeAskUserOptions(''), undefined)
  })
})

describe('ask_user', () => {
  it('sets awaitingUser and does not finish', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '列表要显示客户名称还是公司简称？',
        options: ['客户名称', '公司简称'],
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.finished, false)
    assert.equal(ws.awaitingUser?.question, '列表要显示客户名称还是公司简称？')
    assert.deepEqual(ws.awaitingUser?.options, ['客户名称', '公司简称'])
    assert.equal(ws.awaitingUser?.purpose, 'choice')
  })

  it('stores host then ids on chip options and rejects unknown ids', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ok = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '按这份计划开始做？',
        options: ['开始做', '再改改'],
        then: ['studio.app.make', 'studio.ask.dismiss'],
      }),
    })
    assert.equal(ok.isError, undefined)
    assert.deepEqual(ws.awaitingUser?.optionActions, [
      'studio.app.make',
      'studio.ask.dismiss',
    ])
    const bad = await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '按这份计划开始做？',
        options: ['开始做', '再改改'],
        then: ['studio.app.make'],
      }),
    })
    assert.equal(bad.isError, true)
    assert.match(bad.content, /then 须与 options 等长/)
    const unknown = await executeTool(ws, {
      id: '3',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '按这份计划开始做？',
        options: ['开始做', '再改改'],
        then: ['studio.ask', 'studio.ask.dismiss'],
      }),
    })
    assert.equal(unknown.isError, true)
    assert.match(unknown.content, /不能由按钮发出/)
  })

  it('rejects ask_user after confirm on an empty starter', async () => {
    const files = createEmptyApp('测').files
    const ws = createWorkspace(files, {
      name: 't',
      description: '',
      entry: 'index.html',
      createPlan: {
        goal: '记花销',
        name: '记花销',
        items: [
          { id: 'i1', label: '加一笔', status: 'todo' },
          { id: 'i2', label: '看合计', status: 'todo' },
        ],
        revision: 1,
        updatedAt: 1,
        confirmedAt: 9,
      },
    })
    const result = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '你说声「就这样」我就开始做。',
      }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /已经发出需求/)
    assert.equal(ws.awaitingUser, null)
    const redirect = await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '改成记体重，按这个做？',
        options: ['按这个改', '先不要'],
        purpose: 'choice',
        then: ['studio.app.modify', 'studio.ask.dismiss'],
      }),
    })
    assert.equal(redirect.isError, undefined)
    assert.deepEqual(ws.awaitingUser?.optionActions, [
      'studio.app.modify',
      'studio.ask.dismiss',
    ])
  })

  it('blocks start-make ask while an unconfirmed plan waits for host auto-start preference', async () => {
    const files = createEmptyApp('测').files
    const ws = createWorkspace(files, {
      name: 't',
      description: '',
      entry: 'index.html',
      createPlan: {
        goal: '记花销',
        name: '记花销',
        items: [
          { id: 'i1', label: '加一笔', status: 'todo' },
          { id: 'i2', label: '看合计', status: 'todo' },
        ],
        revision: 1,
        updatedAt: 1,
      },
    })
    const started = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '按这份计划开始做？',
        options: ['开始做', '再改改'],
        purpose: 'choice',
        then: ['studio.app.make', 'studio.ask.dismiss'],
      }),
    })
    assert.equal(started.isError, true)
    assert.match(started.content, /偏好|preference/i)
    assert.equal(ws.awaitingUser, null)
    const nag = await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '要不要再加一项？',
        options: ['要', '不要'],
        purpose: 'choice',
      }),
    })
    assert.equal(nag.isError, true)
    assert.match(nag.content, /偏好|preference/i)
  })

  it('stores everyday confirm rows and rejects jargon', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ok = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '这几项能让这个应用更好用，要加上吗？',
        purpose: 'choice',
        options: ['按这些做', '先不要', '我来改'],
        rows: [
          { label: '自动整理', detail: '写完收成一条' },
          { label: '按住说话', detail: '不用说字对着说' },
        ],
      }),
    })
    assert.equal(ok.isError, undefined)
    assert.deepEqual(ws.awaitingUser?.rows, [
      { label: '自动整理', detail: '写完收成一条' },
      { label: '按住说话', detail: '不用说字对着说' },
    ])

    const jargon = await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '要加上这些吗？',
        purpose: 'choice',
        options: ['按这些做', '先不要'],
        rows: [{ label: '官方对话', detail: '走 sepzok.ai 授权' }],
      }),
    })
    assert.equal(jargon.isError, true)
    assert.match(jargon.content, /确认表/)
  })

  it('pauses question-only so the create page can show the ask', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.mutatedThisRun = true
    ws.lastPreviewCheckOk = true
    const result = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '先看看预览，还要改什么？',
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.awaitingUser?.question, '先看看预览，还要改什么？')
    assert.equal(ws.awaitingUser?.purpose, 'choice')
    assert.equal(ws.liveAsk, null)
    assert.match(result.content, /本轮暂停等待回答/)
    assert.doesNotMatch(result.content, /已记下/)
  })

  it('treats slash-separated option strings as a choice list', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '标题用红还是蓝？',
        options: '红 / 蓝',
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.awaitingUser?.purpose, 'choice')
    assert.deepEqual(ws.awaitingUser?.options, ['红', '蓝'])
    assert.match(result.content, /本轮暂停等待回答/)
  })

  it('keeps options as choice when purpose is omitted after mutate', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.mutatedThisRun = true
    ws.lastPreviewCheckOk = true
    await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '标题用红还是蓝？',
        options: ['红', '蓝'],
      }),
    })
    assert.equal(ws.awaitingUser?.purpose, 'choice')
    assert.deepEqual(ws.awaitingUser?.options, ['红', '蓝'])
  })

  it('keeps choice when purpose is explicit after mutate', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.mutatedThisRun = true
    ws.lastPreviewCheckOk = true
    await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'choice',
        question: '标题用红还是蓝？',
        options: ['红', '蓝'],
      }),
    })
    assert.equal(ws.awaitingUser?.purpose, 'choice')
    assert.deepEqual(ws.awaitingUser?.options, ['红', '蓝'])
  })

  it('wins over finish in the same batch order', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'a',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '要横屏还是竖屏？',
        options: ['横屏', '竖屏'],
      }),
    })
    const finish = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '好了' }),
    })
    assert.equal(finish.isError, true)
    assert.equal(ws.finished, false)
    assert.ok(ws.awaitingUser)
  })

  it('sets liveAsk for purpose=plan and does not pause', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'plan',
        question: '列表疏一点还是密一点？',
        options: ['疏一点', '密一点'],
        assumption: '先按疏一点做',
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.awaitingUser, null)
    assert.equal(ws.finished, false)
    assert.equal(ws.liveAsk?.question, '列表疏一点还是密一点？')
    assert.deepEqual(ws.liveAsk?.options, ['疏一点', '密一点'])
    assert.equal(ws.liveAsk?.assumption, '先按疏一点做')
    assert.match(result.content, /本轮继续/)
    assert.match(result.content, /先按疏一点做/)
  })

  it('lets plan omit assumption and does not pause without options', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const noAssumption = await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'plan',
        question: '用浅色还是深色？',
        options: ['浅色', '深色'],
      }),
    })
    assert.equal(noAssumption.isError, undefined)
    assert.equal(ws.awaitingUser, null)
    assert.equal(ws.liveAsk?.question, '用浅色还是深色？')
    assert.equal(ws.liveAsk?.assumption, '用浅色还是深色？')
    const noOptions = await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'plan',
        question: '用浅色还是深色？',
        assumption: '先按浅色做',
      }),
    })
    assert.equal(noOptions.isError, undefined)
    assert.equal(ws.awaitingUser, null)
    assert.equal(ws.liveAsk?.question, '用浅色还是深色？')
    assert.equal(ws.liveAsk?.assumption, '先按浅色做')
    assert.match(noOptions.content, /本轮继续/)
    assert.doesNotMatch(noOptions.content, /已记下/)
  })

  it('lets finish succeed after a plan ask', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'plan',
        question: '用浅色还是深色？',
        options: ['浅色', '深色'],
        assumption: '先按浅色做',
      }),
    })
    const finish = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '记事本做好了' }),
    })
    assert.equal(finish.isError, undefined)
    assert.equal(ws.finished, true)
    assert.equal(ws.awaitingUser, null)
  })

  it('blocking choice clears liveAsk', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: '1',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'plan',
        question: '用浅色还是深色？',
        options: ['浅色', '深色'],
        assumption: '先按浅色做',
      }),
    })
    await executeTool(ws, {
      id: '2',
      name: 'ask_user',
      arguments: JSON.stringify({
        purpose: 'choice',
        question: '要不要现在改到应用里？',
        options: ['现在改', '先看看'],
      }),
    })
    assert.equal(ws.liveAsk, null)
    assert.equal(ws.awaitingUser?.purpose, 'choice')
  })

  it('rejects tool-name / path heavy copy for rewrite', () => {
    assert.match(
      askUserCopyNeedsRewrite('请先 check_preview') || '',
      /工具名/,
    )
    assert.match(
      askUserCopyNeedsRewrite('请先 interact_preview') || '',
      /工具名/,
    )
    assert.match(
      askUserCopyNeedsRewrite('改一下 index.html') || '',
      /文件路径/,
    )
    assert.equal(
      askUserCopyNeedsRewrite('列表要显示客户名称还是公司简称？'),
      null,
    )
    assert.equal(
      askUserCopyNeedsRewrite('Show customer name or company short name?'),
      null,
    )
  })
})

describe('update_create_plan', () => {
  it('stores a user-facing plan on workspace meta', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        replace: true,
        goal: '记花销',
        items: [
          { id: 'add', label: '加上一笔', status: 'todo' },
          { id: 'sum', label: 'write_file 看合计', status: 'doing' },
        ],
      }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.createPlan?.goal, '记花销')
    assert.equal(ws.meta.createPlan?.items.length, 2)
    assert.equal(
      ws.meta.createPlan?.items.some((row) => row.label.includes('write_file')),
      false,
    )
    assert.match(set.content, /2 项/)
    assert.match(ws.files['plans/1.md'] || '', /加上一笔/)
    assert.match(ws.files['plans/1.md'] || '', /id:add/)
  })

  it('rejects placeholder and pitch-slice task plans', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    const placeholder = await executeTool(ws, {
      id: 'bad1',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: ['做出可玩的第一版'] }),
    })
    assert.equal(placeholder.isError, true)
    const sliced = await executeTool(ws, {
      id: 'bad2',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['记花销，能加一笔和看合计'],
        name: '记花销',
      }),
    })
    assert.equal(sliced.isError, true)
    const stock = await executeTool(ws, {
      id: 'bad3',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: ['空态', '入口', '第一版'] }),
    })
    assert.equal(stock.isError, true)
    assert.equal(ws.files['plans/1.md'], undefined)
  })

  it('accepts checkable steps taken from a longer brief', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = seedCreatePlan({ text: '记花销，能加一笔和看合计' }) || undefined
    const set = await executeTool(ws, {
      id: 'ok-brief',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['加一笔', '看合计'],
        name: '记花销',
        icon: { id: 'wallet' },
      }),
    })
    assert.equal(set.isError, undefined, set.content)
    assert.equal(hasUsableCreatePlan(ws.meta.createPlan), true)
    assert.match(ws.files['plans/1.md'] || '', /加一笔/)
    assert.match(ws.files['plans/1.md'] || '', /看合计/)
    assert.match(ws.files['plans/1.md'] || '', /- \[[ xX]\]/)
  })

  it('accepts a plan string the model actually sent', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '2',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: '一键检测系统信息并总览展示\n复制检测结果',
      }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(hasUsableCreatePlan(ws.meta.createPlan), true)
    assert.match(
      [
        ws.meta.createPlan?.goal,
        ...(ws.meta.createPlan?.items.map((row) => row.label) ?? []),
      ].join(' '),
      /检测|总览|复制/,
    )
  })

  it('accepts a plan string array and still rejects tech-only text', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '3',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['一键检测系统信息', '总览展示设备详情', '支持复制文本分享'],
      }),
    })
    assert.equal(set.isError, undefined)
    assert.ok((ws.meta.createPlan?.items.length ?? 0) >= 2)

    const empty = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const bad = await executeTool(empty, {
      id: '4',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: 'write_file index.html' }),
    })
    assert.equal(bad.isError, true)
    assert.match(bad.content, /两条|清单|步骤/)
  })

  it('accepts a markdown checklist and title/name/text rows without id or status', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const md = await executeTool(ws, {
      id: '5',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: '- [ ] 加上一笔\n- [x] 看合计',
      }),
    })
    assert.equal(md.isError, undefined, md.content)
    assert.ok((ws.meta.createPlan?.items.length ?? 0) >= 2)
    assert.equal(
      ws.meta.createPlan?.items.some((row) => row.label.includes('加上一笔')),
      true,
    )

    const listed = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const list = await executeTool(listed, {
      id: '6a',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: ['读取剪贴板', '保存历史'],
      }),
    })
    assert.equal(list.isError, undefined, list.content)
    assert.deepEqual(
      listed.meta.createPlan?.items.map((row) => row.label),
      ['读取剪贴板', '保存历史'],
    )

    const titled = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const rows = await executeTool(titled, {
      id: '6',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [
          { title: '加上一笔' },
          { name: '看合计' },
          { text: '能筛选' },
        ],
      }),
    })
    assert.equal(rows.isError, undefined, rows.content)
    assert.deepEqual(
      titled.meta.createPlan?.items.map((row) => row.label),
      ['加上一笔', '看合计', '能筛选'],
    )
  })

  it('keeps an existing plan when cleaned items are empty', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: '7',
      name: 'update_create_plan',
      arguments: JSON.stringify({ items: [{ label: '加上一笔' }, { label: '看合计' }] }),
    })
    const kept = ws.meta.createPlan
    assert.ok(kept)
    const empty = await executeTool(ws, {
      id: '8',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: 'write_file index.html' }),
    })
    assert.equal(ws.meta.createPlan?.items[0]?.label, kept.items[0]?.label)
    assert.match(ws.meta.createPlan?.items[0]?.label || '', /加上一笔/)
    assert.equal(empty.isError === true || kept.items.length >= 2, true)
  })

  it('rejects unquoted plan text as invalid JSON', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const bad = await executeTool(ws, {
      id: '9',
      name: 'update_create_plan',
      arguments: '{"plan": 【这版要有】\n- 记一笔}',
    })
    assert.equal(bad.isError, true)
    assert.match(bad.content, /不是合法 JSON/)
  })

  it('stores name and two catalog icons on the plan', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const wallet = await executeTool(ws, {
      id: 'n1',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['记一笔', '看合计'],
        name: '随手账',
        icon: { id: 'wallet' },
      }),
    })
    assert.equal(wallet.isError, undefined, wallet.content)
    assert.equal(ws.meta.createPlan?.name, '随手账')
    assert.equal(ws.meta.createPlan?.icon?.id, 'wallet')
    assert.equal(ws.meta.name, '随手账')
    assert.equal(ws.meta.icon?.id, 'wallet')
    const calendar = await executeTool(ws, {
      id: 'n2',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '日历',
        icon: { id: 'calendar' },
      }),
    })
    assert.equal(calendar.isError, undefined, calendar.content)
    assert.equal(ws.meta.createPlan?.name, '日历')
    assert.equal(ws.meta.createPlan?.icon?.id, 'calendar')
    assert.equal(ws.meta.name, '日历')
    assert.equal(ws.meta.icon?.id, 'calendar')
    assert.equal(ws.mutatedThisRun, false)
  })

  it('reminds on schema-echo icon paint without blocking update_create_plan', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const echo = await executeTool(ws, {
      id: 'echo',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['记一笔', '看合计'],
        name: '记花销',
        icon: { id: 'wallet', color: '#1D3A2D', background: '#E8F0EC' },
      }),
    })
    assert.equal(echo.isError, undefined, echo.content)
    assert.match(echo.content, /提醒|Note:|#e8f0ec|paintPresets/)
    assert.equal(ws.meta.createPlan?.icon?.color, '#1D3A2D')
    assert.equal(ws.meta.createPlan?.icon?.background, '#E8F0EC')

    const preset = APP_ICON_PAINT_PRESETS[0]!
    ws.lastUserPrompt = '换个图标颜色'
    const ok = await executeTool(ws, {
      id: 'preset',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['记一笔', '看合计'],
        name: '记花销',
        icon: {
          id: 'wallet',
          color: preset.color,
          background: preset.background,
        },
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.doesNotMatch(ok.content, /提醒|Note:/)
    assert.equal(ws.meta.createPlan?.icon?.color, preset.color)
    assert.equal(ws.meta.createPlan?.icon?.background, preset.background)
  })

  it('keeps Lucide search hits on update_create_plan without a prior cache', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.lastUserPrompt = '把词表做成打地鼠'
    const ok = await executeTool(ws, {
      id: 'hammer',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '单词打地鼠',
        plan: ['选词', '打地鼠'],
        icon: { id: 'hammer', color: '#14603c', background: '#e4f5e6' },
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.equal(ws.meta.createPlan?.icon?.id, 'hammer')
    assert.equal(ws.meta.icon?.id, 'hammer')
    assert.equal(ws.meta.createPlan?.icon?.color, '#14603c')

    const bad = await executeTool(ws, {
      id: 'bogus',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        icon: { id: 'not-a-real-icon-zzzz', color: '#111111', background: '#eeeeee' },
      }),
    })
    assert.equal(bad.isError, true)
    assert.match(bad.content, /未知图标|Unknown icon/)
    assert.equal(ws.meta.createPlan?.icon?.id, 'hammer')
  })

  it('keeps a ready launcher icon unless the user asked to change it', async () => {
    const painted = {
      kind: 'catalog' as const,
      id: 'wallet',
      color: '#f0f5f2',
      background: '#0f766e',
    }
    const ws = createWorkspace(
      { 'index.html': '<html><body>ok</body></html>' },
      {
        name: '记花销',
        description: '',
        entry: 'index.html',
        icon: painted,
        createPlan: {
          goal: '',
          items: [
            { id: 'i1', label: '记一笔', status: 'done' },
            { id: 'i2', label: '看合计', status: 'done' },
          ],
          icon: painted,
          revision: 1,
          updatedAt: 1,
        },
      },
    )
    ws.lastUserPrompt = '加一个删除按钮'
    const blocked = await executeTool(ws, {
      id: 'icon-only',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        icon: { id: 'calendar', color: '#111111', background: '#eeeeee' },
      }),
    })
    assert.equal(blocked.isError, true)
    assert.match(blocked.content, /目录图标|Launcher icon/)
    assert.equal(ws.meta.icon?.id, 'wallet')
    assert.equal(ws.meta.createPlan?.icon?.id, 'wallet')

    const stripped = await executeTool(ws, {
      id: 'with-items',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['加删除', '看合计'],
        icon: { id: 'calendar', color: '#111111', background: '#eeeeee' },
      }),
    })
    assert.equal(stripped.isError, undefined, stripped.content)
    assert.equal(ws.meta.createPlan?.icon?.id, 'wallet')
    assert.match(stripped.content, /目录图标|Launcher icon/)
    assert.match(stripped.content, /加删除/)

    ws.lastUserPrompt = '换个图标成日历'
    const allowed = await executeTool(ws, {
      id: 'user-ask',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        icon: { id: 'calendar', color: '#111111', background: '#eeeeee' },
      }),
    })
    assert.equal(allowed.isError, undefined, allowed.content)
    assert.equal(ws.meta.createPlan?.icon?.id, 'calendar')
    assert.equal(ws.meta.icon?.id, 'calendar')
  })

  it('seeds an existing ready launcher icon onto a new plan without a model icon', async () => {
    const painted = {
      kind: 'catalog' as const,
      id: 'cart',
      color: '#112233',
      background: '#ffeedd',
    }
    const ws = createWorkspace(
      { 'index.html': '<html><body>ok</body></html>' },
      { name: '记账', description: '', entry: 'index.html', icon: painted },
    )
    ws.lastUserPrompt = '加一个删除按钮'
    const ok = await executeTool(ws, {
      id: 'seed-icon',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '记账',
        plan: ['加删除', '看合计'],
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.deepEqual(ws.meta.createPlan?.icon, painted)
    assert.equal(ws.meta.icon?.id, 'cart')
    assert.equal(createPlanIconTickStatus(ws.meta.createPlan), 'done')
  })

  it('does not invent a launcher icon for a brand-new app', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ok = await executeTool(ws, {
      id: 'no-icon',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '记账',
        plan: ['加一笔', '看合计'],
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.equal(ws.meta.createPlan?.icon, undefined)
    assert.equal(createPlanIconTickStatus(ws.meta.createPlan), 'todo')
  })

  it('applies a new icon the user asked for even when the app already has one', async () => {
    const painted = {
      kind: 'catalog' as const,
      id: 'cart',
      color: '#112233',
      background: '#ffeedd',
    }
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: '记账', description: '', entry: 'index.html', icon: painted },
    )
    ws.lastUserPrompt = '换个图标成日历'
    const ok = await executeTool(ws, {
      id: 'user-new-icon',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['加删除', '看合计'],
        icon: { id: 'calendar', color: '#111111', background: '#eeeeee' },
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.equal(ws.meta.createPlan?.icon?.id, 'calendar')
    assert.equal(ws.meta.icon?.id, 'calendar')
  })

  it('rejects items that only slice the idea text', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.meta.createIdeaHint = { ideaNotes: '按住吸气，松手下沉' }
    const sliced = await executeTool(ws, {
      id: 'slice',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '气球负压收集',
        items: [{ label: '按住吸气' }, { label: '松手下沉' }],
      }),
    })
    assert.equal(sliced.isError, true)
    assert.match(sliced.content, /原文切片|可勾的验收句/)
    assert.equal(ws.meta.createPlan, undefined)
  })

  it('same name and icon do not bump revision; id-only ticks keep labels', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'n1',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        plan: ['加一笔', '按月翻页'],
        name: '记花销',
        icon: { id: 'wallet' },
      }),
    })
    const once = ws.meta.createPlan
    assert.ok(once)
    const again = await executeTool(ws, {
      id: 'n2',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        name: '记花销',
        icon: { id: 'wallet' },
      }),
    })
    assert.equal(again.isError, undefined, again.content)
    assert.equal(ws.meta.createPlan, once)
    const itemId = once.items[0]?.id
    assert.ok(itemId)
    const skipped = await executeTool(ws, {
      id: 'n3',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [{ id: itemId, status: 'dropped', skipReason: '本版不做' }],
        previewStatus: 'dropped',
      }),
    })
    assert.equal(skipped.isError, undefined, skipped.content)
    assert.equal(ws.meta.createPlan?.items[0]?.label, '加一笔')
    assert.equal(ws.meta.createPlan?.items[0]?.status, 'dropped')
    assert.equal(ws.meta.createPlan?.previewStatus, 'dropped')
  })

  it('ticks by label without id and finishes after preview', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      const listed = await executeTool(ws, {
        id: 'p0',
        name: 'update_create_plan',
        arguments: JSON.stringify({
          plan: ['加一笔', '看合计'],
          name: '随手账',
          icon: { id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
        }),
      })
      assert.equal(listed.isError, undefined, listed.content)
      assert.match(listed.content, /"id":/)
      assert.match(listed.content, /打勾：update_create_plan/)
      const ids = ws.meta.createPlan?.items.map((row) => row.id) ?? []
      assert.equal(ids.length, 2)

      const written = await executeTool(ws, {
        id: 'w0',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      assert.equal(written.isError, undefined, written.content)
      assert.match(written.content, /还没勾/)
      const blocked = await executeTool(ws, {
        id: 'f0',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(blocked.isError, true, blocked.content)
      assert.equal(ws.finished, false)
      assert.match(blocked.content, /还没勾/)
      assert.match(blocked.content, /打勾：update_create_plan/)
      assert.match(blocked.content, new RegExp(`"id":"${ids[0]}"`))
      ws.finished = false

      const ticked = await executeTool(ws, {
        id: 'p1',
        name: 'update_create_plan',
        arguments: JSON.stringify({
          items: [
            { label: '加一笔', status: 'done' },
            { id: '看合计', status: 'done' },
          ],
        }),
      })
      assert.equal(ticked.isError, undefined, ticked.content)
      assert.deepEqual(
        ws.meta.createPlan?.items.map((row) => row.status),
        ['done', 'done'],
      )
      assert.deepEqual(
        ws.meta.createPlan?.items.map((row) => row.id),
        ids,
      )

      const again = await executeTool(ws, {
        id: 'p2',
        name: 'update_create_plan',
        arguments: JSON.stringify({ plan: ['加一笔', '看合计'] }),
      })
      assert.equal(again.isError, undefined, again.content)
      assert.deepEqual(
        ws.meta.createPlan?.items.map((row) => row.status),
        ['done', 'done'],
      )

      const check = await executeTool(ws, {
        id: 'c0',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined, check.content)
      const result = await executeTool(ws, {
        id: 'f1',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined, result.content)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })
})

describe('update_app_spec', () => {
  it('stores purpose and usage; rejects a source dump', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const ok = await executeTool(ws, {
      id: 's1',
      name: 'update_app_spec',
      arguments: JSON.stringify({
        purpose: '按住吸气、松开下沉的小游戏',
        usage: '按住屏幕上浮，松手下落',
      }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.equal(ws.meta.appSpec?.purpose, '按住吸气、松开下沉的小游戏')
    const dump = await executeTool(ws, {
      id: 's2',
      name: 'update_app_spec',
      arguments: JSON.stringify({
        purpose: 'write_file index.html',
      }),
    })
    assert.equal(dump.isError, true)
    assert.match(dump.content, /应用蓝图/)
  })
})

describe('create plan write gate', () => {
  it('blocks empty-starter app files until confirmed; plan docs are writable', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { isEmptyStarterApp } = await import('../studio/emptyStarter.ts')
    const files = createEmptyApp('测试应用').files
    const ws = createWorkspace(files, {
      name: '未命名应用',
      description: '',
      entry: 'index.html',
      createPlan: {
        goal: '记花销',
        name: '随手账',
        items: [{ id: 'a', label: '记一笔', status: 'todo' }],
        revision: 1,
        updatedAt: 1,
      },
    })
    const blocked = await executeTool(ws, {
      id: 'w0',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<html><body>ok</body></html>\n',
      }),
    })
    // No usable plan yet: the write fails and says to write the plan first.
    assert.equal(blocked.isError, true)
    assert.equal(ws.writeHeldForPlanStart, false)

    const placeholder = await executeTool(ws, {
      id: 'w1',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'plans/1.md',
        content: '# plan\n- [ ] 做出可玩的第一版\n',
      }),
    })
    assert.equal(placeholder.isError, true)

    const planMd = await executeTool(ws, {
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'plans/1.md',
        content: [
          '---',
          'name: 记花销',
          'icon: wallet',
          '---',
          '',
          '## 记一笔 <!-- id:g1 -->',
          '',
          '- [ ] 加一笔 <!-- id:i1 -->',
          '- [ ] 看合计 <!-- id:i2 -->',
          '',
        ].join('\n'),
      }),
    })
    assert.equal(planMd.isError, undefined, planMd.content)
    assert.match(ws.files['plans/1.md'] || '', /加一笔/)
    assert.equal(isEmptyStarterApp(ws.files), true)
    assert.equal(ws.mutatedThisRun, false)
    assert.equal(ws.meta.createPlan?.name, '记花销')
    assert.deepEqual(
      ws.meta.createPlan?.items.map((row) => row.label),
      ['加一笔', '看合计'],
    )

    const stillBlocked = await executeTool(ws, {
      id: 'w3',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<html><body><main id="app">ok</main></body></html>\n',
      }),
    })
    assert.equal(stillBlocked.isError, undefined)
    // Usable plan waiting for start: held, not applied, not an error.
    assert.match(stillBlocked.content, /暂缓/)
    assert.equal(ws.writeHeldForPlanStart, true)
    assert.equal(isEmptyStarterApp(ws.files), true)

    const icon = await executeTool(ws, {
      id: 'i0',
      name: 'set_icon',
      arguments: JSON.stringify({ id: 'wallet' }),
    })
    assert.equal(icon.isError, undefined)
    assert.match(icon.content, /暂缓/)

    ws.meta.createPlan = { ...ws.meta.createPlan!, confirmedAt: 9 }
    await executeTool(ws, {
      id: 'r0',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const written = await executeTool(ws, {
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<html><body><main id="app">ok</main></body></html>\n',
      }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.match(ws.files['index.html'] || '', /ok/)
    assert.notEqual(ws.meta.icon?.id, 'note')
    assert.equal(ws.meta.name, '记花销')

    const stillIcon = await executeTool(ws, {
      id: 'i1',
      name: 'set_icon',
      arguments: JSON.stringify({ id: 'note' }),
    })
    assert.equal(stillIcon.isError, true)
    assert.notEqual(ws.meta.icon?.id, 'note')
  })

  it('does not lock writes on a runnable app with an unconfirmed plan', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html><body><h1>记一笔</h1></body></html>' },
      {
        name: '记花销',
        description: '',
        entry: 'index.html',
        createPlan: {
          goal: '再加一项',
          items: [{ id: 'a', label: '分类', status: 'todo' }],
          revision: 2,
          updatedAt: 2,
        },
      },
    )
    const written = await executeTool(ws, {
      id: 'w0',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'notes.js',
        content: 'const n = 1\n',
      }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['notes.js'], 'const n = 1\n')
  })
})

describe('update_task_brief', () => {
  it('stores and clears task brief on workspace meta', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'update_task_brief',
      arguments: JSON.stringify({ brief: '目标：做待办\n列表\n勾选完成' }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.taskBrief, undefined)
    assert.equal(hasUsableCreatePlan(ws.meta.createPlan), true)
    assert.match(ws.meta.createPlan?.goal || '', /待办|列表/)
    assert.equal(ws.mutatedThisRun, false)
    const clear = await executeTool(ws, {
      id: '2',
      name: 'update_task_brief',
      arguments: JSON.stringify({ brief: '  ' }),
    })
    assert.match(clear.content, /已清除/)
    assert.equal(ws.mutatedThisRun, false)
  })

  it('keeps a usable plan when the brief is a single line', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: '1',
      name: 'update_task_brief',
      arguments: JSON.stringify({ brief: '目标：做待办\n列表\n勾选完成' }),
    })
    const before = (ws.meta.createPlan?.items ?? []).map((row) => row.label)
    assert.ok(before.length >= 2)
    const kept = await executeTool(ws, {
      id: '2',
      name: 'update_task_brief',
      arguments: JSON.stringify({ brief: '改成只做一行说明' }),
    })
    assert.match(kept.content, /已保留当前计划/)
    assert.deepEqual(
      (ws.meta.createPlan?.items ?? []).map((row) => row.label),
      before,
    )
  })

  it('returns English receipts when the workspace locale is English', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
      { locale: 'en' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'update_task_brief',
      arguments: JSON.stringify({
        brief: 'Ship a previewable skeleton\nAdd an entry\nShow the total',
      }),
    })
    assert.match(set.content, /Updated the task brief/)
    assert.doesNotMatch(set.content, /已更新任务计划/)
    const written = await executeTool(ws, {
      id: '2',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'notes.js', content: 'const n = 1\n' }),
    })
    assert.match(written.content, /Wrote notes\.js/)
    assert.match(written.content, /1\|const n = 1/)
    assert.doesNotMatch(written.content, /do not pass chars/)
    assert.doesNotMatch(written.content, /已写入/)
  })
})

describe('set_meta name language', () => {
  const prev = getLocale()
  afterEach(() => setLocaleForTests(prev))

  it('rejects name and description; they belong on the plan', async () => {
    setLocaleForTests('en')
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 'Untitled app', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({ name: '家庭账本' }),
    })
    assert.equal(set.isError, true)
    assert.match(set.content, /update_create_plan/)
    assert.equal(ws.meta.name, 'Untitled app')

    const desc = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ description: '记下花了多少' }),
    })
    assert.equal(desc.isError, true)
    assert.equal(ws.meta.description, '')
  })

  it('still accepts orientation and other non-identity fields', async () => {
    setLocaleForTests('zh-CN')
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: '新应用', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({ preferredOrientation: 'landscape' }),
    })
    assert.equal(set.isError, undefined, set.content)
    assert.equal(ws.meta.preferredOrientation, 'landscape')
  })
})

describe('set_meta preferredOrientation', () => {
  it('sets landscape and clears with null', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({ preferredOrientation: 'landscape' }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.preferredOrientation, 'landscape')
    assert.match(set.content, /preferredOrientation/)
    const clear = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ preferredOrientation: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.preferredOrientation, null)
  })
})

describe('set_meta quickActions', () => {
  it('sets and clears home-list shortcuts', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({
        quickActions: [
          { id: 'New-Note', label: ' 记一笔 ', description: ' 记下一条 ' },
          { id: 'search', label: '查找' },
        ],
      }),
    })
    assert.equal(set.isError, undefined)
    assert.deepEqual(ws.meta.quickActions, [
      { id: 'new-note', label: '记一笔', description: '记下一条' },
      { id: 'search', label: '查找' },
    ])
    const clear = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ quickActions: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.quickActions, null)
  })
})

describe('set_meta packageKey / ports', () => {
  it('sets identity and ports together, and clears them', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({
        packageKey: ' notes.inbox ',
        ports: [
          {
            id: 'material.ready',
            direction: 'output',
            payloadType: 'data',
            mimeType: 'application/vnd.pocket.material+json',
          },
        ],
      }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.packageKey, 'notes.inbox')
    assert.equal(ws.meta.packageVersion, '1.0.0')
    assert.equal(ws.meta.ports?.[0]?.id, 'material.ready')
    const missingKey = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const blocked = await executeTool(missingKey, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({
        ports: [{ id: 'in', direction: 'input', payloadType: 'text' }],
      }),
    })
    assert.equal(blocked.isError, true)
    assert.match(blocked.content, /packageKey/)
    const clear = await executeTool(ws, {
      id: '3',
      name: 'set_meta',
      arguments: JSON.stringify({ ports: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.ports, null)
    const again = await executeTool(ws, {
      id: '4',
      name: 'set_meta',
      arguments: JSON.stringify({
        packageKey: 'notes.inbox',
        ports: [
          {
            id: 'material.ready',
            direction: 'output',
            payloadType: 'data',
            mimeType: 'application/vnd.pocket.material+json',
          },
          { id: 'bad' },
        ],
      }),
    })
    assert.equal(again.isError, true)
    assert.match(again.content, /ports\[1\]/)
    const keyed = await executeTool(ws, {
      id: '5',
      name: 'set_meta',
      arguments: JSON.stringify({
        packageKey: 'notes.inbox',
        ports: [
          {
            id: 'material.ready',
            direction: 'output',
            payloadType: 'data',
            mimeType: 'application/vnd.pocket.material+json',
          },
        ],
      }),
    })
    assert.equal(keyed.isError, undefined)
    const withHandler = createWorkspace(
      {
        'index.html': '<html></html>',
        'ports/fromMaterial.js': 'function handlePort(payload) { return payload }\n',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const stored = await executeTool(withHandler, {
      id: '7',
      name: 'set_meta',
      arguments: JSON.stringify({
        packageKey: 'notes.inbox',
        ports: [
          {
            id: 'in',
            direction: 'input',
            payloadType: 'text',
            handler: 'ports/fromMaterial.js',
            hostNotice: 'none',
          },
        ],
      }),
    })
    assert.equal(stored.isError, undefined)
    assert.equal(withHandler.meta.ports?.[0]?.handler, 'ports/fromMaterial.js')
    assert.equal(withHandler.meta.ports?.[0]?.hostNotice, 'none')
    const missingHandler = await executeTool(withHandler, {
      id: '8',
      name: 'set_meta',
      arguments: JSON.stringify({
        packageKey: 'notes.inbox',
        ports: [
          {
            id: 'in',
            direction: 'input',
            payloadType: 'text',
            handler: 'ports/missing.js',
          },
        ],
      }),
    })
    assert.equal(missingHandler.isError, true)
    assert.match(missingHandler.content, /handler/)
    const clearKey = await executeTool(ws, {
      id: '6',
      name: 'set_meta',
      arguments: JSON.stringify({ packageKey: null }),
    })
    assert.equal(clearKey.isError, undefined)
    assert.equal(ws.meta.packageKey, null)
    assert.equal(ws.meta.ports, null)
  })
})

describe('finish host-bridge gate', () => {
  it('blocks finish when consume is present without set_meta quickActions', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<!doctype html><script src="./main.js"></script>',
        'main.js': 'sepzok.quickAction.consume()\n',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const blocked = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(blocked.isError, true)
    assert.equal(ws.finished, false)
    assert.match(blocked.content, /light-app-action-provide/)
    ws.meta.quickActions = [{ id: 'compose', label: '按描述编曲' }]
    const ok = await executeTool(ws, {
      id: 'f2',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(ok.isError, undefined)
    assert.equal(ws.finished, true)
  })

  it('blocks finish when oneshot chat skips the OpenAI envelope', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<!doctype html><script src="./main.js"></script>',
        'main.js':
          'async function go(){ var raw = await sepzok.ai.chat({messages:[]}); return raw.text }\n',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const blocked = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(blocked.isError, true)
    assert.match(blocked.content, /ai-chat-oneshot/)
  })
})

describe('set_meta homeWidget', () => {
  it('sets and clears dashboard widget meta', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<html></html>',
        'widget.html': '<html></html>',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({
        homeWidget: { entry: 'widget.html', size: 'm' },
      }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.mutatedThisRun, false)
    assert.deepEqual(ws.meta.homeWidget, { entry: 'widget.html', size: 'm' })
    const missing = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({
        homeWidget: { entry: 'missing.html', size: 's' },
      }),
    })
    assert.equal(missing.isError, true)
    const clear = await executeTool(ws, {
      id: '3',
      name: 'set_meta',
      arguments: JSON.stringify({ homeWidget: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.homeWidget, null)
  })
})

describe('set_meta acceptKeyboard', () => {
  it('sets true and clears with null', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({ acceptKeyboard: true }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.acceptKeyboard, true)
    assert.match(set.content, /acceptKeyboard/)
    const clear = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ acceptKeyboard: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.acceptKeyboard, null)
  })
})

describe('set_meta category', () => {
  it('normalizes, remembers, and clears with null', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({ category: '  工具  ' }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.category, '工具')
    assert.match(set.content, /category/)
    const clear = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ category: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.category, null)
  })
})

describe('set_meta themeColor / colorScheme for light apps', () => {
  it('sets and clears status bar theme fields', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const set = await executeTool(ws, {
      id: '1',
      name: 'set_meta',
      arguments: JSON.stringify({
        themeColor: '#0B1220',
        colorScheme: 'dark',
      }),
    })
    assert.equal(set.isError, undefined)
    assert.equal(ws.meta.themeColor, '#0b1220')
    assert.equal(ws.meta.colorScheme, 'dark')
    const clear = await executeTool(ws, {
      id: '2',
      name: 'set_meta',
      arguments: JSON.stringify({ themeColor: null, colorScheme: null }),
    })
    assert.equal(clear.isError, undefined)
    assert.equal(ws.meta.themeColor, null)
    assert.equal(ws.meta.colorScheme, null)
    assert.equal(ws.mutatedThisRun, false)
    const done = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '配色已记下' }),
    })
    assert.equal(done.isError, undefined, done.content)
    assert.equal(ws.finished, true)
  })
})

describe('grepWorkspaceFiles', () => {
  const files = {
    'a.js': 'const foo = 1\nconst bar = 2\nfoo()\n',
    'b.js': 'nope\n',
  }

  it('finds literal matches with context', () => {
    const out = grepWorkspaceFiles(files, 'foo')
    assert.match(out, /共 2 处匹配/)
    assert.match(out, /a\.js:1/)
    assert.match(out, />1\|const foo = 1/)
  })

  it('supports regex when requested', () => {
    const out = grepWorkspaceFiles(files, 'ba+', { regex: true })
    assert.match(out, /a\.js:2/)
  })
})

describe('read_file empty path', () => {
  function emptyApp() {
    return createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
  }

  async function read(ws: ReturnType<typeof emptyApp>, raw: string) {
    return executeTool(ws, { id: 'r', name: 'read_file', arguments: raw })
  }

  it('rejects empty, blank, and missing path without stopping the workspace', async () => {
    const cases = [
      JSON.stringify({ path: '' }),
      JSON.stringify({ path: '   ' }),
      JSON.stringify({}),
      JSON.stringify({ content: '<html></html>' }),
    ]
    for (const raw of cases) {
      const ws = emptyApp()
      const result = await read(ws, raw)
      assert.equal(result.isError, true)
      assert.match(result.content, /空路径|path 不能为空/)
      assert.doesNotMatch(result.content, /非法路径：\s*$/)
      assert.equal(ws.files['index.html'], '<html></html>')
      assert.equal(ws.readPaths.size, 0)
    }
  })

  it('reads index.html from path aliases and a bare string', async () => {
    const payloads = [
      JSON.stringify({ path: 'index.html' }),
      JSON.stringify({ file: 'index.html' }),
      JSON.stringify({ filename: 'index.html' }),
      JSON.stringify({ arguments: { path: 'index.html' } }),
      '"index.html"',
      'index.html',
    ]
    for (const raw of payloads) {
      const ws = emptyApp()
      const result = await read(ws, raw)
      assert.equal(result.isError, undefined, raw)
      assert.match(result.content, /文件 index\.html/)
      assert.ok(ws.readPaths.has('index.html'))
    }
  })
})

describe('write_file success receipt body', () => {
  it('returns numbered html body instead of a char-count receipt', async () => {
    const html = '<!doctype html><title>镜</title><main>ok</main>'
    const ws = createWorkspace({}, { name: 't', description: '', entry: 'index.html' })
    const written = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'index.html', contents: html }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['index.html'], html)
    assert.match(written.content, /已写入 index\.html/)
    assert.match(written.content, /\/\/ 文件 index\.html/)
    assert.match(written.content, /1\|<!doctype html><title>镜<\/title><main>ok<\/main>/)
    assert.doesNotMatch(written.content, /不要传 chars/)
    assert.doesNotMatch(written.content, /字数是回执不是 write_file 参数/)
    assert.doesNotMatch(written.content, /本轮收到键/)
  })

  it('show_diff prints removed and added lines after an edit', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const n = 1\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    ws.readPaths.add('main.js')
    const edited = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_string: 'const n = 1',
        new_string: 'const n = 2',
      }),
    })
    assert.equal(edited.isError, undefined, edited.content)
    const diff = await executeTool(ws, {
      id: 'd',
      name: 'show_diff',
      arguments: '{}',
    })
    assert.match(diff.content, /--- main\.js/)
    assert.match(diff.content, /- const n = 1/)
    assert.match(diff.content, /\+ const n = 2/)
  })

  it('returns numbered js body for a slightly longer file', async () => {
    const js = [
      'function add(a, b) {',
      '  return a + b',
      '}',
      'function ready() {',
      '  document.body.textContent = String(add(1, 2))',
      '}',
      'ready()',
    ].join('\n')
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const written = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'main.js', contents: js }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['main.js'], js)
    assert.match(written.content, /已写入 main\.js/)
    assert.match(written.content, /1\|function add/)
    assert.match(written.content, /7\|ready\(\)/)
    assert.doesNotMatch(written.content, /不要传 chars/)
    assert.doesNotMatch(written.content, /落地 \d+ 字/)
  })

  it('returns the full numbered body when the file is longer than a read_file page', async () => {
    const js = Array.from({ length: 900 }, (_, i) => `const n${i} = ${i}`).join('\n')
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const written = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'big.js', contents: js }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['big.js'], js)
    assert.match(written.content, /已写入 big\.js/)
    assert.match(written.content, /1\|const n0 = 0/)
    assert.match(written.content, /900\|const n899 = 899/)
    assert.doesNotMatch(written.content, /truncated/)
    assert.doesNotMatch(written.content, /read_file path="big\.js"/)
  })

  it('never infers host caps from source: write_file leaves the declaration alone and finish demands set_meta', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const written = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents:
          'sepzok.motion.start()\n(async () => { for await (const d of sepzok.ai.chatStream({ messages: [] })) { out += d } })()\n',
      }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.meta.requestedCapabilities, undefined)
    const blocked = hostBridgeFinishBlockReason({
      files: ws.files,
      requestedCapabilities: ws.meta.requestedCapabilities,
    })
    assert.match(String(blocked), /sepzok-motion/)
    assert.match(String(blocked), /sepzok-llm/)
  })
})

describe('write_file / edit_file path aliases', () => {
  it('writes and edits with file instead of path', async () => {
    const ws = createWorkspace(
      { 'index.html': '<main>old</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const written = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        file: 'notes.js',
        content: 'const n = 1\n',
      }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['notes.js'], 'const n = 1\n')
    assert.match(written.content, /已写入 notes\.js/)
    assert.match(written.content, /1\|const n = 1/)
    assert.doesNotMatch(written.content, /不要传 chars/)

    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ filename: 'index.html' }),
    })
    const edited = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        file: 'index.html',
        old_text: 'old',
        new_text: 'new',
      }),
    })
    assert.equal(edited.isError, undefined, edited.content)
    assert.equal(ws.files['index.html'], '<main>new</main>')
  })

  it('writes contents / text / body and ignores numeric chars', async () => {
    const ws = createWorkspace(
      { 'index.html': '<main>keep</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const byContents = await executeTool(ws, {
      id: 'wc',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'a.js',
        contents: 'const a = 1\n',
      }),
    })
    assert.equal(byContents.isError, undefined, byContents.content)
    assert.equal(ws.files['a.js'], 'const a = 1\n')
    assert.match(byContents.content, /已写入 a\.js/)
    assert.match(byContents.content, /1\|const a = 1/)
    assert.doesNotMatch(byContents.content, /不要传 chars/)
    assert.doesNotMatch(byContents.content, /字数是回执/)
    assert.doesNotMatch(byContents.content, /"chars":/)

    const byText = await executeTool(ws, {
      id: 'wt',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'b.js',
        text: 'const b = 2\n',
      }),
    })
    assert.equal(byText.isError, undefined, byText.content)
    assert.equal(ws.files['b.js'], 'const b = 2\n')

    const byBody = await executeTool(ws, {
      id: 'wb',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'c.js',
        body: 'const c = 3\n',
      }),
    })
    assert.equal(byBody.isError, undefined, byBody.content)
    assert.equal(ws.files['c.js'], 'const c = 3\n')

    const charsOnly = await executeTool(ws, {
      id: 'wchars',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'd.js',
        chars: 12,
      }),
    })
    assert.equal(charsOnly.isError, true)
    assert.match(charsOnly.content, /chars_only/)
    assert.match(charsOnly.content, /contents/)
    assert.match(charsOnly.content, /chars/)
    assert.match(charsOnly.content, /不是空文件/)
    assert.match(charsOnly.content, /执行未再剥 contents/)
    assert.doesNotMatch(charsOnly.content, /缺少参数/)
    assert.equal(ws.files['d.js'], undefined)

    const emptyContents = await executeTool(ws, {
      id: 'wempty',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'empty.js',
        contents: '',
      }),
    })
    assert.equal(emptyContents.isError, true)
    assert.match(emptyContents.content, /empty_contents/)
    assert.match(emptyContents.content, /contents/)
    assert.match(emptyContents.content, /delete_file/)
    assert.match(emptyContents.content, /这不是缺少参数/)
    assert.doesNotMatch(emptyContents.content, /缺少文件正文/)
    assert.equal(ws.files['empty.js'], undefined)

    const byLines = await executeTool(ws, {
      id: 'wlines',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'lines.js',
        contents: ['const a = 1', 'const b = 2'],
      }),
    })
    assert.equal(byLines.isError, undefined, byLines.content)
    assert.equal(ws.files['lines.js'], 'const a = 1\nconst b = 2')

    const objectBody = await executeTool(ws, {
      id: 'wobj',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'obj.js',
        contents: { html: '<p>no</p>' },
      }),
    })
    assert.equal(objectBody.isError, true)
    assert.match(objectBody.content, /必须是文件正文文本/)
    assert.equal(ws.files['obj.js'], undefined)

    const wrapped = await executeTool(ws, {
      id: 'wwrap',
      name: 'write_file',
      arguments: JSON.stringify(
        JSON.stringify({
          path: 'wrap.js',
          contents: 'const w = 1\n',
        }),
      ),
    })
    assert.equal(wrapped.isError, undefined, wrapped.content)
    assert.equal(ws.files['wrap.js'], 'const w = 1\n')

    const mixed = await executeTool(ws, {
      id: 'wmix',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'e.js',
        chars: 12,
        contents: 'const e = 4\n',
      }),
    })
    assert.equal(mixed.isError, undefined, mixed.content)
    assert.equal(ws.files['e.js'], 'const e = 4\n')
    assert.match(mixed.content, /已写入 e\.js/)
  })

  it('names a placeholder app from the plan and does not seed a note icon', async () => {
    const ws = createWorkspace(
      {},
      {
        name: '未命名应用',
        description: '',
        entry: 'index.html',
        createPlan: {
          goal: '歌词数独消',
          name: '歌词数独',
          items: [],
          revision: 1,
          updatedAt: 1,
          confirmedAt: 1,
        },
      },
    )
    const written = await executeTool(ws, {
      id: 'wentry',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        contents: '<!doctype html><title>ok</title>',
      }),
    })
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.meta.name, '歌词数独')
    assert.notEqual(ws.meta.icon?.id, 'note')
  })

  it('edits with old_string / new_string', async () => {
    const ws = createWorkspace(
      { 'index.html': '<main>old</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const edited = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_string: 'old',
        new_string: 'new',
      }),
    })
    assert.equal(edited.isError, undefined, edited.content)
    assert.equal(ws.files['index.html'], '<main>new</main>')

    const deleted = await executeTool(ws, {
      id: 'e-empty',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_string: 'new',
        new_string: '',
      }),
    })
    assert.equal(deleted.isError, undefined, deleted.content)
    assert.equal(ws.files['index.html'], '<main></main>')
  })

  it('rejects edit_file old_chars stubs and omitted history placeholders', async () => {
    const slim = slimFileToolArgumentsForLlm(
      'edit_file',
      JSON.stringify({
        path: 'index.html',
        old_string: 'old',
        new_string: 'new',
      }),
    )
    assert.match(slim, /"_compressed":true/)
    assert.match(slim, /已从对话历史压缩/)
    assert.doesNotMatch(slim, /"old_string"/)
    assert.doesNotMatch(slim, /"new_string"/)
    assert.doesNotMatch(slim, /old_chars/)
    assert.doesNotMatch(slim, /"old"/)

    const writeSlim = slimFileToolArgumentsForLlm(
      'write_file',
      JSON.stringify({ path: 'styles.css', contents: 'body{color:red}' }),
    )
    assert.match(writeSlim, /"_compressed":true/)
    assert.doesNotMatch(writeSlim, /"contents"/)
    assert.doesNotMatch(writeSlim, /color:red/)
    assert.doesNotMatch(writeSlim, /"chars"/)

    const editTool = AGENT_TOOLS.find((row) => row.function.name === 'edit_file')
    const writeTool = AGENT_TOOLS.find((row) => row.function.name === 'write_file')
    assert.match(editTool?.function.description ?? '', /压缩标记/)
    assert.match(writeTool?.function.description ?? '', /压缩标记/)
    assert.match(writeTool?.function.description ?? '', /落地全文/)

    const ws = createWorkspace(
      { 'index.html': '<main>old</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const charsOnly = await executeTool(ws, {
      id: 'e-chars',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_chars: 3,
        new_chars: 3,
      }),
    })
    assert.equal(charsOnly.isError, true)
    assert.match(charsOnly.content, /old_string/)
    assert.match(charsOnly.content, /old_chars/)
    assert.match(charsOnly.content, /rejectKind=chars_only/)
    assert.doesNotMatch(charsOnly.content, /write_file/)
    assert.doesNotMatch(charsOnly.content, /必须带 contents/)
    assert.equal(ws.files['index.html'], '<main>old</main>')

    const pathOnly = await executeTool(ws, {
      id: 'e-path',
      name: 'edit_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    assert.equal(pathOnly.isError, true)
    assert.match(pathOnly.content, /old_string/)
    assert.match(pathOnly.content, /rejectKind=missing_pair/)
    assert.doesNotMatch(pathOnly.content, /write_file/)
    assert.doesNotMatch(pathOnly.content, /必须带 contents/)
    assert.equal(ws.files['index.html'], '<main>old</main>')

    const omitted = await executeTool(ws, {
      id: 'e-omit',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_string: omittedFileToolStub(3),
        new_string: omittedFileToolStub(3),
      }),
    })
    assert.equal(omitted.isError, true)
    assert.match(omitted.content, /历史压缩/)
    assert.equal(ws.files['index.html'], '<main>old</main>')

    const copiedNote = await executeTool(ws, {
      id: 'e-note',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_string: FILE_TOOL_COMPRESSED_NOTE,
        new_string: FILE_TOOL_COMPRESSED_NOTE,
      }),
    })
    assert.equal(copiedNote.isError, true)
    assert.match(copiedNote.content, /历史压缩/)
    assert.equal(ws.files['index.html'], '<main>old</main>')
  })

  it('rejects write_file over the workspace size budget', async () => {
    const ws = createWorkspace(
      { 'index.html': '<main>keep</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const tooBig = `const n = 1\n${'x'.repeat(512_001)}`
    const written = await executeTool(ws, {
      id: 'w-big',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'notes.js',
        content: tooBig,
      }),
    })
    assert.equal(written.isError, true)
    assert.match(written.content, /太大/)
    assert.equal(ws.files['notes.js'], undefined)
    assert.equal(ws.files['index.html'], '<main>keep</main>')
  })

  it('rejects write_file when an inlined data URL is too large', async () => {
    const ws = createWorkspace(
      { 'index.html': '<main>keep</main>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const dataUrl = `data:image/png;base64,${'A'.repeat(200_050)}`
    const html = `<!doctype html><img src="${dataUrl}">`
    const written = await executeTool(ws, {
      id: 'w-url',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'page.html',
        content: html,
      }),
    })
    assert.equal(written.isError, true)
    assert.match(written.content, /data URL/)
    assert.equal(ws.files['page.html'], undefined)
    assert.equal(ws.files['index.html'], '<main>keep</main>')
  })
})

describe('grep_file pattern alias', () => {
  it('searches with pattern and a path alias', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<title>悦色</title>',
        'main.js': 'const x = 1\n',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'g',
      name: 'grep_file',
      arguments: JSON.stringify({ pattern: '悦色', file: 'index.html' }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.match(result.content, /index\.html:1/)
    assert.doesNotMatch(result.content, /main\.js/)
  })
})

describe('read-before-edit / overwrite', () => {
  it('rejects edit_file before read', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const hello = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_text: 'hello',
        new_text: 'hi',
      }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /须先 read_file/)
  })

  it('allows edit after read', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const hello = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'main.js' }),
    })
    const result = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_text: 'hello',
        new_text: 'hi',
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.files['main.js'], 'const hi = 1;\n')
  })

  it('rejects overwrite without read; allows create', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const old = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const overwrite = await executeTool(ws, {
      id: 'w1',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        content: 'const neu = 2;\n',
      }),
    })
    assert.equal(overwrite.isError, true)

    const create = await executeTool(ws, {
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'extra.js',
        content: 'const x = 1;\n',
      }),
    })
    assert.equal(create.isError, undefined)
    assert.equal(ws.files['extra.js'], 'const x = 1;\n')
  })

  it('lets slim packs overwrite prefab starter files without read', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { EMPTY_STARTER_CSS } = await import('../studio/emptyStarter.ts')
    const starter = createEmptyApp('测试应用').files
    assert.equal(starter['styles.css'], EMPTY_STARTER_CSS)

    for (const packId of ['official.suite', 'official.standalone', 'official.minicpm2b']) {
      const ws = createWorkspace(
        { ...starter },
        { name: 't', description: '', entry: 'index.html' },
        { harnessPackId: packId },
      )
      const html = await executeTool(ws, {
        id: 'w-html',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'index.html',
          content:
            '<!doctype html><html><body><main id="app"><h1>倒数</h1></main><style>h1{margin:0}</style><script>void 0</script></body></html>',
        }),
      })
      assert.equal(html.isError, undefined, `${packId} index.html ${html.content}`)
      const css = await executeTool(ws, {
        id: 'w-css',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'styles.css',
          content: ':root { --primary: #4caf50; }\n',
        }),
      })
      assert.equal(css.isError, undefined, `${packId} styles.css ${css.content}`)
      const js = await executeTool(ws, {
        id: 'w-js',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'main.js',
          content: 'function startCountdown() {}\n',
        }),
      })
      assert.equal(js.isError, undefined, `${packId} main.js ${js.content}`)
    }
  })

  it('still requires read after slim packs replace the starter file', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><html><body><h1>倒数</h1></body></html>' },
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.suite' },
    )
    const overwrite = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<!doctype html><html><body><h1>二</h1></body></html>',
      }),
    })
    assert.equal(overwrite.isError, true)
    assert.match(overwrite.content, /修改前须先 read_file/)
  })

  it('lets official.app replace prefab starter files without a prior read', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const ws = createWorkspace(
      { ...createEmptyApp('测试应用').files },
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.app' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      confirmedAt: 9,
      revision: 1,
      updatedAt: 1,
    }
    const overwrite = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<!doctype html><html><body><main id="app"><h1>倒数</h1></main></body></html>',
      }),
    })
    assert.equal(overwrite.isError, undefined, overwrite.content)
    assert.match(ws.files['index.html'], /倒数/)
  })

  it('still requires read before overwriting a real official.app page', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><html><body><h1>倒数</h1></body></html>' },
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.app' },
    )
    const overwrite = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'index.html',
        content: '<!doctype html><html><body><h1>二</h1></body></html>',
      }),
    })
    assert.equal(overwrite.isError, true)
    assert.match(overwrite.content, /修改前须先 read_file/)
  })

  it('rejects edit_file on blank starter and steers to write_file', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const files = { ...createEmptyApp('测试应用').files }
    const ws = createWorkspace(
      files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.suite' },
    )
    const editedHtml = await executeTool(ws, {
      id: 'e1',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'index.html',
        old_text: '测试应用',
        new_text: '倒数',
      }),
    })
    assert.equal(editedHtml.isError, true)
    assert.match(editedHtml.content, /write_file/)
    assert.match(editedHtml.content, /空白起始/)

    ws.readPaths.add('main.js')
    const editedJs = await executeTool(ws, {
      id: 'e2',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_string: "const el = document.getElementById('app');",
        new_string: 'function boot() {}',
      }),
    })
    assert.equal(editedJs.isError, true)
    assert.match(editedJs.content, /write_file/)
    assert.match(editedJs.content, /空白起始/)
    assert.equal(ws.files['main.js'], files['main.js'])
  })

  it('writes truncated partial content then appends the rest', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const partial = await executeTool(
      ws,
      {
        id: 'p',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'main.js',
          content: 'function go() {\n  const x = 1;\n',
        }),
      },
      { partialWrite: true },
    )
    assert.equal(partial.isError, undefined)
    assert.match(partial.content, /部分内容/)
    assert.equal(ws.files['main.js'], 'function go() {\n  const x = 1;\n')
    assert.equal(ws.needsTruncatedAppend.has('main.js'), true)

    const rewrite = await executeTool(ws, {
      id: 'r',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        content: 'function go() { return 1 }\n',
      }),
    })
    assert.equal(rewrite.isError, true)
    assert.match(rewrite.content, /append=true/)
    assert.equal(ws.files['main.js'], 'function go() {\n  const x = 1;\n')

    const append = await executeTool(ws, {
      id: 'a',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        content: '  return x;\n}\n',
        append: true,
      }),
    })
    assert.equal(append.isError, undefined)
    assert.match(append.content, /已追加/)
    assert.equal(
      ws.files['main.js'],
      'function go() {\n  const x = 1;\n  return x;\n}\n',
    )
    assert.equal(ws.needsTruncatedAppend.has('main.js'), false)
  })

  it('keeps incomplete append and reports syntax still open', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(
      ws,
      {
        id: 'p',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'main.js',
          content: 'function go() {\n',
        }),
      },
      { partialWrite: true },
    )
    const append = await executeTool(ws, {
      id: 'a',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        content: '  const x = 1;\n',
        append: true,
      }),
    })
    assert.equal(append.isError, undefined)
    assert.match(append.content, /语法尚未通过/)
    assert.equal(ws.files['main.js'], 'function go() {\n  const x = 1;\n')
    assert.equal(ws.needsTruncatedAppend.has('main.js'), true)
  })

  it('ignores model-supplied partial and still gates syntax / overwrite', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const old = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const overwrite = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        content: 'const neu = 2;\n',
        partial: true,
      }),
    })
    assert.equal(overwrite.isError, true)
    assert.match(overwrite.content, /read_file/)
    assert.equal(ws.files['main.js'], 'const old = 1;\n')

    const invalid = await executeTool(ws, {
      id: 'b',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'broken.js',
        content: 'const x = ;\n',
        partial: true,
      }),
    })
    assert.equal(invalid.isError, true)
    assert.match(invalid.content, /语法错误/)
    assert.equal(ws.files['broken.js'], undefined)
  })

  it('refuses a truncated write_file JSON that would overwrite an existing file', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const old = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'p',
      name: 'write_file',
      arguments: '{"path":"main.js","contents":"/* === 音律方块 — 界面与玩法主控',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /原文已保留/)
    assert.doesNotMatch(result.content, /missing_contents/)
    assert.equal(ws.files['main.js'], 'const old = 1;\n')
  })

  it('lands a truncated write_file prefix when the file is new', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'p',
      name: 'write_file',
      arguments: '{"path":"song.js","content":"function go() {\\n  const x = 1;\\n',
    })
    assert.equal(result.isError, undefined)
    assert.match(result.content, /部分内容/)
    assert.equal(ws.files['song.js'], 'function go() {\n  const x = 1;\n')
  })

  it('does not treat a closed path-only write as a truncated prefix', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const old = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'p',
      name: 'write_file',
      arguments: '{"path":"main.js"}',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /missing_contents/)
    assert.doesNotMatch(result.content, /原文已保留/)
    assert.equal(ws.files['main.js'], 'const old = 1;\n')
  })

  it('refuses truncated overwrite of an existing file', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const old = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(
      ws,
      {
        id: 'p',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'main.js',
          content: 'function go() {\n',
        }),
      },
      { partialWrite: true },
    )
    assert.equal(result.isError, true)
    assert.match(result.content, /原文已保留/)
    assert.equal(ws.files['main.js'], 'const old = 1;\n')
  })

  it('replace_all replaces every match', async () => {
    const ws = createWorkspace(
      {
        'main.js': 'const xx = 1;\nconst yy = xx;\nvoid xx;\n',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'main.js' }),
    })
    const result = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_text: 'xx',
        new_text: 'zz',
        replace_all: true,
      }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.files['main.js'], 'const zz = 1;\nconst yy = zz;\nvoid zz;\n')
    assert.match(result.content, /3 处替换/)
  })
})

describe('empty create persist writes', () => {
  const layoutHtml = '<!doctype html><title>记花销</title><main>还没有记录</main>'
  const emptyMeta = {
    name: '记花销',
    description: '',
    entry: 'index.html',
  }

  it('writes persist files in the same round as the empty create', async () => {
    const ws = createWorkspace({ 'index.html': layoutHtml }, emptyMeta)
    const persist = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents: 'localStorage.setItem("k", "1")\n',
      }),
    })
    assert.equal(persist.isError, undefined, persist.content)
    assert.equal(ws.files['main.js'], 'localStorage.setItem("k", "1")\n')
    assert.match(persist.content, /已写入 main\.js/)
    assert.match(persist.content, /1\|localStorage\.setItem/)
    assert.doesNotMatch(persist.content, /版面未确认/)
    assert.doesNotMatch(persist.content, /不要传 chars/)

    const store = await executeTool(ws, {
      id: 's',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'store.js',
        contents: 'var n = 1\n',
      }),
    })
    assert.equal(store.isError, undefined, store.content)
    assert.equal(ws.files['store.js'], 'var n = 1\n')
  })

  it('does not expose confirm_layout', async () => {
    const ws = createWorkspace({ 'index.html': layoutHtml }, emptyMeta)
    const denied = await executeTool(ws, {
      id: 'c0',
      name: 'confirm_layout',
      arguments: '{}',
    })
    assert.equal(denied.isError, true)
    assert.match(denied.content, /未知工具/)
    assert.doesNotMatch(denied.content, /版面未在确认阶段|【版面可以】/)
  })
})

describe('resolveSuggestIdeaOpts', () => {
  it('keeps category draft, exclude titles, and pref hints', async () => {
    const { resolveSuggestIdeaOpts } = await import('./tools/execute/createImTools.ts')
    const resolved = resolveSuggestIdeaOpts(
      {
        categoryId: 'finance',
        topicId: 'ledger',
        excludeTitles: ['记花销', ''],
        excludeGoals: ['记下每一笔花销', ''],
        freshnessPriorCount: 0,
        historyNotes: ['只要提醒', ''],
        prefHints: '轻松一点',
      },
      '出个点子',
    )
    assert.equal(resolved.categoryId, 'finance')
    assert.equal(resolved.topicId, 'ledger')
    assert.deepEqual(resolved.excludeTitles, ['记花销'])
    assert.deepEqual(resolved.excludeGoals, ['记下每一笔花销'])
    assert.equal(resolved.freshnessPriorCount, 0)
    assert.deepEqual(resolved.historyNotes, ['只要提醒'])
    assert.equal(resolved.prefHints, '轻松一点')
    assert.equal(resolved.opinion, '出个点子')
    assert.equal(resolved.customTopic, null)
  })

  it('passes multi-select pools and extra notes without custom topics', async () => {
    const { resolveSuggestIdeaOpts } = await import('./tools/execute/createImTools.ts')
    const resolved = resolveSuggestIdeaOpts(
      {
        categoryId: 'finance',
        topicId: 'ledger',
        categoryIds: ['finance', 'life'],
        topicIds: ['ledger'],
        capabilityIds: ['ocr', 'speech_recognize', 'speechAsrFacade'],
        ideaNotes: '只要提醒',
      },
      '',
    )
    assert.deepEqual(resolved.categoryIds, ['finance', 'life'])
    assert.deepEqual(resolved.topicIds, ['ledger'])
    assert.deepEqual(resolved.capabilityIds, ['ocr', 'speech_recognize'])
    assert.equal(resolved.opinion, '只要提醒')
    assert.equal(resolved.customTopic, null)
  })
})

describe('idea discuss tools', () => {
  it('updates the card and keeps writes blocked until the plan is confirmed', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { createImResult } = await import('../studio/createImTurns.ts')
    const files = createEmptyApp('测试应用').files
    const idea = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    const ws = createWorkspace(files, {
      name: 't',
      description: '',
      entry: 'index.html',
      createPlan: {
        goal: '喝水提醒',
        items: [{ id: 'first', label: '做出可玩的第一版', status: 'todo' }],
        revision: 1,
        updatedAt: 1,
      },
    })
    ws.ideaDiscussActive = true
    const blocked = await executeTool(
      ws,
      {
        id: 'w0',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'notes.js',
          content: 'const n = 1\n',
        }),
      },
      { transcript: [idea] },
    )
    assert.equal(blocked.isError, true)
    assert.match(blocked.content, /update_create_plan/)
    assert.match(blocked.content, /要做的需求|making request/)
    assert.equal(ws.files['notes.js'], undefined)

    const missing = await executeTool(ws, {
      id: 'u0',
      name: 'update_idea',
      arguments: '{}',
    })
    assert.equal(missing.isError, true)
    assert.match(missing.content, /title/)

    const updated = await executeTool(ws, {
      id: 'u1',
      name: 'update_idea',
      arguments: JSON.stringify({ title: '喝水倒计时', goal: '到点提醒并倒数' }),
    })
    assert.equal(updated.isError, undefined)
    assert.match(updated.content, /喝水倒计时/)
    assert.match(updated.content, /到点提醒并倒数/)

    const adopted = await executeTool(ws, {
      id: 'a1',
      name: 'adopt_idea',
      arguments: '{}',
    })
    assert.equal(adopted.isError, undefined)
    assert.match(adopted.content, /"adopted":true/)
    assert.equal(ws.ideaDiscussAdopted, true)
    assert.equal(ws.ideaDiscussActive, false)
    assert.match(adopted.content, /update_create_plan|wait/)

    const stillBlocked = await executeTool(
      ws,
      {
        id: 'w1',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'notes.js',
          content: 'const n = 1\n',
        }),
      },
      { transcript: [idea] },
    )
    assert.equal(stillBlocked.isError, true)
    assert.match(stillBlocked.content, /确定|Confirm|update_create_plan/)
    assert.equal(ws.files['notes.js'], undefined)

    ws.meta.createPlan = {
      goal: '喝水提醒',
      items: [
        { id: 'first', label: '到点提醒', status: 'todo' },
        { id: 'second', label: '记下喝过', status: 'todo' },
      ],
      revision: 1,
      updatedAt: 1,
      confirmedAt: 9,
    }
    const written = await executeTool(
      ws,
      {
        id: 'w2',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'notes.js',
          content: 'const n = 1\n',
        }),
      },
      { transcript: [idea] },
    )
    assert.equal(written.isError, undefined, written.content)
    assert.equal(ws.files['notes.js'], 'const n = 1\n')
  })

  it('blocks writes from an unadopted idea transcript without the loop flag', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { createImResult } = await import('../studio/createImTurns.ts')
    const idea = createImResult('idea', '喝水提醒\n每两小时提醒喝水')
    const ws = createWorkspace(createEmptyApp('测试应用').files, {
      name: 't',
      description: '',
      entry: 'index.html',
    })
    const blocked = await executeTool(
      ws,
      {
        id: 'w0',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'notes.js',
          content: 'const n = 1\n',
        }),
      },
      { transcript: [idea] },
    )
    assert.equal(blocked.isError, true)
    assert.match(blocked.content, /update_create_plan/)
  })

  it('rejects suggest_idea once a usable plan exists', async () => {
    const prev = getLocale()
    setLocaleForTests('zh-CN')
    try {
      const plan = applyCreatePlanUpdate(
        null,
        createPlanPatchFromToolArgs({ plan: ['到点提醒', '倒数'] }),
      )
      assert.equal(hasUsableCreatePlan(plan), true)
      const ws = createWorkspace(
        { 'index.html': '<html></html>' },
        {
          name: 't',
          description: '',
          entry: 'index.html',
          createPlan: plan,
        },
      )
      const result = await executeTool(ws, {
        id: 's1',
        name: 'suggest_idea',
        arguments: '{}',
      })
      assert.equal(result.isError, true)
      assert.match(result.content, /已经有计划/)
      assert.match(result.content, /不要 suggest_idea/)
    } finally {
      setLocaleForTests(prev)
    }
  })
})

describe('syntax gate on write/edit', () => {
  it('rejects invalid js write without mutating files', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'broken.js',
        content: 'const x = ;\n',
      }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /语法错误/)
    assert.equal(ws.files['broken.js'], undefined)
    assert.equal(ws.mutatedThisRun, false)
  })

  it('rejects edit that introduces syntax error', async () => {
    const ws = createWorkspace(
      { 'main.js': 'const x = 1;\n' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'main.js' }),
    })
    const result = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'main.js',
        old_text: 'const x = 1;',
        new_text: 'const x = ;',
      }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /语法错误/)
    assert.equal(ws.files['main.js'], 'const x = 1;\n')
  })

  it('rejects importmap / ESM three write without mutating files', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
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
        contents:
          '<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.js" } }</script>' +
          '<script type="module" src="./main.js"></script>',
      }),
    })
    assert.equal(html.isError, true)
    assert.match(html.content, /lib\/three\.min\.js/)
    assert.equal(ws.files['index.html'], '<!doctype html><title>t</title>')

    const js = await executeTool(ws, {
      id: 'j',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'main.js',
        contents: "import * as THREE from 'three'\n",
      }),
    })
    assert.equal(js.isError, true)
    assert.match(js.content, /about:srcdoc/)
    assert.equal(ws.files['main.js'], undefined)
  })

  it('rejects HTML that drops ids still referenced by JS and tests', async () => {
    const ws = createWorkspace(
      {
        'index.html':
          '<button id="btnPlay">播放</button><div id="ideaStrip"></div>',
        'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
        'tests/ui.js': "await page.click('#ideaStrip')\n",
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

  it('allows dropping an HTML id after JS and tests drop the reference', async () => {
    const ws = createWorkspace(
      {
        'index.html':
          '<button id="btnPlay">播放</button><div id="ideaStrip"></div>',
        'main.js': "byId('ideaStrip').onclick = open\nbyId('btnPlay').onclick = play\n",
        'tests/ui.js': "await page.click('#ideaStrip')\n",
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
})

describe('finish preview gate', () => {
  it('finishGatesAllow needs preview after writes; open items block execFinish', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    assert.equal(finishGatesAllow(ws), true)
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    assert.equal(finishGatesAllow(ws), false)
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'a', label: '按月翻页', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    assert.equal(finishGatesAllow(ws), false)
    ws.lastPreviewCheckOk = true
    assert.equal(finishGatesAllow(ws), false)
    const blocked = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(blocked.isError, true)
    assert.equal(ws.finished, false)
    assert.match(blocked.content, /还没勾/)
    ws.meta.createPlan = {
      ...ws.meta.createPlan,
      items: [
        {
          id: 'a',
          label: '按月翻页',
          status: 'dropped',
          skipReason: '本版不做',
        },
        { id: 'b', label: '看合计', status: 'done' },
      ],
    }
    assert.equal(finishGatesAllow(ws), true)
    const finished = await executeTool(ws, {
      id: 'f2',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(finished.isError, undefined, finished.content)
    assert.equal(ws.finished, true)
  })

  it('merges completed plan items into the app spec on finish', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>', 'ok.js': 'const n = 1;\n' },
      { name: '负压气球', description: '', entry: 'index.html' },
    )
    ws.mutatedThisRun = true
    ws.lastPreviewCheckOk = true
    ws.meta.createPlan = {
      goal: '按住上浮',
      name: '负压气球',
      icon: { kind: 'catalog', id: 'wind', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'a', label: '按住屏幕上浮', status: 'done' },
        { id: 'b', label: '松手下落', status: 'done' },
      ],
      previewStatus: 'done',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    const finished = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(finished.isError, undefined, finished.content)
    assert.equal(ws.meta.appSpec, undefined)
    assert.match(ws.files['plans/1.md'] || '', /按住屏幕上浮/)
    assert.doesNotMatch(ws.files['plan.md'] || '', /按住屏幕上浮/)
  })

  it('blocks finish when the catalog icon has no paint colors', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>', 'ok.js': 'const n = 1;\n' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.mutatedThisRun = true
    ws.lastPreviewCheckOk = true
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet' },
      items: [
        { id: 'a', label: '加一笔', status: 'done' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
      previewStatus: 'done',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    assert.equal(finishGatesAllow(ws), false)
    const blocked = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(blocked.isError, true, blocked.content)
    assert.match(blocked.content, /还没勾/)
    assert.match(blocked.content, /图标/)
    ws.meta.createPlan = {
      ...ws.meta.createPlan,
      icon: {
        kind: 'catalog',
        id: 'wallet',
      color: '#f0f5f2',
      background: '#0f766e',
      },
    }
    assert.equal(finishGatesAllow(ws), true)
    const finished = await executeTool(ws, {
      id: 'f2',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(finished.isError, undefined, finished.content)
    assert.equal(ws.finished, true)
  })

  it('rejects MiniCPM finish on the empty starter', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.standalone', requireTests: 'never' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已完成' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /空白起始页/)
    assert.equal(ws.finished, false)
  })

  it('rejects voxel finish on the empty starter world', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: '岛', description: '', entry: 'index.html' },
      { harnessPackId: 'official.voxel', requireTests: 'never' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '宫殿小岛搭好了' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /空白起始世界/)
    assert.equal(ws.finished, false)

    ws.files['voxel.json'] = '{"format":"pvox"}'
    const markerOnly = await executeTool(ws, {
      id: 'f2',
      name: 'finish',
      arguments: JSON.stringify({ summary: '只有标记' }),
    })
    assert.equal(markerOnly.isError, true)
    assert.match(markerOnly.content, /空白起始世界/)
    assert.equal(ws.finished, false)

    const hudOnly = await executeTool(ws, {
      id: 'w-hud',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'hud.js',
        contents:
          'document.body.innerHTML = "<p class=\\"wz-panel\\">落叶</p>";\n',
      }),
    })
    assert.equal(hudOnly.isError, undefined)
    const hudFinish = await executeTool(ws, {
      id: 'f-hud',
      name: 'finish',
      arguments: JSON.stringify({ summary: '只有 HUD' }),
    })
    assert.equal(hudFinish.isError, true)
    assert.match(hudFinish.content, /空白起始世界/)
    assert.equal(ws.finished, false)

    const plan = seedCreatePlan({ text: '宫殿小岛，能走上去看风景' })
    assert.ok(plan)
    ws.meta.createPlan = plan
    const wrote = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'island.js',
        contents:
          '(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({ kind: "tree", style: "oak", origin: [0, 0, 0] }); await world.lookAt({ origin: { x: 0, y: 6, z: 0 } }); })();\n',
      }),
    })
    assert.equal(wrote.isError, undefined)
    assert.equal(ws.mutatedThisRun, true)
    ws.meta.requestedCapabilities = [
      { connectionId: 'sepzok-voxel', capabilities: ['world'] },
    ]
    const noIcon = await executeTool(ws, {
      id: 'f-icon',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已搭岛' }),
    })
    assert.equal(noIcon.isError, true)
    assert.match(noIcon.content, /还没勾：图标/)
    assert.equal(ws.finished, false)
    ws.meta.createPlan = {
      ...ws.meta.createPlan!,
      icon: {
        kind: 'catalog',
        id: 'home',
      color: '#f0f5f2',
      background: '#0f766e',
      },
    }
    const ok = await executeTool(ws, {
      id: 'f3',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已搭岛' }),
    })
    assert.equal(ok.isError, undefined, ok.content)
    assert.equal(ws.finished, true)
  })

  it('allows Q&A finish on an empty starter for the light-app pack', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.app', requireTests: 'never' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '仅说明' }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.finished, true)
  })

  it('rejects official.app finish on an empty starter once making has started', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.app', requireTests: 'never' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      items: [],
      revision: 1,
      updatedAt: 1,
      executeRequestedAt: 9,
    }
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已更新计划' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /空白起始页/)
    assert.equal(ws.finished, false)
  })

  it('rejects finish on an unconfirmed empty-starter create plan', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const { seedCreatePlan, applyCreatePlanUpdate, createPlanPatchFromToolArgs } =
      await import('../studio/createPlan.ts')
    const app = createEmptyApp('未命名应用')
    const plan = applyCreatePlanUpdate(
      seedCreatePlan({ text: '记花销，能加一笔和看合计' }),
      createPlanPatchFromToolArgs({ plan: ['加一笔', '看合计'] }),
    )
    const ws = createWorkspace(
      app.files,
      {
        name: '未命名应用',
        description: '',
        entry: 'index.html',
        createPlan: plan ?? undefined,
      },
      { harnessPackId: 'official.app', requireTests: 'never' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已更新计划' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /要做的需求/)
    assert.equal(ws.finished, false)
  })

  it('rejects MiniCPM finish when HTML links leftover starter CSS or JS', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      {
        ...app.files,
        'index.html':
          '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head><body><h1>倒数</h1><script src="./main.js"></script></body></html>',
      },
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.standalone', requireTests: 'never' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '已完成' }),
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /\.\/styles\.css/)
    assert.equal(ws.finished, false)
  })

  it('allows MiniCPM write_file that links sibling CSS or JS', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.standalone', requireTests: 'never' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const html =
      '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head><body><main id="app"><h1>倒数</h1></main><script src="./main.js"></script></body></html>'
    const result = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'index.html', contents: html }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.equal(ws.files['index.html'], html)
  })

  it('allows suite write_file that links sibling CSS', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.suite', requireTests: 'never' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const html =
      '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head><body><main id="app"><h1>记一笔</h1></main><script src="./main.js"></script></body></html>'
    const result = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'index.html', contents: html }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.equal(ws.files['index.html'], html)
  })

  it('allows light-app write_file that links sibling CSS', async () => {
    const { createEmptyApp } = await import('../db.ts')
    const app = createEmptyApp('未命名应用')
    const ws = createWorkspace(
      app.files,
      { name: 't', description: '', entry: 'index.html' },
      { harnessPackId: 'official.app', requireTests: 'never' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      items: [
        { id: 'a', label: '加一笔', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      confirmedAt: 9,
      revision: 1,
      updatedAt: 1,
    }
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'index.html' }),
    })
    const html =
      '<!doctype html><html><head><link rel="stylesheet" href="./styles.css" /></head><body><main id="app"><h1>记一笔</h1><form><button type="submit">加上</button></form></main><script src="./main.js"></script></body></html>'
    const result = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'index.html', contents: html }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.equal(ws.files['index.html'], html)
  })

  it('allows finish without mutation (Q&A)', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: '仅说明' }),
    })
    assert.equal(result.isError, undefined)
    assert.equal(ws.finished, true)
  })

  it('finish succeeds with only the name unticked and does not list 名称', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'a', label: '按月翻页', status: 'done' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'ok.js', content: 'const n = 1;\n' }),
    })
    ws.lastPreviewCheckOk = true
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.equal(ws.finished, true)
    assert.doesNotMatch(result.content, /还没勾/)
    assert.doesNotMatch(result.content, /名称/)
  })

  it('finish rejected with icon and name both unticked lists 图标 but not 名称', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '',
      items: [
        { id: 'a', label: '按月翻页', status: 'done' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({ path: 'ok.js', content: 'const n = 1;\n' }),
    })
    ws.lastPreviewCheckOk = true
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(result.isError, true, result.content)
    assert.equal(ws.finished, false)
    assert.match(result.content, /图标/)
    assert.doesNotMatch(result.content, /名称/)
  })

  it('blocks finish after mutation while plan items are still open', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'a', label: '按月翻页', status: 'todo' },
        { id: 'b', label: '看合计', status: 'todo' },
      ],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    assert.equal(ws.mutatedThisRun, true)
    ws.lastPreviewCheckOk = true
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(result.isError, true, result.content)
    assert.equal(ws.finished, false)
    assert.match(result.content, /还没勾/)
    assert.match(result.content, /按月翻页/)
    assert.match(result.content, /打勾：update_create_plan/)
    assert.match(result.content, /"id":"a"/)
  })

  it('rejects skipped items without skipReason', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [{ id: 'a', label: '按月翻页', status: 'todo' }],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    const skipped = await executeTool(ws, {
      id: 'p',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [{ id: 'a', status: 'dropped' }],
      }),
    })
    assert.equal(skipped.isError, true, skipped.content)
    assert.match(skipped.content, /skipReason/)
    assert.equal(ws.meta.createPlan?.items[0]?.status, 'todo')
  })

  it('allows finish after mutation when remaining items are skipped', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [{ id: 'a', label: '按月翻页', status: 'todo' }],
      previewStatus: 'todo',
      edition: 1,
      revision: 1,
      updatedAt: 1,
    }
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    await executeTool(ws, {
      id: 'p',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [{ id: 'a', status: 'dropped', skipReason: '本版不做' }],
        previewStatus: 'dropped',
      }),
    })
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.equal(ws.finished, true)
    assert.ok(ws.meta.createPlan?.editionSealedAt)
    assert.equal(ws.meta.createPlan?.edition, 1)
  })

  it('opens edition 2 after a sealed delivery when items change', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [{ id: 'a', label: '按月翻页', status: 'dropped' }],
      previewStatus: 'dropped',
      edition: 1,
      editionSealedAt: 9,
      revision: 2,
      updatedAt: 1,
    }
    const next = await executeTool(ws, {
      id: 'p',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: ['按周统计', '导出月报'] }),
    })
    assert.equal(next.isError, undefined, next.content)
    assert.equal(ws.meta.createPlan?.edition, 2)
    assert.equal(ws.meta.createPlan?.editionSealedAt, undefined)
    assert.equal(ws.meta.createPlan?.previewStatus, 'todo')
    assert.match(ws.meta.createPlan?.items.map((row) => row.label).join(',') || '', /按周统计/)
    assert.match(ws.files['plans/2.md'] || '', /按周统计/)
    assert.match(ws.files['plans/2.md'] || '', /导出月报/)
    assert.match(ws.files['plans/2.md'] || '', /^## /m)
    assert.doesNotMatch(ws.files['plans/2.md'] || '', /^name:/m)
    assert.doesNotMatch(ws.files['plans/2.md'] || '', /^icon:/m)
    assert.doesNotMatch(ws.files['plans/2.md'] || '', /^description:/m)
    assert.match(ws.files['plans/1.md'] || '', /按月翻页/)
    assert.equal(ws.meta.createPlan?.name, '记花销')
    assert.doesNotMatch(
      ws.meta.createPlan?.items.map((row) => row.label).join(',') || '',
      /按月翻页/,
    )
    await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    const open = await executeTool(ws, {
      id: 'f0',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(open.isError, true, open.content)
    assert.match(open.content, /按周统计/)
    await executeTool(ws, {
      id: 'p2',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [
          { label: '按周统计', status: 'done' },
          { label: '导出月报', status: 'done' },
        ],
      }),
    })
    const blocked = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({ summary: 'done' }),
    })
    assert.equal(blocked.isError, undefined, blocked.content)
    assert.equal(ws.finished, true)
    assert.doesNotMatch(blocked.content, /按月翻页/)
  })

  it('snapshots the sealed edition when the next run mutates app files', async () => {
    const ws = createWorkspace(
      { 'index.html': '<!doctype html><title>t</title>' },
      { name: '记花销', description: '', entry: 'index.html' },
    )
    ws.meta.createPlan = {
      goal: '记花销',
      name: '记花销',
      icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
      items: [
        { id: 'a', label: '加一笔', status: 'done' },
        { id: 'b', label: '看合计', status: 'done' },
      ],
      previewStatus: 'done',
      edition: 1,
      editionSealedAt: 9,
      revision: 2,
      updatedAt: 1,
    }
    const held = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    assert.equal(held.isError, undefined, held.content)
    assert.match(held.content, /完整清单|complete checklist/i)
    assert.equal(ws.writeHeldForPlanStart, true)
    assert.equal(ws.meta.createPlan?.edition, 2)
    assert.equal(ws.meta.createPlan?.editionRewritePending, true)
    for (const path of ['./tests/ui.js', '/tests/ui.js', './ok.js', '/style.css', '../bad', '']) {
      const deferred = await executeTool(ws, {
        id: 'hold-' + path, name: 'write_file',
        arguments: JSON.stringify({ path, contents: 'body {}' }),
      })
      if (!path || path === '../bad') assert.equal(deferred.isError, true)
    }
    for (const name of ['delete_file', 'edit_file']) {
      const missing = await executeTool(ws, {
        id: 'missing', name, arguments: JSON.stringify({ path: 'typo.js' }),
      })
      assert.equal(missing.isError, true)
      assert.match(missing.content, /typo.js/)
    }
    assert.deepEqual([...ws.pendingEditionWrites!], ['ok.js', 'style.css'])
    assert.equal(ws.meta.createPlan?.items.length, 2)
    assert.ok(!('ok.js' in ws.files))
    assert.match(ws.files['plans/1.md'] || '', /加一笔/)
    assert.match(ws.files['plans/2.md'] || '', /加一笔/)
    assert.match(ws.files['plans/2.md'] || '', /看合计/)
    const statusOnly = await executeTool(ws, {
      id: 'tick',
      name: 'update_create_plan',
      arguments: JSON.stringify({
        items: [
          { id: 'a', status: 'done' },
          { id: 'b', status: 'done' },
        ],
      }),
    })
    assert.equal(statusOnly.isError, undefined, statusOnly.content)
    assert.equal(ws.meta.createPlan?.editionRewritePending, true)
    const stillHeld = await executeTool(ws, {
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    assert.match(stillHeld.content, /完整清单|complete checklist/i)
    assert.ok(!('ok.js' in ws.files))
    const rewritten = await executeTool(ws, {
      id: 'plan',
      name: 'update_create_plan',
      arguments: JSON.stringify({ plan: ['加一笔', '看合计'] }),
    })
    assert.equal(rewritten.isError, undefined, rewritten.content)
    assert.equal(ws.meta.createPlan?.editionRewritePending, undefined)
    const testUpdate = await executeTool(ws, {
      id: 'new-test', name: 'write_file',
      arguments: JSON.stringify({ path: 'tests/ui.js', contents: 'pocketTest.run(async () => { pocketTest.click("#save") })' }),
    })
    assert.ok(!testUpdate.isError, testUpdate.content)
    const premature = await executeTool(ws, {
      id: 'premature', name: 'finish', arguments: '{"summary":"Done"}',
    })
    assert.equal(premature.isError, true)
    assert.match(premature.content, /未执行|deferred/)
    assert.equal(ws.finished, false)
    assert.equal(finishGatesAllow(ws), false)
    const wrote = await executeTool(ws, {
      id: 'w3',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'ok.js',
        content: 'const n = 1;\n',
      }),
    })
    assert.equal(wrote.isError, undefined, wrote.content)
    assert.equal(ws.files['ok.js'], 'const n = 1;\n')
    assert.deepEqual([...ws.pendingEditionWrites!], ['style.css'])
    assert.equal(finishGatesAllow(ws), false)
    const css = await executeTool(ws, {
      id: 'style', name: 'write_file',
      arguments: JSON.stringify({ path: './style.css', contents: 'body {}' }),
    })
    assert.ok(!css.isError, css.content)
    assert.equal(ws.pendingEditionWrites?.size, 0)
  })

  it('fails check_preview when light-app invoke is declared but missing in JS', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><title>list</title><script src="./main.js"></script>',
          'main.js': 'document.body.textContent = "list";\n',
          'styles.css': 'body{margin:0}',
        },
        { name: '购物清单', description: '', entry: 'index.html' },
      )
      ws.meta.requestedCapabilities = [
        {
          connectionId: 'pkg:ledger.spend',
          capabilities: ['write'],
          optional: true,
        },
      ]
      ws.meta.createPlan = {
        goal: '购物清单',
        invokeActions: [
          { connectionId: 'pkg:ledger.spend', name: 'write', label: '记一笔' },
        ],
        items: [{ id: 'a', label: '调用记花销', status: 'todo' }],
        previewStatus: 'todo',
        edition: 1,
        revision: 1,
        updatedAt: 1,
      }
      const blocked = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(blocked.isError, true)
      assert.match(blocked.content, /capability\.invoke/)
      assert.equal(ws.lastPreviewCheckOk, false)
      assert.equal(ws.meta.createPlan?.previewStatus, 'todo')

      ws.files['main.js'] = [
        "function push() {",
        "  return sepzok.capability.invoke('pkg:ledger.spend', 'write', { arguments: {} }).catch(function (err) {",
        "    if (err && err.code === 'not_installed') return null",
        "    throw err",
        '  })',
        '}',
        '',
      ].join('\n')
      const ok = await executeTool(ws, {
        id: 'c2',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(ok.isError, undefined, ok.content)
      assert.equal(ws.lastPreviewCheckOk, true)
      assert.equal(ws.meta.createPlan?.previewStatus, 'done')
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('ticks preview only after a real check_preview pass', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: '记花销', description: '', entry: 'index.html' },
      )
      ws.meta.createPlan = {
        goal: '记花销',
        name: '记花销',
        icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
        items: [
          {
            id: 'a',
            label: '按月翻页',
            status: 'dropped',
            skipReason: '本版不做',
          },
        ],
        previewStatus: 'todo',
        edition: 1,
        revision: 1,
        updatedAt: 1,
      }
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'p',
        name: 'update_create_plan',
        arguments: JSON.stringify({ previewStatus: 'done' }),
      })
      assert.equal(ws.meta.createPlan?.previewStatus, 'todo')
      const blocked = await executeTool(ws, {
        id: 'f0',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(blocked.isError, undefined, blocked.content)
      assert.equal(ws.finished, true)
      assert.equal(ws.meta.createPlan?.previewStatus, 'todo')
      ws.finished = false
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined, check.content)
      assert.equal(ws.meta.createPlan?.previewStatus, 'done')
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined, result.content)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('allows finish when mutated, preview ok, and no tests', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('allows finish when preview unsupported after writing tests', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    const { setAppTestRunner } = await import('./appTestRunner.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: false,
      waitMs,
      unsupported: true,
      errors: [],
      consoles: [],
    }))
    setAppTestRunner(async () => ({
      ok: false,
      waitMs: 0,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [],
      screenshots: [],
      runtimeErrors: [],
      unsupported: true,
      empty: false,
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
          'tests/ui.js':
            'pocketTest.run(async()=>{ pocketTest.click("#go"); });',
        },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(ws.lastPreviewUnsupported, true)
      await executeTool(ws, {
        id: 't',
        name: 'run_tests',
        arguments: JSON.stringify({ suite: 'ui' }),
      })
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
      setAppTestRunner(null)
    }
  })

  it('rejects finish when tests exist but run_tests not ok', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
          'tests/ui.js': 'pocketTest.run(async()=>{});',
        },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      ws.meta.createPlan = {
        goal: '记花销',
        name: '记花销',
        icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
        items: [{ id: 'a', label: '加一笔', status: 'done' }],
        previewStatus: 'todo',
        edition: 1,
        revision: 1,
        updatedAt: 1,
      }
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, true, result.content)
      assert.equal(ws.finished, false)
      assert.match(result.content, /run_tests/)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('allows finish after run_tests when tests exist', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    const { setAppTestRunner } = await import('./appTestRunner.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    setAppTestRunner(async () => ({
      ok: true,
      waitMs: 10,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [{ ok: true, name: 't', detail: '' }],
      screenshots: [
        {
          label: 'home',
          dataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        },
      ],
      runtimeErrors: [],
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
          'tests/ui.js':
            'pocketTest.run(async()=>{ pocketTest.click("#go"); });',
        },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      const tests = await executeTool(ws, {
        id: 't',
        name: 'run_tests',
        arguments: JSON.stringify({ suite: 'ui' }),
      })
      assert.equal(tests.isError, undefined)
      assert.ok(tests.images?.length)
      assert.equal(ws.lastRunTestsOk, true)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
      setAppTestRunner(null)
    }
  })

  it('rejects finish when only partial suite run_tests while both exist', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    const { setAppTestRunner } = await import('./appTestRunner.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    setAppTestRunner(async () => ({
      ok: true,
      waitMs: 10,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [{ ok: true, name: 't', detail: '' }],
      screenshots: [],
      runtimeErrors: [],
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
          'tests/ui.js':
            'pocketTest.run(async()=>{ pocketTest.click("#go"); });',
          'tests/unit.js': 'y',
        },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      const tests = await executeTool(ws, {
        id: 't',
        name: 'run_tests',
        arguments: JSON.stringify({ suite: 'ui' }),
      })
      assert.equal(tests.isError, true)
      assert.match(tests.content, /未覆盖|suite=all/)
      assert.equal(ws.lastRunTestsOk, false)
      ws.meta.createPlan = {
        goal: '记花销',
        name: '记花销',
        icon: { kind: 'catalog', id: 'wallet', color: '#f0f5f2', background: '#0f766e' },
        items: [{ id: 'a', label: '加一笔', status: 'done' }],
        previewStatus: 'todo',
        edition: 1,
        revision: 1,
        updatedAt: 1,
      }
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, true, result.content)
      assert.equal(ws.finished, false)
      assert.match(result.content, /run_tests/)
    } finally {
      setPreviewCheckRunner(null)
      setAppTestRunner(null)
    }
  })

  it('exposes run_tests and omits retired skin and scene tools', async () => {
    const { toolsForStudioMode } = await import('./tools.ts')
    const appNames = toolsForStudioMode('app').map((t) => t.function.name)
    assert.ok(appNames.includes('run_tests'))
    assert.equal(appNames.includes('confirm_layout'), false)
    assert.ok(appNames.includes('suggest_idea'))
    assert.ok(appNames.includes('update_idea'))
    assert.ok(appNames.includes('adopt_idea'))
    assert.ok(appNames.includes('update_create_plan'))
    assert.ok(appNames.includes('search_app_history'))
    assert.ok(appNames.includes('read_app_history'))
    assert.ok(appNames.includes('list_app_storage'))
    assert.ok(appNames.includes('run_data_migration'))
    assert.ok(appNames.includes('list_app_versions'))
    assert.ok(appNames.includes('restore_app_version'))
    for (const retired of [
      'get_host_token_schema',
      'set_host_tokens',
      'set_shell_nav',
      'list_composable_domains',
      'list_scene_templates',
      'validate_scene_json',
      'apply_scene_json',
    ]) {
      assert.equal(appNames.includes(retired), false, retired)
    }
    const planTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'update_create_plan',
    )
    const planJson = JSON.stringify(planTool)
    assert.equal(planTool?.function.parameters?.required, undefined)
    assert.equal(
      (planTool?.function.parameters?.properties as { plan?: { type?: string } })
        ?.plan?.type,
      'array',
    )
    assert.match(planJson, /记一笔/)
    assert.match(planJson, /按月翻页/)
    assert.match(planJson, /groups/)
    assert.match(planJson, /skipReason/)
    assert.match(planJson, /打勾例/)
    assert.match(planTool?.function.description || '', /skipReason/)
    assert.match(planTool?.function.description || '', /plans\/<n>\.md/)
    assert.match(planJson, /"required":\["id","color","background"\]/)
    assert.doesNotMatch(planJson, /Markdown|列待办|- \[ \]/)
    const itemSchema = (
      planTool?.function.parameters?.properties as {
        items?: { items?: { required?: unknown } }
      }
    )?.items?.items
    assert.equal(itemSchema?.required, undefined)
    const writeTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'write_file',
    )
    assert.deepEqual(writeTool?.function.parameters?.required, ['path', 'contents'])
    const writeProps = writeTool?.function.parameters?.properties as
      | Record<string, unknown>
      | undefined
    assert.ok(writeProps?.contents)
    assert.equal(writeProps?.content, undefined)
    assert.equal(writeProps?.text, undefined)
    assert.equal(writeProps?.body, undefined)
    assert.equal(writeProps?.file, undefined)
    const editTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'edit_file',
    )
    assert.deepEqual(editTool?.function.parameters?.required, [
      'path',
      'old_string',
      'new_string',
    ])
    const editProps = editTool?.function.parameters?.properties as
      | Record<string, unknown>
      | undefined
    assert.equal(editProps?.old_text, undefined)
    assert.equal(editProps?.new_text, undefined)
    const grepTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'grep_file',
    )
    assert.deepEqual(grepTool?.function.parameters?.required, ['query'])
    const grepProps = grepTool?.function.parameters?.properties as
      | Record<string, unknown>
      | undefined
    assert.equal(grepProps?.pattern, undefined)
    const readTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'read_file',
    )
    assert.deepEqual(readTool?.function.parameters?.required, ['path'])
    const readProps = readTool?.function.parameters?.properties as
      | Record<string, unknown>
      | undefined
    assert.equal(readProps?.file, undefined)
    assert.equal(readProps?.filename, undefined)
    assert.equal(
      writeTool?.function.parameters?.additionalProperties,
      undefined,
    )
    const runTestsTool = toolsForStudioMode('app').find(
      (row) => row.function.name === 'run_tests',
    )
    assert.doesNotMatch(runTestsTool?.function.description || '', /每轮最多/)
  })

  it('run_tests default cap allows a normal fix cycle and rejects runaway', async () => {
    const { setAppTestRunner } = await import('./appTestRunner.ts')
    const { MAX_RUN_TESTS_PER_RUN } = await import('./appTestRunner.ts')
    setAppTestRunner(async () => ({
      ok: true,
      waitMs: 10,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [{ ok: true, name: 'home', detail: '' }],
      screenshots: [],
      runtimeErrors: [],
    }))
    try {
      const files = {
        'index.html': '<!doctype html><title>t</title>',
        'tests/ui.js':
          'pocketTest.run(async()=>{ pocketTest.click("#go"); });',
      }
      const ws = createWorkspace(files, {
        name: 't',
        description: '',
        entry: 'index.html',
      })
      for (let i = 0; i < 4; i++) {
        const r = await executeTool(ws, {
          id: `t${i}`,
          name: 'run_tests',
          arguments: JSON.stringify({ suite: 'ui' }),
        })
        assert.equal(r.isError, undefined)
      }
      const tight = createWorkspace(files, {
        name: 't',
        description: '',
        entry: 'index.html',
      })
      for (let i = 0; i < MAX_RUN_TESTS_PER_RUN; i++) {
        const r = await executeTool(tight, {
          id: `c${i}`,
          name: 'run_tests',
          arguments: JSON.stringify({ suite: 'ui' }),
        })
        assert.equal(r.isError, undefined)
      }
      const capped = await executeTool(tight, {
        id: 'cap',
        name: 'run_tests',
        arguments: JSON.stringify({ suite: 'ui' }),
      })
      assert.equal(capped.isError, true)
      assert.match(capped.content, /已达上限/)
    } finally {
      setAppTestRunner(null)
    }
  })

  it('allows page finish after preview without run_tests', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        {
          name: 't',
          description: '',
          entry: 'index.html',
          studioMode: 'app',
        },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('lets empty-starter first version finish without tests under after_usable', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
        { requireTests: 'after_usable', startedUsable: false },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(testsFinishBlockReason(ws), null)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined, result.content)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('blocks finish on after_usable mutate without tests/ui.js', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
        { requireTests: 'after_usable', startedUsable: true },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      const reason = testsFinishBlockReason(ws)
      assert.match(reason || '', /tests\/ui\.js/)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, true)
      assert.equal(ws.finished, false)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('rejects thin tests/ui.js on run_tests and finish after_usable', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    const { setAppTestRunner } = await import('./appTestRunner.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    setAppTestRunner(async () => ({
      ok: true,
      waitMs: 10,
      suite: 'ui',
      capabilityMode: 'stub',
      results: [{ ok: true, name: 't', detail: '' }],
      screenshots: [],
      runtimeErrors: [],
    }))
    try {
      const ws = createWorkspace(
        {
          'index.html':
            '<!doctype html><html><body><div id="app"><button id="go">开始</button></div></body></html>',
          'tests/ui.js':
            'pocketTest.run(async()=>{ pocketTest.expectVisible("#app"); });',
        },
        { name: 't', description: '', entry: 'index.html' },
        { requireTests: 'after_usable', startedUsable: true },
      )
      await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'ok.js',
          content: 'const n = 1;\n',
        }),
      })
      await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      const tests = await executeTool(ws, {
        id: 't',
        name: 'run_tests',
        arguments: JSON.stringify({ suite: 'ui' }),
      })
      assert.equal(tests.isError, true)
      assert.match(tests.content, /click \/ fill \/ expectText/)
      assert.match(testsFinishBlockReason(ws) || '', /click \/ fill \/ expectText/)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, true)
      assert.equal(ws.finished, false)
    } finally {
      setPreviewCheckRunner(null)
      setAppTestRunner(null)
    }
  })
})

describe('official asset-kit paths are write-protected', () => {
  it('rejects write_file / edit_file / delete_file on fat kit paths', async () => {
    const ws = createWorkspace(
      {
        'index.html': '<!doctype html><title>t</title>',
        'lib/cc0Pbr.js': 'window.PocketWebGLCc0Pbr = {};',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'r',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'lib/cc0Pbr.js' }),
    })
    const write = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'lib/cc0Pbr.js',
        content: 'window.hacked = 1;\n',
      }),
    })
    assert.equal(write.isError, true)
    assert.match(write.content, /ensure_asset_module/)
    assert.ok(ws.files['lib/cc0Pbr.js']?.startsWith('/* sepzap-asset-kit:'))

    const edit = await executeTool(ws, {
      id: 'e',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: 'lib/cc0Pbr.js',
        old_text: 'PocketWebGLCc0Pbr',
        new_text: 'Hacked',
      }),
    })
    assert.equal(edit.isError, true)
    assert.match(edit.content, /ensure_asset_module/)

    const del = await executeTool(ws, {
      id: 'd',
      name: 'delete_file',
      arguments: JSON.stringify({ path: 'lib/cc0Pbr.js' }),
    })
    assert.equal(del.isError, true)
    assert.match(del.content, /ensure_asset_module/)
    assert.ok(ws.files['lib/cc0Pbr.js']?.startsWith('/* sepzap-asset-kit:'))
  })

  it('rejects write_file on core kit path; ensure_asset_module still writes', async () => {
    const sample =
      ';(function(g){g.PocketWebGLAssets={version:99}})(typeof globalThis!=="undefined"?globalThis:this);\n'
    const catalog = structuredClone(getBuiltinAssetKitCatalog())
    const sha = createHash('sha256').update(sample).digest('hex')
    const modules: Record<string, string> = {}
    for (const m of catalog.modules) {
      if (m.id === 'textures-core') {
        m.builtin = true
        m.bytes = Buffer.byteLength(sample)
        m.sha256 = sha
        modules[m.id] = sample
      }
    }
    setBuiltinAssetKitForTests({ catalog, modules })
    resetActiveAssetKitCache()
    try {
    const ws = createWorkspace(
      {
        'index.html':
          '<!doctype html><html><body>\n' +
          '<script src="./main.js"></script>\n' +
          '</body></html>',
        'main.js': 'void 0',
      },
      { name: 't', description: '', entry: 'index.html' },
    )
    const write = await executeTool(ws, {
      id: 'w',
      name: 'write_file',
      arguments: JSON.stringify({
        path: 'lib/starterAssets.js',
        content: 'window.fake = 1;\n',
      }),
    })
    assert.equal(write.isError, true)
    assert.match(write.content, /ensure_asset_module/)
    assert.equal(ws.files['lib/starterAssets.js'], undefined)

    const ensure = await executeTool(ws, {
      id: 'ak',
      name: 'ensure_asset_module',
      arguments: JSON.stringify({ id: 'textures-core' }),
    })
    assert.equal(ensure.isError, undefined)
    assert.ok(ws.files['lib/starterAssets.js']?.startsWith('/* sepzap-asset-kit:'))
    assert.match(ws.files['lib/starterAssets.js'] || '', /id=textures-core/)
    assert.doesNotMatch(ws.files['lib/starterAssets.js'] || '', /PocketWebGLAssets=\{version:99\}/)
    } finally {
      resetBuiltinAssetKitForTests()
      resetActiveAssetKitCache()
    }
  })
})

describe('ime keyboard gate', () => {
  const padJs = `void sepzok.ime\nconst keys = '${'qwertyuiopasdfghjklzxcvbnm'
    .split('')
    .map((ch) => `<button data-ime-key="${ch}">${ch}</button>`)
    .join('')}'\n`

  it('does not block finish on a drawn pad without acceptKeyboard', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      const write = await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({ path: 'pad.js', content: padJs }),
      })
      assert.equal(write.isError, undefined)
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined, check.content)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined, result.content)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('allows finish when the pad declared acceptKeyboard', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      await executeTool(ws, {
        id: 'm',
        name: 'set_meta',
        arguments: JSON.stringify({ acceptKeyboard: true }),
      })
      const write = await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({ path: 'pad.js', content: padJs }),
      })
      assert.equal(write.isError, undefined)
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })
})

describe('home widget gate', () => {
  const widgetHtml = `<!doctype html><html><body><div class="card">计数</div>
<style>html,body{height:100%;overflow-x:hidden}</style></body></html>`

  it('does not block preview when widget.html exists without homeWidget', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      const write = await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({ path: 'widget.html', content: widgetHtml }),
      })
      assert.equal(write.isError, undefined)
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined, check.content)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined, result.content)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })

  it('allows finish when widget.html is declared', async () => {
    const { setPreviewCheckRunner } = await import('./previewCheck.ts')
    setPreviewCheckRunner(async ({ waitMs }) => ({
      ok: true,
      waitMs,
      errors: [],
      consoles: [],
    }))
    try {
      const ws = createWorkspace(
        { 'index.html': '<!doctype html><title>t</title>' },
        { name: 't', description: '', entry: 'index.html' },
      )
      const write = await executeTool(ws, {
        id: 'w',
        name: 'write_file',
        arguments: JSON.stringify({ path: 'widget.html', content: widgetHtml }),
      })
      assert.equal(write.isError, undefined)
      const meta = await executeTool(ws, {
        id: 'm',
        name: 'set_meta',
        arguments: JSON.stringify({
          homeWidget: { entry: 'widget.html', size: 's' },
        }),
      })
      assert.equal(meta.isError, undefined)
      const check = await executeTool(ws, {
        id: 'c',
        name: 'check_preview',
        arguments: '{}',
      })
      assert.equal(check.isError, undefined)
      const result = await executeTool(ws, {
        id: 'f',
        name: 'finish',
        arguments: JSON.stringify({ summary: 'done' }),
      })
      assert.equal(result.isError, undefined)
      assert.equal(ws.finished, true)
    } finally {
      setPreviewCheckRunner(null)
    }
  })
})

describe('app version tools', () => {
  it('list_app_storage requires current app', async () => {
    const ws = createWorkspace(
      { 'index.html': '<p></p>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'list_app_storage',
      arguments: '{}',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /缺少当前应用/)
  })

  it('restore_app_version requires versionId', async () => {
    const ws = createWorkspace(
      { 'index.html': '<p></p>' },
      { name: 't', description: '', entry: 'index.html' },
      { currentAppId: 'app-1' },
    )
    const result = await executeTool(ws, {
      id: '1',
      name: 'restore_app_version',
      arguments: '{}',
    })
    assert.equal(result.isError, true)
    assert.match(result.content, /versionId|缺少当前应用|需要/)
  })
})

describe('finish next_steps', () => {
  it('stores normalized next_steps on successful finish', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    const result = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({
        summary: '本月合计已加上',
        next_steps: ['改一下配色', 'check_preview', '改一下配色'],
      }),
    })
    assert.equal(result.isError, undefined, result.content)
    assert.deepEqual(ws.finishNextSteps, ['改一下配色'])
  })

  it('does not set finishNextSteps when finish is blocked by pending ask_user', async () => {
    const ws = createWorkspace(
      { 'index.html': '<html></html>' },
      { name: 't', description: '', entry: 'index.html' },
    )
    await executeTool(ws, {
      id: 'a',
      name: 'ask_user',
      arguments: JSON.stringify({
        question: '要横屏还是竖屏？',
        options: ['横屏', '竖屏'],
      }),
    })
    const finish = await executeTool(ws, {
      id: 'f',
      name: 'finish',
      arguments: JSON.stringify({
        summary: '好了',
        next_steps: ['换配色'],
      }),
    })
    assert.equal(finish.isError, true)
    assert.equal(ws.finishNextSteps, undefined)
  })
})

describe('finish tool schema', () => {
  it('zh and en localized finish schemas expose next_steps', () => {
    const zhFinish = AGENT_TOOLS.find((row) => row.function.name === 'finish')
    assert.ok(zhFinish && 'next_steps' in zhFinish.function.parameters.properties)
    const enFinish = localizeToolList([zhFinish!], false, 'en').find(
      (row) => row.function.name === 'finish',
    )
    assert.ok(enFinish && 'next_steps' in enFinish.function.parameters.properties)
    assert.ok(
      String(enFinish?.function.description || '').includes('next_steps'),
    )
  })
})
