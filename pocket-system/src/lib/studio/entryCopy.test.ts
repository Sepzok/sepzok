import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { LAUNCHER_DOCK_SLOTS } from '../launcher/dockSlots.ts'

const here = dirname(fileURLToPath(import.meta.url))

const FORBIDDEN_ENTRY = [
  '日常管理',
  '专用应用',
  '日常项目',
  '做应用',
  '编写',
  '创建',
  '编程',
  '创作',
]

describe('project / light-app entry copy', () => {
  it('dock labels are 项目 then 按住说话 (no create slot)', () => {
    assert.equal(LAUNCHER_DOCK_SLOTS[0]?.labelKey, 'chrome.dock.project')
    assert.equal(LAUNCHER_DOCK_SLOTS[1]?.labelKey, 'chrome.dock.holdToTalk')
    assert.equal(
      LAUNCHER_DOCK_SLOTS.some((s) => s.labelKey === 'chrome.dock.create'),
      false,
    )
    const zh = readFileSync(
      join(here, '../i18n/locales/zh-CN/chrome.ts'),
      'utf8',
    )
    assert.match(zh, /'chrome\.dock\.project': '项目'/)
    assert.doesNotMatch(zh, /'chrome\.dock\.create'/)
    for (const bad of FORBIDDEN_ENTRY) {
      assert.doesNotMatch(
        zh,
        new RegExp(`'chrome\\.dock\\.project': '[^']*${bad}`),
      )
    }
  })

  it('settings groups use 项目 / 轻应用 not forbidden entry titles', () => {
    const zh = readFileSync(
      join(here, '../i18n/locales/zh-CN/settings.ts'),
      'utf8',
    )
    assert.match(zh, /'settings\.studioHarness\.group\.project': '项目'/)
    assert.match(zh, /'settings\.studioHarness\.group\.lightApp': '轻应用'/)
    assert.match(zh, /'settings\.studioHarness\.surface\.app': '轻应用'/)
    assert.doesNotMatch(zh, /'settings\.studioHarness\.surface\.app': '做应用'/)
    assert.doesNotMatch(
      zh,
      /'settings\.studioHarness\.group\.(project|lightApp)': '(日常|专用)/,
    )
  })

  it('chats list title stays 轻应用 (list surface, not dock create)', () => {
    const zh = readFileSync(
      join(here, '../i18n/locales/zh-CN/library.ts'),
      'utf8',
    )
    const en = readFileSync(
      join(here, '../i18n/locales/en/library.ts'),
      'utf8',
    )
    assert.match(zh, /'library\.chats\.title': '轻应用'/)
    assert.match(en, /'library\.chats\.title': 'Light apps'/)
    assert.doesNotMatch(zh, /'library\.chats\.title': '对话'/)
    assert.doesNotMatch(en, /'library\.chats\.title': 'Chats'/)
  })
})

