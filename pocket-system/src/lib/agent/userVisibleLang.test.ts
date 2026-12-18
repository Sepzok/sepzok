import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { AGENT_SYSTEM_PROMPT } from '../systemPrompt.ts'
import { setLocaleForTests, getLocale } from '../i18n/runtime.ts'
import { MINICPM_AGENT_SYSTEM_PROMPT } from './prompts/minicpmAgent.ts'
import { MINICPM2B_AGENT_SYSTEM_PROMPT } from './prompts/minicpm2bAgent.ts'
import { appWorkHint, minicpm2bWorkHint, minicpmWorkHint } from './runners/hints.ts'
import type { WorkspaceState } from './tools.ts'
import {
    USER_VISIBLE_LANG_MARKER,
    USER_VISIBLE_LANG_MARKER_EN,
    USER_VISIBLE_LANG_RULE,
    USER_VISIBLE_LANG_RULE_EN,
    appendUserVisibleLangLine,
    buildUserVisibleLangLine,
} from './userVisibleLang.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

describe('userVisibleLang', () => {
  it('keeps a locale-free rule in the fixed system prefix', () => {
    assert.match(AGENT_SYSTEM_PROMPT, new RegExp(USER_VISIBLE_LANG_RULE))
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /用户用中文交流/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /用中文直接回答/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /界面是 zh-CN|界面是 en/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /USER_VISIBLE_LANG_MARKER/)
  })

  it('forbids finish.summary from teaching host chrome buttons', () => {
    assert.match(AGENT_SYSTEM_PROMPT, /不要教用户点「改应用」/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT, /点「改应用」用自然语言/)
    assert.match(read('prompts/appAgent.en.ts'), /must not tell the user to tap Edit app/)
  })

  it('keeps a second stable English system prompt in a sibling file', () => {
    assert.match(read('prompts/appAgent.en.ts'), /export const AGENT_SYSTEM_PROMPT_EN/)
    assert.match(read('prompts/appAgent.en.ts'), /You are Sepzok/)
    assert.match(read('prompts/appAgent.en.ts'), /USER_VISIBLE_LANG_RULE_EN/)
    assert.doesNotMatch(read('prompts/appAgent.ts'), /AGENT_SYSTEM_PROMPT_EN/)
    assert.doesNotMatch(read('userVisibleLang.ts'), /AGENT_SYSTEM_PROMPT/)
    assert.doesNotMatch(read('prompts/appAgent.en.ts'), /界面是 en/)
  })

  it('puts the locale line on the current user turn, not unshifted system', () => {
    const loop = read('kernel/runToolLoop.ts')
    assert.match(loop, /appendUserVisibleLangLine\(/)
    assert.match(loop, /recordLlmUserTurn\(userText\)/)
    assert.doesNotMatch(loop, /unshift\(/)
    const line = buildUserVisibleLangLine('en')
    assert.match(line, new RegExp(USER_VISIBLE_LANG_MARKER_EN.replace(/[[\]]/g, '\\$&')))
    assert.match(line, /UI locale is en/)
    assert.doesNotMatch(line, /界面是/)
    assert.match(line, /set_meta\.name/)
    assert.match(buildUserVisibleLangLine('zh-CN'), /界面是 zh-CN/)
    const once = appendUserVisibleLangLine('Make a ledger', 'en')
    assert.match(once, /Make a ledger/)
    assert.match(once, /UI locale is en/)
    assert.doesNotMatch(once, /界面是/)
    assert.equal(appendUserVisibleLangLine(once, 'en'), once)
  })

  it('names set_meta.name as user-visible copy', () => {
    assert.match(USER_VISIBLE_LANG_RULE, /set_meta\.name/)
    assert.match(USER_VISIBLE_LANG_RULE_EN, /set_meta\.name/)
    assert.match(USER_VISIBLE_LANG_RULE, /中间助手消息/)
    assert.match(USER_VISIBLE_LANG_RULE_EN, /streamed assistant text/)
    assert.match(USER_VISIBLE_LANG_RULE, /不要发助手消息/)
    assert.match(USER_VISIBLE_LANG_RULE_EN, /omit assistant text/)
    assert.match(buildUserVisibleLangLine('zh-CN'), /中间助手消息/)
    assert.match(buildUserVisibleLangLine('en'), /streamed assistant text/)
    assert.match(read('prompts/appAgent.ts'), /名称和图标只写在计划上/)
    assert.match(read('prompts/appAgent.en.ts'), /Name and icon belong on the plan/)
    assert.match(read('prompts/appAgent.ts'), /中间助手消息/)
    assert.match(read('prompts/appAgent.en.ts'), /Streamed assistant text/)
  })

  it('work hints no longer force Chinese replies', () => {
    const hints = read('runners/hints.ts')
    assert.doesNotMatch(hints, /直接中文回答/)
    assert.match(hints, /用户可见语言/)
    assert.match(hints, /user-visible language/)
  })

  it('English workspace hint stays English', () => {
    const prev = getLocale()
    setLocaleForTests('en')
    try {
      const hint = appWorkHint(
        {
          files: { 'index.html': '<main></main>' },
          meta: { name: 't', description: '', entry: 'index.html' },
        } as unknown as WorkspaceState,
        2048,
      )
      assert.match(hint, /\[Workspace\]/)
      assert.doesNotMatch(hint, /工作区提示|先骨架|任务计划|用户可见清单/)
      const discuss = appWorkHint(
        {
          files: { 'index.html': '<main></main>' },
          meta: { name: 't', description: '', entry: 'index.html' },
          ideaDiscussActive: true,
        } as unknown as WorkspaceState,
        2048,
      )
      assert.match(discuss, /update_idea/)
      assert.doesNotMatch(discuss, /one pass|usable first version/)
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('MiniCPM on-device prompt stays short and does not lock Chinese', () => {
    assert.doesNotMatch(MINICPM_AGENT_SYSTEM_PROMPT, /用户中文/)
    assert.ok(MINICPM_AGENT_SYSTEM_PROMPT.length <= 1800)
    assert.match(MINICPM_AGENT_SYSTEM_PROMPT, /<style>/)
    assert.match(MINICPM_AGENT_SYSTEM_PROMPT, /\.\/styles\.css/)
    assert.match(MINICPM_AGENT_SYSTEM_PROMPT, /\.\/main\.js/)
  })

  it('MiniCPM work hint stays off the light-app tool list', () => {
    const prev = getLocale()
    setLocaleForTests('zh-CN')
    try {
      const hint = minicpmWorkHint(
        {
          files: { 'index.html': '<main></main>' },
          meta: { name: 't', description: '', entry: 'index.html' },
        } as unknown as WorkspaceState,
        512,
      )
      assert.match(hint, /独立网页/)
      assert.match(hint, /styles\.css/)
      assert.doesNotMatch(hint, /grep_file|edit_file|先骨架/)
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('MiniCPM 2B follow-up hint keeps current files and skips tools', () => {
    const prev = getLocale()
    setLocaleForTests('zh-CN')
    try {
      const hint = minicpm2bWorkHint(
        {
          files: {
            'index.html': '<!doctype html><button id="startBtn">开始</button>',
            'styles.css': '#startBtn{background:#2563eb}',
            'main.js': 'void 0',
          },
          meta: { name: 't', description: '', entry: 'index.html' },
        } as unknown as WorkspaceState,
        512,
      )
      assert.match(hint, /只改用户要的那一处/)
      assert.match(hint, /当前文件/)
      assert.doesNotMatch(hint, /#2563eb/)
      assert.doesNotMatch(hint, /write_file/)
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('MiniCPM 2B on-device prompt allows fenced files and stays short', () => {
    assert.match(MINICPM2B_AGENT_SYSTEM_PROMPT, /围栏/)
    assert.doesNotMatch(MINICPM2B_AGENT_SYSTEM_PROMPT, /不要在对话里贴/)
    assert.doesNotMatch(MINICPM2B_AGENT_SYSTEM_PROMPT, /<function/)
    assert.doesNotMatch(MINICPM2B_AGENT_SYSTEM_PROMPT, /write_file/)
    assert.ok(MINICPM2B_AGENT_SYSTEM_PROMPT.length <= 1800)
  })
})
