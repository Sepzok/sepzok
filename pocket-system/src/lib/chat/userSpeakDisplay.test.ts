import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getLocale, setLocaleForTests } from '../i18n/runtime.ts'
import {
  leftoverUserSpeakSpans,
  shouldHideUserSpeakFromLive,
  speakAssistantDisplay,
  speakForDialog,
  speakForLive,
  isOffLocaleUserSpeak,
} from './userSpeakDisplay.ts'

describe('userSpeakDisplay', () => {
  it('rewrites file paths and standalone js/css for dialog', () => {
    setLocaleForTests('zh-CN')
    const spoken = speakForDialog('改了 index.html 和 styles.css')
    assert.match(spoken, /页面框架/)
    assert.match(spoken, /外观样式/)
    assert.doesNotMatch(spoken, /index\.html|styles\.css|\.html|\.css/i)
    assert.equal(speakForDialog('先写 plans/1.md'), '先写 任务计划')
    assert.equal(speakForDialog('对照 plan.md'), '对照 蓝图')
    assert.equal(speakForDialog('也可以看 plan/1.md'), '也可以看 任务计划')
    assert.equal(speakForDialog('改 js 和 css'), '改 脚本 和 样式')
    assert.equal(speakForDialog('正在探页…'), '正在查看预览…')
    assert.doesNotMatch(speakForDialog('已探页'), /探页/)
    assert.match(speakForDialog('HTML5 也能用'), /HTML5/)
    assert.doesNotMatch(speakForDialog('改 `main.js`'), /main\.js|`/)
  })

  it('rewrites tool ids in a sentence', () => {
    setLocaleForTests('zh-CN')
    const spoken = speakForDialog('先 write_file 再 check_preview')
    assert.match(spoken, /写入文件/)
    assert.match(spoken, /预览检查/)
    assert.doesNotMatch(spoken, /write_file|check_preview/)
  })

  it('does not rewrite user bubbles', () => {
    setLocaleForTests('zh-CN')
    assert.equal(
      speakAssistantDisplay('user', '改一下 index.html'),
      '改一下 index.html',
    )
    assert.equal(
      speakAssistantDisplay('assistant', '改一下 index.html'),
      '改一下 页面框架 (改一下 index.html)',
    )
  })

  it('appends original in parentheses only when rewrite changes the line', () => {
    setLocaleForTests('zh-CN')
    assert.equal(speakAssistantDisplay('assistant', '先搭记账列表'), '先搭记账列表')
    const rewritten = speakAssistantDisplay('assistant', '先写 plans/1.md')
    assert.match(rewritten, /^先写 任务计划 \(/)
    assert.match(rewritten, /plans\/1\.md\)/)
    assert.equal(speakForLive('先写 plans/1.md'), '先写 任务计划')
  })

  it('keeps storage-shaped input untouched by returning a new string', () => {
    setLocaleForTests('zh-CN')
    const stored = '正在写入 plans/1.md'
    const spoken = speakForDialog(stored)
    assert.equal(stored, '正在写入 plans/1.md')
    assert.equal(spoken, '正在写入 任务计划')
  })

  it('hides leftover-heavy lines from live only', () => {
    setLocaleForTests('zh-CN')
    assert.equal(speakForLive('正在写交互逻辑'), '正在写交互逻辑')
    assert.equal(shouldHideUserSpeakFromLive('正在写交互逻辑'), false)

    const notes = speakForDialog('正在写入 notes.md')
    assert.match(notes, /notes\.md/)
    assert.equal(speakForLive('正在写入 notes.md'), '')
    assert.equal(shouldHideUserSpeakFromLive(notes), true)

    const platform = speakForDialog('正在读取平台示例 webgl-cc0-hdri-world')
    assert.match(platform, /webgl-cc0-hdri-world/)
    assert.equal(speakForLive('正在读取平台示例 webgl-cc0-hdri-world'), '')
    assert.ok(leftoverUserSpeakSpans(platform).includes('webgl-cc0-hdri-world'))
  })

  it('hides off-locale assistant asides without translating them', () => {
    const prev = getLocale()
    try {
      setLocaleForTests('zh-CN')
      const enAside = "I'll check the workspace first, then draft the plan."
      assert.equal(isOffLocaleUserSpeak(enAside), true)
      assert.equal(speakForLive(enAside), '')
      assert.equal(speakForDialog(enAside), enAside)
      assert.doesNotMatch(speakForDialog(enAside), /工作区|计划/)
      assert.equal(isOffLocaleUserSpeak('先搭记账列表'), false)
      assert.equal(speakForLive('先搭记账列表'), '先搭记账列表')

      setLocaleForTests('en')
      assert.equal(isOffLocaleUserSpeak(enAside), false)
      assert.equal(speakForLive(enAside), enAside)
      assert.equal(isOffLocaleUserSpeak('先搭记账列表'), true)
      assert.equal(speakForLive('先搭记账列表'), '')
    } finally {
      setLocaleForTests(prev)
    }
  })

  it('uses English role labels', () => {
    setLocaleForTests('en')
    const spoken = speakForDialog('Update index.html and plans/1.md')
    assert.match(spoken, /page layout/)
    assert.match(spoken, /the plan/)
    assert.doesNotMatch(spoken, /index\.html|plans\/1\.md/)
    setLocaleForTests('zh-CN')
  })
})
