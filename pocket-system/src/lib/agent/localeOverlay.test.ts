import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { AGENT_SYSTEM_PROMPT_EN } from './prompts/appAgent.en.ts'
import { MINICPM_AGENT_SYSTEM_PROMPT_EN } from './prompts/minicpmAgent.en.ts'
import {
  getOfficialHarnessPack,
  localizeOfficialHarnessPack,
  OFFICIAL_HARNESS_IDS,
  ON_DEVICE_PROMPT_MAX_CHARS,
  officialPackForStudioMode,
} from './harnessPacks/index.ts'
import {
  PLATFORM_EXAMPLE_IDS,
  formatPlatformExample,
  readPlatformExample,
} from './platform-examples/catalog.ts'
import { overlayConstraintLocale, overlayExampleLocale, overlayWorkflowLocale } from './localeOverlay.ts'
import { CONSTRAINT_COPY_EN } from './constraints/constraintCopy.en.ts'
import { BUILTIN_CONSTRAINTS } from './constraints/registry.ts'
import { PLATFORM_EXAMPLE_LOCALE_EN } from './platform-examples/localeMeta.ts'
import { EN_PLATFORM_EXAMPLE_BODIES } from './platform-examples/enBodies.generated.ts'
import { EN_WORKFLOWS } from './constraints/enWorkflows.generated.ts'
import { OFFICIAL_TEMPLATE_LOCALE_EN } from './officialTemplateLocale.ts'
import { OFFICIAL_TEMPLATES } from '../officialTemplates/catalog.ts'
import { toolsForPack } from './tools/schemas.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('English Agent material overlay', () => {
  it('keeps animated outcomes consistent in both official light-app prompts', () => {
    const zh = officialPackForStudioMode('app', 'zh-CN').systemPrompt
    const en = officialPackForStudioMode('app', 'en').systemPrompt
    assert.match(zh, /随机结果只生成一次.*画面、文字、历史和计数/)
    assert.match(en, /sample the outcome once.*visuals, text, history and counters/)
    assert.match(zh, /CSS 关键帧.*清理.*覆盖.*最终姿态/)
    assert.match(en, /CSS keyframes.*cleanup.*override.*final pose/)
    assert.match(zh, /重复和变化.*动画结束.*可见图案.*计数变化/)
    assert.match(en, /repeated and changed outcomes.*animation ends.*visible graphic.*counter changes/)
  })

  it('selects a stable English system prompt when the UI is English', () => {
    const app = localizeOfficialHarnessPack(
      getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!,
      'en',
    )
    assert.match(app.systemPrompt, /^You are Sepzok/)
    assert.equal(app.systemPrompt, AGENT_SYSTEM_PROMPT_EN)
    assert.equal(
      officialPackForStudioMode('app', 'en').systemPrompt,
      AGENT_SYSTEM_PROMPT_EN,
    )
    assert.doesNotMatch(app.systemPrompt, /界面是 en/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT_EN, /你是随造/)
    assert.match(AGENT_SYSTEM_PROMPT_EN, /Do not ask light \/ dark \/ follow-system/)
    assert.doesNotMatch(AGENT_SYSTEM_PROMPT_EN, /color depth/)
    assert.doesNotMatch(
      AGENT_SYSTEM_PROMPT_EN,
      /when colors include light\/dark\/follow system/,
    )
  })

  it('keeps the Chinese system prompt when the UI is Chinese', () => {
    const app = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    assert.match(app.systemPrompt, /^你是随造/)
    assert.doesNotMatch(app.systemPrompt, /^You are Sepzok/)
  })

  it('keeps MiniCPM English prompts short enough for on-device', () => {
    assert.ok(MINICPM_AGENT_SYSTEM_PROMPT_EN.length <= ON_DEVICE_PROMPT_MAX_CHARS)
    assert.match(MINICPM_AGENT_SYSTEM_PROMPT_EN, /<style>/)
    assert.match(MINICPM_AGENT_SYSTEM_PROMPT_EN, /\.\/styles\.css/)
  })

  it('overlays English remind-schedule including the missing-bridge throw', () => {
    const ex = overlayExampleLocale(
      readPlatformExample('remind-schedule', { allowHeavy: true }),
      'en',
    )
    assert.equal(ex.title, PLATFORM_EXAMPLE_LOCALE_EN['remind-schedule'].title)
    assert.match(ex.body, /sepzok\.remind is not available here/)
    assert.doesNotMatch(ex.body, /当前环境无 sepzok\.remind/)
  })

  it('covers every catalog id in locale meta and generated English bodies', () => {
    const enJs = readdirSync(join(here, 'platform-examples', 'en')).filter((n) =>
      n.endsWith('.js'),
    )
    assert.equal(enJs.length, PLATFORM_EXAMPLE_IDS.length)
    for (const id of PLATFORM_EXAMPLE_IDS) {
      assert.ok(PLATFORM_EXAMPLE_LOCALE_EN[id], `missing localeMeta ${id}`)
      assert.ok(EN_PLATFORM_EXAMPLE_BODIES[id], `missing EN body ${id}`)
      const disk = readFileSync(
        join(here, 'platform-examples', 'en', `${id}.js`),
        'utf8',
      )
      assert.equal(
        EN_PLATFORM_EXAMPLE_BODIES[id],
        disk,
        `generated EN body drift for ${id}`,
      )
    }
    const remind = overlayExampleLocale(
      readPlatformExample('remind-schedule'),
      'en',
    )
    assert.equal(remind.body, EN_PLATFORM_EXAMPLE_BODIES['remind-schedule'])
  })

  it('ships English workflow overlays for the builtin pack ids', () => {
    assert.ok(EN_WORKFLOWS['app-mutate-preview-finish'])
    assert.match(
      EN_WORKFLOWS['app-mutate-preview-finish'].title,
      /Change an app/,
    )
    assert.match(
      EN_WORKFLOWS['app-mutate-preview-finish'].body,
      /do not spin on the same error/,
    )
    assert.match(
      EN_WORKFLOWS['app-mutate-preview-finish'].body,
      /drops ids JS\/tests still reference/,
    )
    assert.doesNotMatch(
      EN_WORKFLOWS['app-mutate-preview-finish'].body,
      /at most 3 times/,
    )
    assert.match(
      EN_WORKFLOWS['app-mutate-preview-finish'].body,
      /full checklist for that edition/,
    )
    assert.doesNotMatch(
      EN_WORKFLOWS['app-mutate-preview-finish'].body,
      /merge completed steps into `plan\.md`/,
    )
  })

  it('formats catalog reads in English only when locale is passed', () => {
    const zh = formatPlatformExample('remind-schedule')
    assert.match(zh, /当前环境无 sepzok\.remind/)
    const en = formatPlatformExample('remind-schedule', undefined, 'en')
    assert.match(en, /sepzok\.remind is not available here/)
    assert.match(en, /file platform-examples/)
    assert.doesNotMatch(en, /当前环境无 sepzok\.remind/)
  })

  it('selects English material at pack-resolve and tool-read time', () => {
    const catalogTools = readFileSync(
      join(here, 'tools/execute/catalogTools.ts'),
      'utf8',
    )
    assert.match(catalogTools, /formatPlatformExample\(id, platformOpts, locale\)/)
    assert.match(catalogTools, /overlayExampleLocale\(fromPack, locale,/)
    assert.match(catalogTools, /builtinBody: builtinEx\?\.body/)
    assert.match(catalogTools, /overlayWorkflowLocale\(/)
    assert.match(catalogTools, /overlayConstraintLocale\(/)
    assert.match(catalogTools, /constraintListIntro\(/)
    assert.match(catalogTools, /officialTemplateCopy\(/)
    const live = readFileSync(
      join(here, '../../../plugins/studio-harness/web/studioHarnessImpl.ts'),
      'utf8',
    )
    assert.match(live, /localizeOfficialHarnessPack\(raw, getLocale\(\)\)/)
    const app = readFileSync(join(here, 'runners/app.ts'), 'utf8')
    assert.match(app, /officialPackForStudioMode\('app', getLocale\(\)\)/)
    const loop = readFileSync(join(here, 'kernel/runToolLoop.ts'), 'utf8')
    assert.match(loop, /toolsForPack\(pack, toolLocale\)/)
    const resolve = readFileSync(join(here, 'harnessPacks/resolve.ts'), 'utf8')
    assert.match(resolve, /localizeOfficialHarnessPack\(pack, getLocale\(\)\)/)
  })

  it('localizes tool schema descriptions when the UI is English', () => {
    const pack = localizeOfficialHarnessPack(
      getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!,
      'en',
    )
    const check = toolsForPack(pack, 'en').find(
      (t) => t.function.name === 'check_preview',
    )
    assert.ok(check)
    assert.match(check.function.description, /Do not spin on the same error/)
    assert.doesNotMatch(check.function.description, /At most \d+ times per turn/)
    assert.doesNotMatch(check.function.description, /每轮最多/)
    const interact = toolsForPack(pack, 'en').find(
      (t) => t.function.name === 'interact_preview',
    )
    assert.ok(interact)
    assert.match(interact.function.description, /do not spin empty probes/i)
    assert.match(interact.function.description, /does not replace run_tests/i)
    assert.doesNotMatch(interact.function.description, /At most \d+/)
    assert.doesNotMatch(interact.function.description, /burns the quota/)
    const tests = toolsForPack(pack, 'en').find(
      (t) => t.function.name === 'run_tests',
    )
    assert.ok(tests)
    assert.match(tests.function.description, /finish gate/i)
    assert.match(tests.function.description, /Do not treat interact_preview as a substitute/i)
    assert.doesNotMatch(tests.function.description, /At most \d+ times per turn/)
  })

  it('finish summary must not tell users to tap Edit app / 改应用', () => {
    const zhPack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)!
    const zhFinish = toolsForPack(zhPack, 'zh-CN').find(
      (t) => t.function.name === 'finish',
    )
    assert.ok(zhFinish)
    assert.match(zhFinish.function.description, /不要教用户点哪个按钮/)
    assert.match(zhFinish.function.description, /要改直接再说/)
    assert.doesNotMatch(zhFinish.function.description, /点「改应用」/)
    assert.doesNotMatch(zhFinish.function.description, /下次怎么改/)

    const enPack = localizeOfficialHarnessPack(zhPack, 'en')
    const enFinish = toolsForPack(enPack, 'en').find(
      (t) => t.function.name === 'finish',
    )
    assert.ok(enFinish)
    assert.match(enFinish.function.description, /do not tell the user which button to tap/i)
    assert.doesNotMatch(enFinish.function.description, /Edit app/)
    assert.doesNotMatch(enFinish.function.description, /how to change it next/)
  })

  it('overlays every builtin constraint summary from CONSTRAINT_COPY_EN', () => {
    for (const row of BUILTIN_CONSTRAINTS) {
      assert.ok(
        CONSTRAINT_COPY_EN[row.id],
        `missing CONSTRAINT_COPY_EN for ${row.id}`,
      )
    }
    const en = overlayConstraintLocale(
      { id: 'skeleton-first', summary: '大功能先骨架可预览再填逻辑' },
      'en',
    )
    assert.match(en.summary, /previewable skeleton/)
    assert.doesNotMatch(en.summary, /先骨架/)
    const zh = overlayConstraintLocale(
      { id: 'skeleton-first', summary: '大功能先骨架可预览再填逻辑' },
      'zh-CN',
    )
    assert.match(zh.summary, /先骨架/)
  })

  it('keeps remote-upgraded pack bodies instead of local English files', () => {
    const upgraded = overlayExampleLocale(
      {
        id: 'remind-schedule',
        title: '提醒',
        description: '中文简介',
        body: 'REMOTE_UPGRADED_EXAMPLE_BODY',
      },
      'en',
      { builtinBody: 'BUILTIN_CN_BODY' },
    )
    assert.equal(upgraded.body, 'REMOTE_UPGRADED_EXAMPLE_BODY')
    assert.equal(upgraded.title, PLATFORM_EXAMPLE_LOCALE_EN['remind-schedule'].title)
    const sameAsBuiltin = overlayExampleLocale(
      {
        id: 'remind-schedule',
        title: '提醒',
        description: '中文简介',
        body: 'BUILTIN_CN_BODY',
      },
      'en',
      { builtinBody: 'BUILTIN_CN_BODY' },
    )
    assert.equal(sameAsBuiltin.body, EN_PLATFORM_EXAMPLE_BODIES['remind-schedule'])

    const wfUp = overlayWorkflowLocale(
      {
        id: 'app-mutate-preview-finish',
        title: '改应用',
        body: 'REMOTE_WORKFLOW',
      },
      'en',
      { builtinBody: 'BUILTIN_WORKFLOW' },
    )
    assert.equal(wfUp.body, 'REMOTE_WORKFLOW')
    assert.equal(wfUp.title, EN_WORKFLOWS['app-mutate-preview-finish'].title)
    const wfSame = overlayWorkflowLocale(
      {
        id: 'app-mutate-preview-finish',
        title: '改应用',
        body: 'BUILTIN_WORKFLOW',
      },
      'en',
      { builtinBody: 'BUILTIN_WORKFLOW' },
    )
    assert.equal(wfSame.body, EN_WORKFLOWS['app-mutate-preview-finish'].body)

    const cUp = overlayConstraintLocale(
      {
        id: 'classic-scripts-only',
        summary: 'REMOTE_SUMMARY',
        body: 'REMOTE_CONSTRAINT_BODY',
      },
      'en',
      {
        builtinSummary: 'BUILTIN_SUMMARY',
        builtinBody: 'BUILTIN_CONSTRAINT_BODY',
      },
    )
    assert.equal(cUp.summary, 'REMOTE_SUMMARY')
    assert.equal(cUp.body, 'REMOTE_CONSTRAINT_BODY')
    const cSame = overlayConstraintLocale(
      {
        id: 'classic-scripts-only',
        summary: 'BUILTIN_SUMMARY',
        body: 'BUILTIN_CONSTRAINT_BODY',
      },
      'en',
      {
        builtinSummary: 'BUILTIN_SUMMARY',
        builtinBody: 'BUILTIN_CONSTRAINT_BODY',
      },
    )
    assert.equal(cSame.summary, CONSTRAINT_COPY_EN['classic-scripts-only'].summary)
    assert.equal(cSame.body, CONSTRAINT_COPY_EN['classic-scripts-only'].body)
  })

  it('covers every official template id with English list copy', () => {
    for (const row of OFFICIAL_TEMPLATES) {
      assert.ok(
        OFFICIAL_TEMPLATE_LOCALE_EN[row.id],
        `missing OFFICIAL_TEMPLATE_LOCALE_EN for ${row.id}`,
      )
    }
  })
})
