import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseRefreshedNextSteps } from './refreshNextSteps.ts'

describe('parseRefreshedNextSteps', () => {
  it('parses JSON array wrapped in markdown code fences and excludes previous suggestions', () => {
    const raw = '```json\n["换配色", "增加搜索框", "支持导出表格", "加一个深色模式"]\n```'
    const out = parseRefreshedNextSteps(raw, ['换配色'], 'zh-CN')
    assert.deepEqual(out, ['增加搜索框', '支持导出表格'])
  })

  it('filters out tool names and file paths', () => {
    const raw = '["edit_file 改一下", "看看 index.html", "把按钮调大一点"]'
    const out = parseRefreshedNextSteps(raw, [], 'zh-CN')
    assert.deepEqual(out, ['把按钮调大一点'])
  })

  it('returns empty array on malformed or fully duplicate output', () => {
    assert.deepEqual(parseRefreshedNextSteps('not json', [], 'zh-CN'), [])
    assert.deepEqual(
      parseRefreshedNextSteps('["Try dark mode"]', ['try dark mode'], 'en'),
      [],
    )
  })
})
