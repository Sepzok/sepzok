import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import { toolPathFromMessageDetail } from '../studioHudPlain.ts'
import { PLATFORM_EXAMPLE_IDS } from './platform-examples/catalog.ts'
import {
  PLATFORM_EXAMPLE_DISPLAY_LABELS,
  platformExampleDisplayLabel,
} from './platformExampleDisplay.ts'
import {
  formatToolEndMessage,
  formatToolStartMessage,
  resolveToolBubbleDisplay,
  splitLegacyToolContent,
  toolBubbleTone,
  toolEndNarrative,
  toolStartNarrative,
} from './toolNarrative.ts'

before(() => {
  setLocaleForTests('zh-CN')
})

describe('toolStartNarrative', () => {
  it('uses role labels for write/edit without raw paths', () => {
    assert.equal(
      toolStartNarrative('write_file', '{"path":"main.js"}'),
      '正在编写交互逻辑',
    )
    assert.equal(
      toolStartNarrative('edit_file', '{"path":"styles.css"}'),
      '正在修改外观样式',
    )
    assert.doesNotMatch(
      toolStartNarrative('write_file', '{"path":"index.html"}'),
      /\.html|\.css|\.js|index\.html/i,
    )
  })

  it('handles list/read/grep', () => {
    assert.equal(toolStartNarrative('list_files'), '正在查看文件列表')
    assert.equal(
      toolStartNarrative('read_file', '{"path":"index.html"}'),
      '正在查看页面框架',
    )
    assert.equal(
      toolStartNarrative('read_file', '{"file":"index.html"}'),
      '正在查看页面框架',
    )
    assert.equal(
      toolStartNarrative(
        'grep_file',
        '{"path":"main.js","query":"todo"}',
      ),
      '正在搜索 交互逻辑：「todo」',
    )
    assert.equal(
      toolStartNarrative('write_file', '{"path":"notes.md"}'),
      '正在写入文件',
    )
    assert.equal(
      toolStartNarrative('write_file', '{"path":"plans/1.md"}'),
      '正在编写任务计划',
    )
  })

  it('names platform example tools with non-technical labels', () => {
    assert.equal(
      toolStartNarrative('list_platform_examples'),
      '正在查看平台能力示例',
    )
    assert.equal(
      toolStartNarrative(
        'read_platform_example',
        '{"id":"remind-schedule"}',
      ),
      '正在读取平台示例 定时提醒',
    )
    assert.equal(
      toolEndNarrative(
        'read_platform_example',
        'ok',
        false,
        '{"id":"light-app-action-invoke.js"}',
      ),
      '已读取平台示例 调用已安装应用操作',
    )
    assert.equal(
      toolEndNarrative(
        'read_platform_example',
        'ok',
        false,
        '{"id":"unknown-future-example"}',
      ),
      '已读取平台能力示例',
    )
    try {
      setLocaleForTests('en')
      assert.equal(
        toolEndNarrative(
          'read_platform_example',
          'ok',
          false,
          '{"id":"remind-schedule"}',
        ),
        'Read platform example Scheduled reminders',
      )
      assert.equal(
        toolEndNarrative(
          'read_platform_example',
          'ok',
          false,
          '{"id":"unknown-future-example"}',
        ),
        'Read platform example',
      )
    } finally {
      setLocaleForTests('zh-CN')
    }
  })

  it('covers every catalog platform example with non-technical labels', () => {
    const technicalTokenRe =
      /sepzok\.|localStorage|Three\.js|CloudBase|WebView|set_meta|run_tests|\.js\b|\bOps\b|_/i
    for (const id of PLATFORM_EXAMPLE_IDS) {
      const entry = PLATFORM_EXAMPLE_DISPLAY_LABELS[id]
      assert.ok(entry, `missing non-technical label for platform example: ${id}`)
      assert.ok(entry['zh-CN'].trim(), `empty zh-CN label for: ${id}`)
      assert.ok(entry.en.trim(), `empty en label for: ${id}`)
      assert.doesNotMatch(
        entry['zh-CN'],
        technicalTokenRe,
        `zh-CN label still contains technical term (${id}): ${entry['zh-CN']}`,
      )
      assert.doesNotMatch(
        entry.en,
        technicalTokenRe,
        `en label still contains technical term (${id}): ${entry.en}`,
      )
      assert.equal(platformExampleDisplayLabel(id, 'zh-CN'), entry['zh-CN'])
      assert.equal(platformExampleDisplayLabel(id, 'en'), entry.en)
    }
  })

  it('names icon tools', () => {
    assert.equal(toolStartNarrative('list_icons'), '正在查看图标列表')
    assert.equal(
      toolStartNarrative('search_icons', '{"query":"alarm"}'),
      '正在搜索图标「alarm」',
    )
    assert.equal(
      toolStartNarrative('set_icon', '{"id":"calendar"}'),
      '正在设置图标 calendar',
    )
    assert.equal(
      toolStartNarrative('set_icon', '{"icon":"settings"}'),
      '正在设置图标 settings',
    )
    assert.equal(
      toolStartNarrative('set_icon', '{"clear":true}'),
      '正在清除应用图标',
    )
  })

  it('names check_preview', () => {
    assert.equal(toolStartNarrative('check_preview'), '正在检查预览')
  })

  it('keeps update_create_plan args in detail block', () => {
    const end = formatToolEndMessage(
      'update_create_plan',
      '已更新这版要有（1 项）。项：记一笔。',
      false,
      '{"name":"每日花销","groups":[{"id":"g1","kind":"region","title":"主界面","items":[{"label":"记一笔"}]}]}',
    )
    assert.match(end.detail, /update_create_plan/)
    assert.match(end.detail, /每日花销|name/)
    assert.match(end.detail, /记一笔/)
    assert.match(end.detail, /Result|结果/)
  })

  it('names suggest_idea and update_create_plan', () => {
    assert.equal(toolStartNarrative('suggest_idea'), '正在生成创意…')
    assert.equal(toolEndNarrative('suggest_idea', 'ok'), '已生成创意')
    assert.equal(toolStartNarrative('update_idea'), '正在更新创意…')
    assert.equal(toolEndNarrative('update_idea', 'ok'), '已更新创意')
    assert.equal(toolStartNarrative('adopt_idea'), '正在采用创意…')
    assert.equal(toolEndNarrative('adopt_idea', 'ok'), '已采用创意')
    assert.equal(toolStartNarrative('update_create_plan'), '正在更新计划…')
    assert.equal(toolEndNarrative('update_create_plan', 'ok'), '已更新计划')
    setLocaleForTests('en')
    assert.equal(toolEndNarrative('suggest_idea', 'ok'), 'Suggested an idea')
    setLocaleForTests('zh-CN')
  })

  it('names interact_preview', () => {
    assert.equal(
      toolStartNarrative('interact_preview', '{"action":"snapshot"}'),
      '正在查看预览',
    )
    assert.doesNotMatch(
      toolStartNarrative('interact_preview', '{"action":"snapshot"}'),
      /探页|snapshot/,
    )
    assert.equal(toolEndNarrative('interact_preview', 'ok'), '已查看预览')
  })
})

describe('toolEndNarrative', () => {
  it('success and error', () => {
    assert.equal(
      toolEndNarrative('write_file', 'ok', false, '{"path":"a.js"}'),
      '已编写脚本',
    )
    assert.equal(
      toolEndNarrative('write_file', 'ok', false, '{"path":"index.html"}'),
      '已编写页面框架',
    )
    assert.equal(
      toolEndNarrative('write_file', 'boom', true),
      '正在重试：写入文件 — boom',
    )
    assert.doesNotMatch(toolEndNarrative('write_file', 'boom', true), /失败/)
    setLocaleForTests('en')
    try {
      assert.equal(
        toolEndNarrative('write_file', 'boom', true),
        'Trying Write file again — boom',
      )
      assert.equal(toolBubbleTone('Trying Write file again'), 'err')
    } finally {
      setLocaleForTests('zh-CN')
    }
  })

  it('error narrative stays Chinese and short', () => {
    const long = `${'x'.repeat(100)}\nline2`
    const n = toolEndNarrative('read_file', long, true)
    assert.match(n, /^正在重试：读取文件 — x{48}…$/)
    assert.ok(!n.includes('read_file'))
    assert.ok(!n.includes('line2'))
  })

  it('icon tools', () => {
    assert.equal(toolEndNarrative('list_icons', 'ok'), '已查看图标列表')
    assert.equal(
      toolEndNarrative('search_icons', 'ok', false, '{"query":"alarm"}'),
      '已搜索图标「alarm」',
    )
    assert.equal(
      toolEndNarrative('set_icon', 'ok', false, '{"id":"note"}'),
      '已设置图标 note',
    )
  })

  it('check_preview', () => {
    assert.equal(
      toolEndNarrative('check_preview', '预览检查通过'),
      '已完成预览检查',
    )
  })
})

describe('formatTool*Message', () => {
  it('names run_command without English tool id in the narrative', () => {
    const start = formatToolStartMessage(
      'run_command',
      '{"command":"echo hello-from-project"}',
    )
    assert.equal(start.narrative, '正在运行命令')
    assert.doesNotMatch(start.narrative, /run_command|echo/)
    const end = formatToolEndMessage(
      'run_command',
      'exit 0\nstdout:\nhello-from-project\n\nstderr:（空）',
      false,
      '{"command":"echo hello-from-project"}',
    )
    assert.equal(end.narrative, '命令已运行完成')
    assert.doesNotMatch(end.narrative, /echo|run_command/)
    assert.match(end.detail, /hello-from-project/)
  })

  it('keeps narrative to one line and parks tech in detail', () => {
    const start = formatToolStartMessage('write_file', '{"path":"main.js"}')
    assert.equal(start.narrative, '正在编写交互逻辑')
    assert.ok(!start.narrative.includes('\n'))
    assert.match(start.detail, /^工具 write_file/)
    assert.match(start.detail, /参数 \{"path":"main\.js"\}/)

    const fileBody = '<!DOCTYPE html>\n<html>big</html>'
    const end = formatToolEndMessage(
      'read_file',
      fileBody,
      false,
      '{"path":"index.html"}',
    )
    assert.equal(end.narrative, '已查看页面框架')
    assert.ok(!end.narrative.includes('<!DOCTYPE'))
    assert.match(end.detail, /^工具 read_file/)
    assert.match(end.detail, /结果\n<!DOCTYPE html>/)
  })

  it('puts error body in detail, not English tool id in narrative', () => {
    const end = formatToolEndMessage(
      'write_file',
      'disk full',
      true,
      '{"path":"a.js"}',
    )
    assert.equal(end.narrative, '正在重试：写入文件 — disk full')
    assert.match(end.detail, /disk full/)
    assert.match(end.detail, /工具 write_file/)
    assert.match(end.detail, /错误\ndisk full/)
    const emptyEnd = formatToolEndMessage(
      'write_file',
      '拒绝写入空文件。rejectKind=empty_contents。本轮收到键：path, contents。',
      true,
      '{"path":"a.js","contents":""}',
    )
    assert.match(emptyEnd.detail, /rejectKind/)
    assert.match(emptyEnd.detail, /keys/)
    assert.doesNotMatch(emptyEnd.detail, /"contents":""/)
    const alreadySlim = formatToolEndMessage(
      'write_file',
      '工具参数不是合法 JSON（输出被截断）。rejectKind=invalid_json。',
      true,
      JSON.stringify({ keys: ['path'], path: 'main.js', rejectKind: 'invalid_json' }),
    )
    assert.match(alreadySlim.detail, /invalid_json/)
    assert.doesNotMatch(alreadySlim.detail, /"keys":\["keys"/)
  })

  it('omits write_file body from detail and keeps a JSON path', () => {
    const marker = 'ANNIVERSARY_BODY_UNIQUE'
    const content = `<!doctype html>${marker}${'x'.repeat(400)}`
    const start = formatToolStartMessage(
      'write_file',
      JSON.stringify({ path: 'index.html', content }),
    )
    assert.match(start.detail, /"path"\s*:\s*"index\.html"/)
    assert.doesNotMatch(start.detail, /"chars"\s*:/)
    assert.doesNotMatch(start.detail, /old_chars|new_chars/)
    assert.doesNotMatch(start.detail, new RegExp(marker))
    assert.ok(start.detail.length < 400)
    assert.equal(toolPathFromMessageDetail(start.detail), 'index.html')

    const huge = `HUGE_WRITE_BODY${'q'.repeat(200_000)}`
    const hugeStart = formatToolStartMessage(
      'write_file',
      JSON.stringify({ path: 'memo.js', content: huge }),
    )
    assert.equal(toolPathFromMessageDetail(hugeStart.detail), 'memo.js')
    assert.doesNotMatch(hugeStart.detail, /HUGE_WRITE_BODY/)
    assert.ok(hugeStart.detail.length < 400)

    const contentsStart = formatToolStartMessage(
      'write_file',
      JSON.stringify({ path: 'styles.css', contents: `CONTENTS_MARK${'z'.repeat(400)}` }),
    )
    assert.equal(toolPathFromMessageDetail(contentsStart.detail), 'styles.css')
    assert.doesNotMatch(contentsStart.detail, /CONTENTS_MARK/)

    const dataUrl = `data:image/png;base64,${'A'.repeat(800)}`
    const withUrl = formatToolStartMessage(
      'set_icon',
      JSON.stringify({ id: 'note', extra: dataUrl }),
    )
    assert.match(withUrl.detail, /data:image\/png;base64,/)
    assert.match(withUrl.detail, /\(8\d\d chars\)/)
    assert.doesNotMatch(withUrl.detail, /A{80}/)

    const longResult = `ok ${'y'.repeat(6_000)}`
    const end = formatToolEndMessage(
      'read_file',
      longResult,
      false,
      '{"path":"index.html"}',
    )
    assert.ok(end.detail.length <= 2_100)
    assert.ok(end.detail.length < longResult.length)
    assert.match(end.detail, /…$/)
    assert.doesNotMatch(end.detail, /y{2500}/)
  })
})

describe('splitLegacyToolContent / resolveToolBubbleDisplay', () => {
  it('splits narrative and raw tech lines', () => {
    const legacy =
      '已读取 index.html\n✓ read_file: <!DOCTYPE html>\n<html>'
    const split = splitLegacyToolContent(legacy)
    assert.ok(split)
    assert.equal(split.narrative, '已读取 index.html')
    assert.match(split.detail, /^✓ read_file:/)

    const resolved = resolveToolBubbleDisplay(legacy)
    assert.equal(resolved.narrative, '已读取 index.html')
    assert.ok(resolved.detail.includes('read_file'))
  })

  it('prefers stored detail over legacy split', () => {
    const r = resolveToolBubbleDisplay('已读取 a.js', '工具 read_file\n结果\nok')
    assert.equal(r.narrative, '已读取 a.js')
    assert.equal(r.detail, '工具 read_file\n结果\nok')
  })

  it('returns content-only when no tech section', () => {
    assert.equal(splitLegacyToolContent('已读取 a.js'), null)
    const r = resolveToolBubbleDisplay('已读取 a.js')
    assert.equal(r.narrative, '已读取 a.js')
    assert.equal(r.detail, '')
  })
})

describe('toolBubbleTone', () => {
  it('classifies narrative bubbles', () => {
    assert.equal(
      toolBubbleTone(formatToolStartMessage('read_file', '{"path":"x"}').narrative),
      'tool',
    )
    assert.equal(
      toolBubbleTone(
        formatToolEndMessage('read_file', 'ok', false, '{"path":"x"}')
          .narrative,
      ),
      'ok',
    )
    assert.equal(
      toolBubbleTone(formatToolEndMessage('read_file', 'nope', true).narrative),
      'err',
    )
  })
})
