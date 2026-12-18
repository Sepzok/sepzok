import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  applyAppSpecPatch,
  appSpecHasBody,
  appSpecLooksLikeSourceDump,
  formatAppSpecText,
  mergeAppSpecFromRun,
  parseAppSpec,
} from './appSpec.ts'
import { seedCreatePlan, applyCreatePlanUpdate } from './createPlan.ts'

describe('appSpec', () => {
  it('formats name, purpose, and features without source paths', () => {
    const spec = parseAppSpec({
      name: '负压气球',
      purpose: '按住吸气、松开下沉的小游戏',
      features: ['按住吸气', '松手下落'],
    })
    assert.equal(
      formatAppSpecText(spec),
      '负压气球\n按住吸气、松开下沉的小游戏\n按住吸气\n松手下落',
    )
    assert.equal(appSpecLooksLikeSourceDump(formatAppSpecText(spec) || ''), false)
    assert.equal(appSpecHasBody(spec), true)
    assert.equal(appSpecHasBody(undefined), false)
    assert.equal(appSpecHasBody({}), false)
  })

  it('strips tool names and file paths from patched lines', () => {
    const next = applyAppSpecPatch(undefined, {
      purpose: '先 write_file index.html 再改 main.js',
      usage: '按住屏幕',
    })
    assert.ok(next)
    assert.doesNotMatch(next.purpose || '', /write_file|index\.html|main\.js/)
    assert.equal(next.usage, '按住屏幕')
    assert.equal(appSpecLooksLikeSourceDump('write_file index.html'), true)
  })

  it('merges completed this-run items and skips source dumps', () => {
    const seeded = seedCreatePlan({ text: '气球负压收集' })
    assert.ok(seeded)
    const plan = applyCreatePlanUpdate(seeded, {
      replace: true,
      items: [
        { label: '按住屏幕上浮', status: 'done' },
        { label: '松手下落', status: 'dropped' },
      ],
      name: '负压气球',
    })
    const spec = mergeAppSpecFromRun({
      plan,
      name: '负压气球',
    })
    assert.ok(spec)
    assert.equal(spec.name, '负压气球')
    assert.ok(spec.features?.includes('按住屏幕上浮'))
    assert.ok(spec.outOfScope?.includes('松手下落'))
    assert.doesNotMatch(formatAppSpecText(spec) || '', /index\.html|write_file/)
  })
})
