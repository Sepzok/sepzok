import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AGENT_SYSTEM_PROMPT } from '../prompts/appAgent.ts'
import { AGENT_SYSTEM_PROMPT_EN } from '../prompts/appAgent.en.ts'
import { hostAssistantSystemPrompt } from '../../hostAssistant/prompt.ts'
import { hostAssistantTools } from '../../hostAssistant/tools.ts'
import { AGENT_TOOL_DESCRIPTIONS_EN } from './schemaLocale.ts'
import { FINISH_TOOL } from './finishTool.ts'
import {
  FINISH_NEXT_STEP_ASK_EN,
  FINISH_NEXT_STEP_ASK_ZH,
  FINISH_NEXT_STEP_DISPLAY_EN,
  FINISH_NEXT_STEP_DISPLAY_ZH,
  FINISH_NEXT_STEPS_MAX,
  NEXT_STEP_CHIP_FONT_REM,
  NEXT_STEP_CHIP_PAD_PX,
  NEXT_STEP_CHIP_ROW_PAD_PX,
  NEXT_STEP_CHIP_SHEET_PX,
  finishNextStepContainsToolOrPath,
  normalizeFinishNextSteps,
} from './finishNextSteps.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('normalizeFinishNextSteps', () => {
  it('keeps valid short unique steps', () => {
    assert.deepEqual(
      normalizeFinishNextSteps(['改一下配色', '加一条示例数据'], {
        summary: '记账页已就绪',
        locale: 'zh-CN',
      }),
      ['改一下配色', '加一条示例数据'],
    )
  })

  it('truncates to three items', () => {
    const steps = ['一', '二', '三', '四']
    assert.equal(normalizeFinishNextSteps(steps)?.length, FINISH_NEXT_STEPS_MAX)
  })

  it('drops duplicates case-insensitively', () => {
    assert.deepEqual(
      normalizeFinishNextSteps(['继续优化', '继续优化', '继续优化'], {
        locale: 'zh-CN',
      }),
      ['继续优化'],
    )
  })

  it('drops empty and non-array input', () => {
    assert.equal(normalizeFinishNextSteps(['', '  '], { locale: 'zh-CN' }), undefined)
    assert.equal(normalizeFinishNextSteps(null, { locale: 'zh-CN' }), undefined)
  })

  it('keeps a sentence longer than the chip line', () => {
    const sentence = '一'.repeat(FINISH_NEXT_STEP_DISPLAY_ZH + 12)
    assert.deepEqual(normalizeFinishNextSteps([sentence], { locale: 'zh-CN' }), [
      sentence,
    ])
  })

  it('asks the model for slightly less than the chip line', () => {
    const textPx =
      NEXT_STEP_CHIP_SHEET_PX - NEXT_STEP_CHIP_ROW_PAD_PX * 2 - NEXT_STEP_CHIP_PAD_PX * 2
    const fontPx = NEXT_STEP_CHIP_FONT_REM * 16
    assert.equal(FINISH_NEXT_STEP_DISPLAY_ZH, Math.floor(textPx / fontPx))
    assert.equal(FINISH_NEXT_STEP_DISPLAY_EN, Math.floor(textPx / (fontPx * 0.5)))
    assert.ok(FINISH_NEXT_STEP_ASK_ZH < FINISH_NEXT_STEP_DISPLAY_ZH)
    assert.ok(FINISH_NEXT_STEP_ASK_EN < FINISH_NEXT_STEP_DISPLAY_EN)
    assert.equal(FINISH_NEXT_STEP_DISPLAY_ZH - FINISH_NEXT_STEP_ASK_ZH, 2)
    assert.equal(FINISH_NEXT_STEP_DISPLAY_EN - FINISH_NEXT_STEP_ASK_EN, 4)
  })

  it('drops tool names and file paths', () => {
    assert.equal(
      normalizeFinishNextSteps(['请先 check_preview', '改 index.html'], {
        locale: 'zh-CN',
      }),
      undefined,
    )
    assert.equal(finishNextStepContainsToolOrPath('write_file 一下'), true)
    assert.equal(finishNextStepContainsToolOrPath('改样式'), false)
  })

  it('drops steps equal to summary', () => {
    assert.equal(
      normalizeFinishNextSteps(['本月合计已加上'], {
        summary: '本月合计已加上',
        locale: 'zh-CN',
      }),
      undefined,
    )
  })
})

describe('follow-up length follows the chip', () => {
  it('keeps the line budget tied to the chip insets', () => {
    const home = readFileSync(
      join(here, '../../../styles/library/library-apps-icons.css'),
      'utf8',
    )
    assert.match(
      home,
      new RegExp(`padding:\\s*2px ${NEXT_STEP_CHIP_ROW_PAD_PX}px 6px`),
    )
    assert.match(home, new RegExp(`padding:\\s*8px ${NEXT_STEP_CHIP_PAD_PX}px`))
    assert.match(home, new RegExp(`font-size:\\s*${NEXT_STEP_CHIP_FONT_REM}rem`))
    // Composer chips may wrap into multiple rows; do not force a single-line scroll row.
    assert.doesNotMatch(
      home,
      /\.host-voice-chat-empty-suggestions\.is-above-composer\s*\{[^}]*flex-wrap:\s*nowrap/s,
    )
    assert.doesNotMatch(
      home,
      /\.host-voice-chat-empty-suggestions\.is-above-composer\s*\{[^}]*overflow-x:\s*auto/s,
    )
    assert.match(
      home,
      /\.is-sentence \.host-voice-chat-empty-chip-label\s*\{[^}]*text-overflow:\s*ellipsis/s,
    )
    assert.match(
      home,
      /\.is-sentence \.host-voice-chat-empty-chip-label\s*\{[^}]*white-space:\s*nowrap/s,
    )
    const studio = readFileSync(
      join(here, '../../../styles/studio/studio-ask-hud.css'),
      'utf8',
    )
    assert.match(
      studio,
      /studio-finish-next-step-btn\s*\{[^}]*text-overflow:\s*ellipsis/s,
    )
  })

  it('tells the model the shorter limit', () => {
    const zh = `不超过 ${FINISH_NEXT_STEP_ASK_ZH} 个字`
    const en = `at most ${FINISH_NEXT_STEP_ASK_EN} characters`
    assert.match(hostAssistantSystemPrompt(), new RegExp(zh))
    const suggest = hostAssistantTools().find(
      (tool) => tool.function.name === 'suggest_next_steps',
    )
    assert.match(suggest?.function.description ?? '', new RegExp(zh))
    assert.match(
      String((suggest?.function.parameters.properties as { steps: { description: string } }).steps.description),
      new RegExp(zh),
    )
    assert.match(FINISH_TOOL.function.description, new RegExp(zh))
    assert.match(
      String(FINISH_TOOL.function.parameters.properties.next_steps.description),
      new RegExp(zh),
    )
    assert.match(AGENT_SYSTEM_PROMPT, new RegExp(zh))
    assert.match(AGENT_TOOL_DESCRIPTIONS_EN.finish, new RegExp(en))
    assert.match(AGENT_SYSTEM_PROMPT_EN, new RegExp(en))
  })
})