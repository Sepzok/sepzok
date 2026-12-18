import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

describe('preview to run tip', () => {
  it('does not remind again when the real app opens', () => {
    const zh = readFileSync(join(here, '../i18n/locales/zh-CN/studio.ts'), 'utf8')
    const en = readFileSync(join(here, '../i18n/locales/en/studio.ts'), 'utf8')
    const run = readFileSync(join(here, '../../views/RunView.tsx'), 'utf8')
    const app = readAppSource()
    const swipe = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    const float = readFileSync(join(here, '../../components/PreviewFloatWindow.tsx'), 'utf8')
    const expense = readFileSync(
      join(here, '../../../e2e/guided-docs/flows/create-expense/index.js'),
      'utf8',
    )

    assert.match(zh, /当前为预览，填写的内容不会保留到正式使用/)
    assert.match(en, /this is a test — entries won't carry over/i)
    assert.match(float, /studio\.preview\.trialHint/)
    assert.doesNotMatch(float, /markPreviewTrialUsed/)

    assert.doesNotMatch(zh, /刚才是测试/)
    assert.doesNotMatch(zh, /studio\.tip\.previewToRun/)
    assert.doesNotMatch(en, /That was a test/)
    assert.doesNotMatch(en, /studio\.tip\.previewToRun/)
    assert.doesNotMatch(run, /previewToRun/)
    assert.doesNotMatch(app, /previewToRun|shouldOfferPreviewToRunTip/)
    assert.doesNotMatch(swipe, /previewToRun/)
    assert.doesNotMatch(expense, /previewToRun/)
  })
})
