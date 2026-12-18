import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { orderJsFilesForInline } from '../runtime.ts'
import { parseActBlocks, stripActBlocks, listSkillIds } from './shensui-ban/act.js'
import { argsForSkill, inferDirectAct } from './shensui-ban/direct.js'
import { createListenHold } from './shensui-ban/listen-hold.js'
import { buildLlmMessages, completedHistory } from './shensui-ban/llm-messages.js'

const root = dirname(fileURLToPath(import.meta.url))

describe('shensui-ban act parse', () => {
  it('parses one remind act and strips the tag', () => {
    const raw =
      '好，十分钟后叫你。\n<act skill="remind">{"inMinutes":10,"title":"开会"}</act>'
    const acts = parseActBlocks(raw)
    assert.equal(acts.length, 1)
    assert.equal(acts[0].skill, 'remind')
    assert.equal(acts[0].args.inMinutes, 10)
    assert.equal(acts[0].args.title, '开会')
    assert.equal(stripActBlocks(raw), '好，十分钟后叫你。')
  })

  it('keeps unknown skill as an error row', () => {
    const acts = parseActBlocks('<act skill="browser">{"url":"x"}</act>')
    assert.equal(acts.length, 1)
    assert.equal(acts[0].skill, 'browser')
    assert.match(String(acts[0].error || ''), /没有这项本事/)
  })

  it('flags broken JSON', () => {
    const acts = parseActBlocks('<act skill="note">{nope}</act>')
    assert.equal(acts[0].error, '动作参数不是合法 JSON')
  })

  it('lists the five phone skills', () => {
    assert.deepEqual(listSkillIds(), ['remind', 'alert', 'note', 'search', 'speak'])
  })
})

describe('shensui-ban files', () => {
  it('keeps a stable system prefix and local storage prefix', () => {
    const main = readFileSync(join(root, 'shensui-ban/main.js'), 'utf8')
    assert.match(main, /pocket-shensui-ban-/)
    assert.match(main, /你是随身办/)
    assert.match(main, /SKILL_STATUS_MARK/)
    assert.match(main, /已记下/)
    assert.match(main, /const raw = String\(full/)
    assert.match(main, /sepzok\.ai\.chatStream/)
    assert.match(main, /from '\.\/llm-messages\.js'/)
    assert.match(main, /from '\.\/skills\.js'/)
    assert.doesNotMatch(main, /import \{\s*$/m)
    assert.match(main, /createListenHold/)
    const html = readFileSync(join(root, 'shensui-ban/index.html'), 'utf8')
    assert.doesNotMatch(html, /type=["']module["']/)
    assert.match(html, /<script src="\.\/act\.js">[\s\S]*<script src="\.\/main\.js">/)
    assert.deepEqual(
      orderJsFilesForInline(html, [
        ['main.js', ''],
        ['skills.js', ''],
        ['act.js', ''],
        ['direct.js', ''],
        ['listen-hold.js', ''],
        ['llm-messages.js', ''],
      ]).map(([p]) => p),
      ['act.js', 'direct.js', 'listen-hold.js', 'llm-messages.js', 'skills.js', 'main.js'],
    )
    assert.doesNotMatch(main, /FIXED_SYSTEM \+ ['"]\\n说话方式/)
    assert.doesNotMatch(main, /sk-[A-Za-z0-9]/)
    assert.doesNotMatch(main, /OPENAI_API_KEY/)
  })

  it('probes search only from sepzok.web.search', () => {
    const skills = readFileSync(join(root, 'shensui-ban/skills.js'), 'utf8')
    const start = skills.indexOf('export function probeSkills')
    const end = skills.indexOf('export function skillStatusLines')
    const probe = skills.slice(start, end)
    assert.match(probe, /p\.web && typeof p\.web\.search === 'function'/)
    assert.doesNotMatch(probe, /capability\.invoke/)
  })

  it('schedules user reminders as persist tray notifications', () => {
    const skills = readFileSync(join(root, 'shensui-ban/skills.js'), 'utf8')
    assert.match(skills, /mode:\s*['"]persist['"]/)
  })
})

describe('shensui-ban llm messages', () => {
  const fixed = '你是随身办。'

  it('drops in-flight assistant and does not duplicate the current user', () => {
    const payload = buildLlmMessages({
      fixedSystem: fixed,
      userText: '十分钟后提醒我开会',
      status: '说话方式：利落\n随身办·本事状态\n搜索：未授权',
      messages: [
        { role: 'user', content: '十分钟后提醒我开会' },
        { role: 'assistant', content: '', streaming: true },
      ],
    })
    assert.equal(payload[0].content, fixed)
    assert.equal(payload.filter((m) => m.role === 'user').length, 1)
    assert.equal(payload[payload.length - 1].content, '十分钟后提醒我开会')
    assert.equal(payload.some((m) => m.role === 'assistant'), false)
    assert.match(payload[payload.length - 2].content, /说话方式：利落/)
  })

  it('keeps completed turns and strips act tags from history', () => {
    const payload = buildLlmMessages({
      fixedSystem: fixed,
      userText: '再记一条',
      messages: [
        { role: 'user', content: '先记这个' },
        { role: 'assistant', content: '好。\n<act skill="note">{"text":"x"}</act>' },
        { role: 'user', content: '再记一条' },
      ],
    })
    const hist = payload.filter((m) => m.role !== 'system')
    assert.deepEqual(hist.map((m) => m.content), ['先记这个', '好。', '再记一条'])
  })

  it('completedHistory ignores receipts and streaming rows', () => {
    assert.equal(
      completedHistory([
        { role: 'user', content: 'a' },
        { role: 'assistant', content: 'b', kind: 'receipt' },
        { role: 'assistant', content: '', streaming: true },
      ]).length,
      1,
    )
  })
})

describe('shensui-ban listen hold', () => {
  it('lets pointerup stop a session that has not attached yet', async () => {
    const hold = createListenHold()
    const gen = hold.begin()
    const cancelled = { cancel() { cancelled.n += 1 }, n: 0, stop() { return { text: '迟到' } } }
    assert.equal(hold.requestStop(), null)
    const pending = hold.attach(cancelled, gen)
    assert.equal(pending, cancelled)
    assert.equal(cancelled.n, 0)
  })

  it('drops a stale session after cancel', () => {
    const hold = createListenHold()
    const gen = hold.begin()
    const session = { cancel() { session.n += 1 }, n: 0 }
    hold.requestCancel()
    assert.equal(hold.attach(session, gen), 'dropped')
    assert.equal(session.n, 1)
  })

  it('cancels an attached session when a new hold begins', () => {
    const hold = createListenHold()
    const gen = hold.begin()
    const first = { cancel() { first.n += 1 }, n: 0, stop() { return { text: '旧' } } }
    assert.equal(hold.attach(first, gen), null)
    hold.begin()
    assert.equal(first.n, 1)
    assert.equal(hold.requestStop(), null)
  })
})

describe('shensui-ban direct acts', () => {
  it('infers remind / note / search from typed lines', () => {
    assert.equal(inferDirectAct('十分钟后提醒我开会').skill, 'remind')
    assert.equal(inferDirectAct('十分钟后提醒我开会').args.inMinutes, 10)
    assert.equal(inferDirectAct('记下买菜').skill, 'note')
    assert.equal(inferDirectAct('帮我搜一下附近的雨').args.query, '附近的雨')
  })

  it('does not treat a chip label as the note body', () => {
    assert.equal(argsForSkill('note', '记下刚才的事', '开会改到三点').text, '开会改到三点')
    assert.equal(argsForSkill('search', '帮我搜一下', '高铁票').query, '高铁票')
    assert.equal(inferDirectAct('记下刚才的事', '开会改到三点').args.text, '开会改到三点')
    assert.equal(inferDirectAct('帮我搜一下', '高铁票').args.query, '高铁票')
  })
})
