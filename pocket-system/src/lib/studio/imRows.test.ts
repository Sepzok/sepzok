import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { ChatMessage } from '../../types.ts'
import { formatToolEndMessage } from '../agent/toolNarrative.ts'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import { createChoiceMessage, createImHint, createImResult } from './createImTurns.ts'
import {
  PENDING_PROCESS_ID,
  buildImRows,
  carryProcessLastLine,
  coversInFlightWait,
  createImListBusy,
  createPlanToolDetail,
  imRowPageActions,
  processPageActions,
  findImProcess,
  hintErrorDetail,
  messageErrorDetail,
  isAssistantChatFace,
  isImExpandMessage,
  lastNonEmptyLine,
  latestAssistantChatFaceId,
  runningImProcess,
  shouldAttachProcessToChatFace,
} from './imRows.ts'

function msg(
  partial: Pick<ChatMessage, 'id' | 'role' | 'content'> &
    Partial<ChatMessage>,
): ChatMessage {
  return {
    createdAt: 1,
    ...partial,
  }
}

describe('imRows', () => {
  it('groups thinking + assistant + tool into one process card', () => {
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        msg({ id: 't', role: 'assistant', content: '先想一步', kind: 'thinking' }),
        msg({
          id: 'a',
          role: 'assistant',
          content: '第一行\n合计已写好',
          kind: 'assistant',
        }),
        msg({ id: 'tool', role: 'assistant', content: 'write index.html', kind: 'tool' }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.type, 'expand')
    assert.equal(rows[1]?.type, 'process')
    if (rows[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[1].messages.length, 3)
    assert.equal(rows[1].lastLine, 'write index.html')
    assert.equal(rows[1].status, 'done')
    assert.equal(
      rows.filter((row) => row.type === 'expand' && row.message.kind === 'assistant')
        .length,
      0,
    )
  })

  it('does not pin English model asides on a done process card', () => {
    setLocaleForTests('zh-CN')
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        msg({
          id: 'a',
          role: 'assistant',
          content: "I'll check the workspace first, then draft the plan.",
          kind: 'assistant',
        }),
        msg({ id: 'tool', role: 'assistant', content: '已查看文件', kind: 'tool' }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows[1]?.type, 'process')
    if (rows[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[1].lastLine, '已查看文件')
    assert.doesNotMatch(rows[1].lastLine, /I'll check/)
  })

  it('keeps English process lastLine when the UI is English', () => {
    const prev = getLocale()
    setLocaleForTests('en')
    try {
      const rows = buildImRows(
        [
          msg({ id: 'u', role: 'user', content: 'Expenses', kind: 'chat' }),
          msg({
            id: 'a',
            role: 'assistant',
            content: "I'll check the workspace first, then draft the plan.",
            kind: 'assistant',
          }),
          msg({ id: 'tool', role: 'assistant', content: 'Looked at files', kind: 'tool' }),
        ],
        { busy: false, awaitingUser: false },
      )
      assert.equal(rows[1]?.type, 'process')
      if (rows[1]?.type !== 'process') throw new Error('expected process')
      assert.equal(
        rows[1].lastLine,
        "I'll check the workspace first, then draft the plan.",
      )
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('does not pin Chinese asides on an English UI', () => {
    const prev = getLocale()
    setLocaleForTests('en')
    try {
      const rows = buildImRows(
        [
          msg({ id: 'u', role: 'user', content: 'Expenses', kind: 'chat' }),
          msg({
            id: 'a',
            role: 'assistant',
            content: '先看看工作区再写计划。',
            kind: 'assistant',
          }),
          msg({ id: 'tool', role: 'assistant', content: 'Looked at files', kind: 'tool' }),
        ],
        { busy: false, awaitingUser: false },
      )
      assert.equal(rows[1]?.type, 'process')
      if (rows[1]?.type !== 'process') throw new Error('expected process')
      assert.equal(rows[1].lastLine, 'Looked at files')
      assert.doesNotMatch(rows[1].lastLine, /先看看/)
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('does not expand each assistant burst', () => {
    const rows = buildImRows(
      [
        msg({ id: 'a1', role: 'assistant', content: '一', kind: 'assistant' }),
        msg({ id: 'a2', role: 'assistant', content: '二', kind: 'assistant' }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.type, 'process')
    if (rows[0]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[0].messages.map((m) => m.id).join(','), 'a1,a2')
    assert.equal(rows[0].lastLine, '二')
  })

  it('returns the in-flight process while the agent is busy', () => {
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '改计划', kind: 'chat' }),
        msg({ id: 't', role: 'assistant', content: '先改第二条', kind: 'thinking' }),
      ],
      { busy: true, awaitingUser: false },
    )
    const running = runningImProcess(rows)
    assert.ok(running)
    assert.equal(running?.status, 'running')
    assert.equal(runningImProcess(buildImRows([], { busy: false, awaitingUser: false })), undefined)
  })

  it('picks the latest assistant chat face, skipping tool and user turns', () => {
    const first = msg({
      id: 'a-face-1',
      role: 'assistant',
      content: '先说一句',
      kind: 'chat',
    })
    const tool = msg({
      id: 'a-tool',
      role: 'assistant',
      content: '写文件',
      kind: 'assistant',
    })
    const second = msg({
      id: 'a-face-2',
      role: 'assistant',
      content: '再说一句',
      kind: 'chat',
    })
    assert.equal(
      latestAssistantChatFaceId([
        msg({ id: 'u1', role: 'user', content: '做', kind: 'chat' }),
        first,
        tool,
        msg({ id: 'u2', role: 'user', content: '继续', kind: 'chat' }),
        second,
      ]),
      'a-face-2',
    )
    assert.equal(latestAssistantChatFaceId([tool]), null)
    assert.equal(latestAssistantChatFaceId([]), null)
  })

  it('expands the finish chat face with every line', () => {
    const summary = msg({
      id: 'a2',
      role: 'assistant',
      content: '已经加上本月合计。\n点一笔就能记。',
      kind: 'chat',
    })
    assert.equal(isAssistantChatFace(summary), true)
    assert.equal(isImExpandMessage(summary), true)
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        msg({ id: 'a1', role: 'assistant', content: '一', kind: 'assistant' }),
        summary,
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'expand')
    if (rows[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[1].message.content, '已经加上本月合计。\n点一笔就能记。')
    assert.notEqual(rows[1].message.content, lastNonEmptyLine(summary.content))
    assert.ok(rows[1].process)
    assert.equal(rows[1].process?.messages.map((m) => m.id).join(','), 'a1')
    assert.equal(rows[1].process?.lastLine, '一')
    assert.equal(
      rows.some((row) => row.type === 'process'),
      false,
    )
    const opened = findImProcess(rows, rows[1].process?.id)
    assert.equal(opened?.messages.map((m) => m.id).join(','), 'a1')
  })

  it('does not pin a process last line already shown on the idea or chat', () => {
    const idea = createImResult(
      'idea',
      '呼吸节奏计时\n选择舒缓、专注或提神三种节奏。',
    )
    const wrap =
      '还是计时类工具，但比单纯倒计时更有陪伴感。要这条的话说一声。'
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '换个点子', kind: 'chat' }),
        msg({
          id: 'a',
          role: 'assistant',
          content: wrap,
          kind: 'assistant',
        }),
        idea,
        msg({ id: 'c', role: 'assistant', content: wrap, kind: 'chat' }),
      ],
      { busy: false, awaitingUser: false },
    )
    const process = rows.find((row) => row.type === 'process')
    assert.ok(process)
    if (process?.type !== 'process') throw new Error('expected process')
    assert.doesNotMatch(process.lastLine, /还是计时类工具/)
    assert.equal(
      rows.filter((row) => row.type === 'expand' && row.message.kind === 'idea')
        .length,
      1,
    )
    const chat = rows.find(
      (row) => row.type === 'expand' && isAssistantChatFace(row.message),
    )
    assert.equal(chat?.type, 'expand')
    if (chat?.type !== 'expand') throw new Error('expected chat')
    assert.equal(chat.process, undefined)
    const ideaRow = rows.find(
      (row) => row.type === 'expand' && row.message.kind === 'idea',
    )
    assert.equal(ideaRow?.type, 'expand')
    if (ideaRow?.type !== 'expand') throw new Error('expected idea')
    assert.equal(ideaRow.process, undefined)
  })

  it('does not attach process onto idea, choice, or ask', () => {
    const chat = msg({
      id: 'c',
      role: 'assistant',
      content: '确认后我就开始做。',
      kind: 'chat',
    })
    assert.equal(
      shouldAttachProcessToChatFace({
        last: false,
        next: chat,
        runFailed: false,
      }),
      true,
    )
    assert.equal(
      shouldAttachProcessToChatFace({
        last: false,
        next: createImResult('idea', '单任务倒计时\n确认后我就开始做。'),
        runFailed: false,
      }),
      false,
    )
    assert.equal(
      shouldAttachProcessToChatFace({
        last: false,
        next: msg({
          id: 'ask',
          role: 'assistant',
          content: '开关放哪一边？',
          kind: 'ask',
        }),
        runFailed: false,
      }),
      false,
    )
    assert.equal(
      shouldAttachProcessToChatFace({
        last: false,
        next: chat,
        runFailed: true,
      }),
      false,
    )
    assert.equal(
      shouldAttachProcessToChatFace({
        last: false,
        next: chat,
        runFailed: false,
        errorDetail: 'rejectKind=missing_contents',
      }),
      false,
    )
  })

  it('marks the last process card running / done / waiting', () => {
    const messages = [
      createImResult('brief', '做轻应用：记花销'),
      msg({ id: 'a', role: 'assistant', content: '正在写', kind: 'assistant' }),
    ]
    assert.equal(
      buildImRows(messages, { busy: true, awaitingUser: false })[1]?.status,
      'running',
    )
    assert.equal(
      buildImRows(messages, { busy: false, awaitingUser: false })[1]?.status,
      'done',
    )
    assert.equal(
      buildImRows(messages, {
        busy: false,
        awaitingUser: false,
        stopped: true,
      })[1]?.status,
      'stopped',
    )
    assert.equal(
      buildImRows(messages, {
        busy: false,
        awaitingUser: false,
        failed: true,
      })[1]?.status,
      'failed',
    )
    const withAsk = [
      ...messages,
      msg({ id: 'ask', role: 'assistant', content: '这样可以吗', kind: 'ask' }),
    ]
    const waiting = buildImRows(withAsk, { busy: false, awaitingUser: true })
    assert.equal(waiting[1]?.type, 'process')
    if (waiting[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(waiting[1].status, 'done')
    assert.equal(waiting[2]?.type, 'expand')
    if (waiting[2]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(waiting[2].status, 'waiting')
  })

  it('keeps a user choice note as its own expand row', () => {
    const note = createChoiceMessage({
      source: 'prefs',
      content: '浅色 简洁',
      snapshot: [
        { id: 'surface', label: '浅色' },
        { id: 'motion', label: '轻量' },
      ],
    })
    assert.equal(isImExpandMessage(note), true)
    const rows = buildImRows(
      [note, msg({ id: 'a', role: 'assistant', content: '先搭', kind: 'chat' })],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows[0]?.type, 'expand')
    if (rows[0]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[0].side, 'user')
    assert.equal(rows[0].message.kind, 'choice')
  })

  it('exposes agent-fail hint detail for the fold', () => {
    const hint = createImHint('出了点问题，请再试一次。', {
      detail: 'TypeError: x is not a function\n    at run',
    })
    const rows = buildImRows([hint], { busy: false, awaitingUser: false, failed: true })
    assert.equal(rows[0]?.type, 'expand')
    if (rows[0]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[0].message.kind, 'hint')
    assert.equal(rows[0].message.content, '出了点问题，请再试一次。')
    assert.match(rows[0].errorDetail || '', /TypeError/)
    assert.notEqual(rows[0].errorDetail, rows[0].message.content)
  })

  it('keeps error soft copy out of collapsed detail', () => {
    const hint = createImHint('听写未识别，请再说一次', {
      detail: 'NotAllowedError: stack',
    })
    assert.equal(hintErrorDetail(hint), 'NotAllowedError: stack')
    assert.equal(isImExpandMessage(hint), true)
    const rows = buildImRows([hint], { busy: false, awaitingUser: false })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.type, 'expand')
    if (rows[0]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[0].message.content, '听写未识别，请再说一次')
    assert.equal(rows[0].errorDetail, 'NotAllowedError: stack')
    assert.notEqual(rows[0].message.content, rows[0].errorDetail)
  })

  it('exposes errorDetail on auto-detected runtime error user messages without hiding them', () => {
    const autoUser = msg({
      id: 'u-auto',
      role: 'user',
      content:
        '预览运行出错，请用 edit_file / write_file 修复，再用 check_preview 确认后 finish。\n\n错误：\nReferenceError: foo is not defined',
      detail: 'ReferenceError: foo is not defined',
    })
    const legacyAutoUser = msg({
      id: 'u-legacy',
      role: 'user',
      content:
        '预览运行出错，请用 edit_file / write_file 修复，再用 check_preview 确认后 finish。\n\n错误：\nTypeError: bar is not a function',
    })
    const plainUser = msg({
      id: 'u-plain',
      role: 'user',
      content: '把按钮改成蓝色',
    })
    const reply = msg({ id: 'a1', role: 'assistant', content: '已修复。', kind: 'chat' })

    assert.equal(hintErrorDetail(autoUser), undefined)
    assert.equal(messageErrorDetail(autoUser), 'ReferenceError: foo is not defined')
    assert.equal(
      messageErrorDetail(legacyAutoUser),
      'TypeError: bar is not a function',
    )
    assert.equal(messageErrorDetail(plainUser), undefined)

    const rows = buildImRows([autoUser, reply], { busy: false, awaitingUser: false })
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.type, 'expand')
    if (rows[0]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[0].message.id, 'u-auto')
    assert.equal(rows[0].errorDetail, 'ReferenceError: foo is not defined')
  })

  it('takes the last non-empty line', () => {
    assert.equal(lastNonEmptyLine('a\n\nb\n  '), 'b')
    assert.equal(lastNonEmptyLine('  '), '')
  })

  it('appends a pending process row when busy and no running process exists', () => {
    const userOnly = [
      msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
    ]
    const idle = buildImRows(userOnly, { busy: false, awaitingUser: false })
    assert.equal(idle.length, 1)
    assert.equal(idle[0]?.type, 'expand')
    assert.equal(
      idle.some((row) => row.type === 'process' && row.id === PENDING_PROCESS_ID),
      false,
    )

    const pending = buildImRows(userOnly, { busy: true, awaitingUser: false })
    assert.equal(pending.length, 2)
    assert.equal(pending[1]?.type, 'process')
    if (pending[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(pending[1].id, PENDING_PROCESS_ID)
    assert.equal(pending[1].status, 'running')
    assert.equal(pending[1].messages.length, 0)
    assert.equal(pending[1].lastLine, '记花销')
    assert.equal(carryProcessLastLine(pending[0]), '记花销')
    assert.equal(carryProcessLastLine(undefined), '')
  })

  it('does not add a pending process on top of an in-flight idea card', () => {
    const placeholder = createImResult('idea', '正在想…')
    assert.equal(coversInFlightWait(placeholder), true)
    assert.equal(
      coversInFlightWait(createImResult('idea', '喝水提醒\n每两小时提醒喝水')),
      false,
    )
    const waiting = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '帮我想一个', kind: 'chat' }),
        placeholder,
      ],
      { busy: true, awaitingUser: false },
    )
    assert.equal(waiting.length, 2)
    assert.equal(waiting[1]?.type, 'expand')
    if (waiting[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(waiting[1].message.kind, 'idea')
    assert.equal(
      waiting.some((row) => row.id === PENDING_PROCESS_ID),
      false,
    )

    const making = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '就用这个', kind: 'chat' }),
        createImResult('idea', '喝水提醒\n每两小时提醒喝水'),
      ],
      { busy: true, awaitingUser: false },
    )
    const pendingMake = making.find((row) => row.id === PENDING_PROCESS_ID)
    assert.ok(pendingMake)
    if (pendingMake?.type !== 'process') throw new Error('expected process')
    assert.equal(pendingMake.lastLine, '每两小时提醒喝水')
    assert.equal(
      carryProcessLastLine({
        type: 'expand',
        id: placeholder.id,
        side: 'assistant',
        message: placeholder,
        selectable: true,
      }),
      '',
    )
  })

  it('does not add a second pending row when a process card is already running', () => {
    const messages = [
      msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
      msg({ id: 't', role: 'assistant', content: '先想一步', kind: 'thinking' }),
    ]
    const rows = buildImRows(messages, { busy: true, awaitingUser: false })
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'process')
    if (rows[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[1].id, 'process:t')
    assert.equal(rows[1].status, 'running')
    assert.equal(
      rows.filter((row) => row.id === PENDING_PROCESS_ID).length,
      0,
    )
  })

  it('does not show a leftover plan message as a second editable card', () => {
    const plan = msg({
      id: 'plan',
      role: 'system',
      content: '记花销\n记一笔\n按月翻页',
      kind: 'plan',
    })
    assert.equal(isImExpandMessage(plan), false)
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        plan,
        msg({ id: 't', role: 'assistant', content: '先想一步', kind: 'thinking' }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.type, 'expand')
    assert.equal(rows[1]?.type, 'process')
    assert.equal(
      rows.some((row) => row.type === 'expand' && row.message.kind === 'plan'),
      false,
    )
  })

  it('keeps model prose as lastLine when a later extract/wrap-up status exists', () => {
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        msg({
          id: 'a',
          role: 'assistant',
          content: '已经加上本月合计。',
          kind: 'chat',
        }),
        msg({
          id: 'done',
          role: 'system',
          content: '这一轮已完成',
          kind: 'status',
        }),
        msg({
          id: 'rules',
          role: 'system',
          content: '自动化规则已从本轮增量提炼 2 条规则',
          kind: 'status',
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'expand')
    if (rows[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[1].message.content, '已经加上本月合计。')
    assert.equal(
      rows.some((row) => row.type === 'process'),
      false,
    )
  })

  it('folds a plan-submit snapshot into process with a short last line', () => {
    const log = msg({
      id: 'plan-log',
      role: 'system',
      content: '记花销\n记一笔\n按月翻页\n已改计划',
      kind: 'status',
    })
    assert.equal(isImExpandMessage(log), false)
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        msg({
          id: 'plan',
          role: 'system',
          content: '记花销\n记一笔\n按月翻页',
          kind: 'plan',
        }),
        log,
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'process')
    if (rows[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[1].lastLine, '已改计划')
  })

  it('surfaces write_file and edit_file failures on the process row', () => {
    const write = formatToolEndMessage(
      'write_file',
      '缺少文件正文。rejectKind=missing_contents。本轮收到键：（无）。',
      true,
      '{}',
    )
    const edit = formatToolEndMessage(
      'edit_file',
      '缺少要替换的原文。edit_file 必须带 old_string 与 new_string。',
      true,
      '{"path":"a.js"}',
    )
    const writeRows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '做灯', kind: 'chat' }),
        msg({
          id: 'w',
          role: 'assistant',
          kind: 'tool',
          content: write.narrative,
          detail: write.detail,
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(writeRows[1]?.type, 'process')
    if (writeRows[1]?.type !== 'process') throw new Error('expected process')
    assert.match(writeRows[1].lastLine, /正在重试|Trying .* again/i)
    assert.match(writeRows[1].errorDetail || '', /rejectKind=missing_contents/)
    assert.match(writeRows[1].errorDetail || '', /工具 write_file|Tool write_file/)

    const editRows = buildImRows(
      [
        msg({ id: 'u2', role: 'user', content: '改一下', kind: 'chat' }),
        msg({
          id: 'e',
          role: 'assistant',
          kind: 'tool',
          content: edit.narrative,
          detail: edit.detail,
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(editRows[1]?.type, 'process')
    if (editRows[1]?.type !== 'process') throw new Error('expected process')
    assert.match(editRows[1].lastLine, /正在重试|Trying .* again/i)
    assert.match(editRows[1].errorDetail || '', /old_string/)
    assert.match(editRows[1].errorDetail || '', /工具 edit_file|Tool edit_file/)

    const ok = buildImRows(
      [
        msg({
          id: 'r',
          role: 'assistant',
          kind: 'tool',
          content: '已读取 index.html',
          detail: '工具 read_file\n参数 {"path":"index.html"}\n结果\nok',
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(ok[0]?.type, 'process')
    if (ok[0]?.type !== 'process') throw new Error('expected process')
    assert.equal(ok[0].errorDetail, undefined)
  })

  it('prefers later model prose over an unfixed mid-turn write failure when the run finished', () => {
    const writeFail = formatToolEndMessage(
      'write_file',
      '缺少文件正文。rejectKind=missing_contents。本轮收到键：（无）。',
      true,
      '{}',
    )
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '做灯', kind: 'chat' }),
        msg({
          id: 'w',
          role: 'assistant',
          kind: 'tool',
          content: writeFail.narrative,
          detail: writeFail.detail,
        }),
        msg({
          id: 'a',
          role: 'assistant',
          kind: 'chat',
          content: '已经加上开关。',
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'expand')
    if (rows[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[1].message.content, '已经加上开关。')
    assert.ok(rows[1].process)
    assert.equal(rows[1].process?.errorDetail, undefined)
    assert.notEqual(rows[1].process?.lastLine, '已经加上开关。')
    assert.equal(
      rows.some((row) => row.type === 'process'),
      false,
    )
  })

  it('hides a mid-turn write failure after a later write and model summary', () => {
    const writeFail = formatToolEndMessage(
      'write_file',
      '缺少文件正文。rejectKind=missing_contents。本轮收到键：（无）。',
      true,
      '{}',
    )
    const writeOk = formatToolEndMessage(
      'write_file',
      'ok',
      false,
      '{"path":"index.html"}',
    )
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '做灯', kind: 'chat' }),
        msg({
          id: 'w1',
          role: 'assistant',
          kind: 'tool',
          content: writeFail.narrative,
          detail: writeFail.detail,
        }),
        msg({
          id: 'w2',
          role: 'assistant',
          kind: 'tool',
          content: writeOk.narrative,
          detail: writeOk.detail,
        }),
        msg({
          id: 'a',
          role: 'assistant',
          kind: 'chat',
          content: '已经加上开关。',
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[1]?.type, 'expand')
    if (rows[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[1].message.content, '已经加上开关。')
    assert.ok(rows[1].process)
    assert.equal(rows[1].process?.errorDetail, undefined)
    assert.doesNotMatch(rows[1].process?.lastLine || '', /失败|Failed/)
    assert.equal(
      rows.some((row) => row.type === 'process'),
      false,
    )
  })

  it('keeps an unfixed write failure when the run stopped', () => {
    const writeFail = formatToolEndMessage(
      'write_file',
      '缺少文件正文。rejectKind=missing_contents。本轮收到键：（无）。',
      true,
      '{}',
    )
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '做灯', kind: 'chat' }),
        msg({
          id: 'w',
          role: 'assistant',
          kind: 'tool',
          content: writeFail.narrative,
          detail: writeFail.detail,
        }),
        msg({
          id: 'a',
          role: 'assistant',
          kind: 'chat',
          content: '先写这一页。',
        }),
      ],
      { busy: false, awaitingUser: false, failed: true },
    )
    assert.equal(rows[1]?.type, 'process')
    if (rows[1]?.type !== 'process') throw new Error('expected process')
    assert.equal(rows[2]?.type, 'expand')
    if (rows[2]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[2].message.content, '先写这一页。')
    assert.equal(rows[2].process, undefined)
    assert.match(rows[1].lastLine, /正在重试|Trying .* again/i)
    assert.match(rows[1].errorDetail || '', /rejectKind=missing_contents/)
  })

  it('does not pin a mid-turn write failure once a later ask is on the transcript', () => {
    const writeFail = formatToolEndMessage(
      'write_file',
      '缺少文件正文。rejectKind=missing_contents。本轮收到键：（无）。',
      true,
      '{}',
    )
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '做灯', kind: 'chat' }),
        msg({
          id: 'w',
          role: 'assistant',
          kind: 'tool',
          content: writeFail.narrative,
          detail: writeFail.detail,
        }),
        msg({
          id: 'ask',
          role: 'assistant',
          kind: 'ask',
          content: '开关放哪一边？',
        }),
      ],
      { busy: false, awaitingUser: true },
    )
    const process = rows.find((row) => row.type === 'process')
    if (process && process.type === 'process') {
      assert.doesNotMatch(process.lastLine, /失败|Failed/)
      assert.equal(process.errorDetail, undefined)
    }
    const askRow = rows[rows.length - 1]
    assert.equal(askRow?.type, 'expand')
    if (!askRow || askRow.type !== 'expand') throw new Error('expected ask')
    assert.equal(askRow.message.kind, 'ask')
  })

  it('folds a mid-turn fail hint once later model prose exists', () => {
    const hint = createImHint('出了点问题，请再试一次。', {
      detail: 'TypeError: x is not a function\n    at run',
    })
    const rows = buildImRows(
      [
        msg({ id: 'u', role: 'user', content: '记花销', kind: 'chat' }),
        hint,
        msg({
          id: 'a',
          role: 'assistant',
          kind: 'chat',
          content: '已经修好合计。',
        }),
      ],
      { busy: false, awaitingUser: false },
    )
    assert.equal(rows.length, 2)
    assert.equal(rows[0]?.type, 'expand')
    assert.equal(rows[1]?.type, 'expand')
    if (rows[1]?.type !== 'expand') throw new Error('expected expand')
    assert.equal(rows[1].message.content, '已经修好合计。')
    assert.equal(rows[1].errorDetail, undefined)
    assert.equal(
      rows.some((row) => row.type === 'expand' && row.message.kind === 'hint'),
      false,
    )
    assert.equal(
      rows.some((row) => row.type === 'process'),
      false,
    )
  })

  it('createImListBusy is true when any work flag is on', () => {
    const off = {
      agentBusy: false,
      ideaBusy: false,
      briefLoading: false,
    }
    assert.equal(createImListBusy(off), false)
    assert.equal(createImListBusy({ ...off, agentBusy: true }), true)
    assert.equal(createImListBusy({ ...off, ideaBusy: true }), true)
    assert.equal(createImListBusy({ ...off, briefLoading: true }), true)
    assert.equal(createImListBusy({ ...off, sendPending: true }), true)
  })

  it('createPlanToolDetail exposes update_create_plan args and receipt', () => {
    const bubble = formatToolEndMessage(
      'update_create_plan',
      '已更新这版要有（1 项）。项：记一笔。',
      false,
      '{"name":"每日花销","groups":[{"id":"g1","kind":"region","title":"主界面","items":[{"label":"记一笔"}]}]}',
    )
    const message = msg({
      id: 'plan-tool',
      role: 'assistant',
      content: bubble.narrative,
      kind: 'tool',
      detail: bubble.detail,
    })
    const detail = createPlanToolDetail(message)
    assert.ok(detail)
    assert.match(detail!, /update_create_plan/)
    assert.match(detail!, /每日花销|name/)
    assert.match(detail!, /记一笔/)
    assert.match(detail!, /Result|结果/)
    assert.equal(createPlanToolDetail({ ...message, kind: 'assistant' }), undefined)
    assert.equal(
      createPlanToolDetail({ ...message, detail: undefined }),
      undefined,
    )
  })
  it('offers the plan page after a plan write and the preview after file writes', () => {
    const toolMsg = (id: string, name: string, args: string) => {
      const bubble = formatToolEndMessage(name, '完成', false, args)
      return msg({
        id,
        role: 'assistant',
        content: bubble.narrative,
        kind: 'tool',
        detail: bubble.detail,
      })
    }
    const plan = toolMsg('t1', 'update_create_plan', '{"name":"每日花销"}')
    const write = toolMsg(
      't2',
      'write_file',
      '{"path":"index.html","content":"<p>x</p>"}',
    )
    assert.deepEqual(processPageActions([plan]), ['plan'])
    assert.deepEqual(processPageActions([plan, write]), ['plan', 'preview'])
    assert.deepEqual(processPageActions([write]), ['preview'])
    assert.deepEqual(
      processPageActions([{ ...plan, kind: 'assistant' }]),
      [],
    )
  })

  it('numbers plan and preview links across finished rows independently', () => {
    const toolMsg = (id: string, name: string, args: string) => {
      const bubble = formatToolEndMessage(name, '完成', false, args)
      return msg({
        id,
        role: 'assistant',
        content: bubble.narrative,
        kind: 'tool',
        detail: bubble.detail,
      })
    }
    const messages: ChatMessage[] = [
      msg({ id: 'u1', role: 'user', content: '做一个记账应用' }),
      toolMsg('t1', 'update_create_plan', '{"name":"记账"}'),
      msg({ id: 'a1', role: 'assistant', content: '计划已写好。' }),
      msg({ id: 'u2', role: 'user', content: '开始做第一版' }),
      toolMsg('t2', 'write_file', '{"path":"index.html","content":"<p>v1</p>"}'),
      toolMsg('t2b', 'update_create_plan', '{"items":[{"id":"i1","status":"done"}]}'),
      toolMsg('t2c', 'finish', '{"summary":"第一版做好了"}'),
      msg({ id: 'a2', role: 'assistant', content: '第一版做好了。' }),
      msg({ id: 'u3', role: 'user', content: '改一下计划并更新页面' }),
      toolMsg('t3', 'update_create_plan', '{"name":"记账 2"}'),
      toolMsg('t4', 'edit_file', '{"path":"index.html"}'),
      msg({ id: 'a3', role: 'assistant', content: '第二版做好了。' }),
    ]
    const rows = buildImRows(messages, { busy: false, awaitingUser: false })
    const map = imRowPageActions(rows, { currentEdition: 2 })
    assert.deepEqual(map.get('a1'), [{ action: 'plan', edition: 1 }])
    assert.deepEqual(map.get('a2'), [
      { action: 'plan', edition: 1 },
      { action: 'preview', edition: 1 },
    ])
    assert.deepEqual(map.get('a3'), [
      { action: 'plan', edition: 2 },
      { action: 'preview', edition: 2 },
    ])
    // Multiple plan/file bursts before a write-delivery finish stay on edition 1,
    // and never exceed currentEdition from createPlanEdition(app.createPlan).
    const capped = imRowPageActions(rows, { currentEdition: 1 })
    assert.deepEqual(capped.get('a3'), [
      { action: 'plan', edition: 1 },
      { action: 'preview', edition: 1 },
    ])
    const unsealedRows = buildImRows(
      [
        msg({ id: 'u1', role: 'user', content: '做一个记账应用' }),
        toolMsg('t1', 'update_create_plan', '{"name":"记账"}'),
        msg({ id: 'a1', role: 'assistant', content: '计划已写好。' }),
        msg({ id: 'u2', role: 'user', content: '先写页面' }),
        toolMsg('t2', 'write_file', '{"path":"index.html","content":"<p>v1</p>"}'),
        msg({ id: 'a2', role: 'assistant', content: '页面写好了。' }),
        msg({ id: 'u3', role: 'user', content: '再微调一下' }),
        toolMsg('t3', 'edit_file', '{"path":"index.html"}'),
        msg({ id: 'a3', role: 'assistant', content: '微调好了。' }),
      ],
      { busy: false, awaitingUser: false },
    )
    const unsealedMap = imRowPageActions(unsealedRows)
    assert.deepEqual(unsealedMap.get('a1'), [{ action: 'plan', edition: 1 }])
    assert.deepEqual(unsealedMap.get('a2'), [{ action: 'preview', edition: 1 }])
    assert.deepEqual(unsealedMap.get('a3'), [{ action: 'preview', edition: 1 }])
    // Running process rows are not numbered yet.
    const runningRows = buildImRows(
      [...messages, msg({ id: 'u4', role: 'user', content: '再改一版' }), toolMsg('t5', 'write_file', '{"path":"index.html"}')],
      { busy: true, awaitingUser: false },
    )
    const runningMap = imRowPageActions(runningRows, { currentEdition: 2 })
    assert.equal(runningMap.size, 3)
  })
})
