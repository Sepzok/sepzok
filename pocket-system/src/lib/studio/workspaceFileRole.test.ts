import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { setLocaleForTests } from '../i18n/runtime.ts'
import {
  workspaceFileRoleId,
  workspaceFileRoleLabel,
} from './workspaceFileRole.ts'

describe('workspaceFileRole', () => {
  it('maps the default light-app trio by basename', () => {
    setLocaleForTests('zh-CN')
    assert.equal(workspaceFileRoleId('./index.html'), 'pageFrame')
    assert.equal(workspaceFileRoleId('styles.css'), 'look')
    assert.equal(workspaceFileRoleId('src/main.js'), 'logic')
    assert.equal(workspaceFileRoleLabel('index.html'), '页面框架')
    assert.equal(workspaceFileRoleLabel('styles.css'), '外观样式')
    assert.equal(workspaceFileRoleLabel('main.js'), '交互逻辑')
  })

  it('falls back by extension when the basename is not a default file', () => {
    setLocaleForTests('zh-CN')
    assert.equal(workspaceFileRoleId('pages/settings.html'), 'page')
    assert.equal(workspaceFileRoleId('theme.css'), 'styles')
    assert.equal(workspaceFileRoleId('store.js'), 'data')
    assert.equal(workspaceFileRoleId('ui.js'), 'ui')
    assert.equal(workspaceFileRoleId('assets/hero.png'), 'picture')
    assert.equal(workspaceFileRoleId('page.data.json'), 'data')
    assert.equal(workspaceFileRoleId('page.theme.json'), 'look')
    assert.equal(workspaceFileRoleLabel('notes.md'), '')
  })

  it('maps task plan and spec paths', () => {
    setLocaleForTests('zh-CN')
    assert.equal(workspaceFileRoleId('plans/1.md'), 'plan')
    assert.equal(workspaceFileRoleId('plan/1.md'), 'plan')
    assert.equal(workspaceFileRoleId('./plans/2.md'), 'plan')
    assert.equal(workspaceFileRoleId('plan.md'), 'spec')
    assert.equal(workspaceFileRoleLabel('plans/1.md'), '任务计划')
    assert.equal(workspaceFileRoleLabel('plan.md'), '蓝图')
  })

  it('uses English role labels', () => {
    setLocaleForTests('en')
    assert.equal(workspaceFileRoleLabel('index.html'), 'page layout')
    assert.equal(workspaceFileRoleLabel('styles.css'), 'visual style')
    assert.equal(workspaceFileRoleLabel('main.js'), 'interactions')
    assert.equal(workspaceFileRoleLabel('plans/1.md'), 'the plan')
    assert.equal(workspaceFileRoleLabel('plan.md'), 'the blueprint')
    setLocaleForTests('zh-CN')
  })
})
