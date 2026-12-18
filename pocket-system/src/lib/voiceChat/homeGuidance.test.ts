import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { libraryEn } from '../i18n/locales/en/library.ts'
import { libraryZh } from '../i18n/locales/zh-CN/library.ts'
import { voiceChatZh } from '../i18n/locales/zh-CN/voiceChat.ts'
import {
  HOME_GUIDANCE_MAX_PROMPTS,
  HOME_GUIDANCE_ONDEVICE_PROMPT_IDS,
  HOME_GUIDANCE_ORGANIZE_MIN_APPS,
  homeSuggestionRow,
  resolveHomeGuidance,
  type HomeGuidanceInput,
} from './homeGuidance.ts'

const here = dirname(fileURLToPath(import.meta.url))

function libraryFactsZh(): string {
  return voiceChatZh['voiceChat.compact.facts']
}

function ids(input: Partial<HomeGuidanceInput>): string[] {
  return resolveHomeGuidance({
    route: 'official',
    gateState: 'ok',
    launcherAppCount: 0,
    organizeAvailable: true,
    lastAppId: 'app-1',
    ...input,
  }).prompts.map((p) => p.id)
}

describe('home chat guidance follows the real situation', () => {
  it('shows nothing when no chat route is usable (the foot notice guides)', () => {
    const g = resolveHomeGuidance({
      route: 'none',
      gateState: 'loggedOut',
      launcherAppCount: 5,
      organizeAvailable: true,
      lastAppName: 'x',
    })
    assert.equal(g.greetingKey, null)
    assert.deepEqual(g.prompts, [])
  })

  it('on-device chat only offers text how-to asks, never action asks', () => {
    for (const gateState of ['ok', 'exhausted', 'loggedOut', 'low'] as const) {
      const got = ids({
        route: 'ondevice',
        gateState,
        launcherAppCount: 9,
        lastAppName: 'x',
      })
      assert.equal(got.length, HOME_GUIDANCE_ONDEVICE_PROMPT_IDS.length)
      for (const id of got) {
        assert.ok(
          (HOME_GUIDANCE_ONDEVICE_PROMPT_IDS as readonly string[]).includes(id),
          `${id} needs actions the on-device route cannot run`,
        )
      }
    }
    assert.equal(
      resolveHomeGuidance({
        route: 'ondevice',
        gateState: 'ok',
        launcherAppCount: 0,
        organizeAvailable: false,
      }).greetingKey,
      'library.chats.voice.greeting.ondevice',
    )
  })

  it('on-device how-to asks are answerable from the compact product facts', () => {
    const facts = libraryFactsZh()
    assert.match(facts, /创建应用：/)
    assert.match(facts, /管理首页应用：/)
    assert.match(facts, /额度用完：/)
    assert.equal(HOME_GUIDANCE_ONDEVICE_PROMPT_IDS.length, 3)
  })

  it('puts the quota ask first when official credit ran out and chat fell back', () => {
    assert.equal(ids({ route: 'ondevice', gateState: 'exhausted' })[0], 'quotaOut')
    assert.notEqual(ids({ route: 'ondevice', gateState: 'ok' })[0], 'quotaOut')
  })

  it('helps a user with no apps decide what to make before anything else', () => {
    assert.deepEqual(ids({ launcherAppCount: 0, lastAppName: 'x' }), [
      'discover',
      'capabilities',
      'createExample',
    ])
  })

  it('known create asks open the create page themselves', () => {
    const fresh = resolveHomeGuidance({
      route: 'official',
      gateState: 'ok',
      launcherAppCount: 0,
      organizeAvailable: true,
    })
    const byFresh = Object.fromEntries(fresh.prompts.map((p) => [p.id, p.action]))
    assert.deepEqual(byFresh.discover, {
      tool: 'navigate_host',
      destination: 'create',
      ideaHandoff: true,
    })
    assert.equal(byFresh.capabilities, undefined)
    assert.deepEqual(byFresh.createExample, {
      tool: 'navigate_host',
      destination: 'create',
    })
    const returning = resolveHomeGuidance({
      route: 'official',
      gateState: 'ok',
      launcherAppCount: 2,
      organizeAvailable: true,
      lastAppId: 'app-1',
      lastAppName: '记账',
    })
    const ideas = returning.prompts.find((p) => p.id === 'moreIdeas')
    assert.deepEqual(ideas?.action, {
      tool: 'navigate_host',
      destination: 'create',
      ideaHandoff: true,
    })
    assert.equal(
      returning.prompts.find((p) => p.id === 'quota')?.action,
      undefined,
    )
  })

  it('offers edit and organize only when there is something to edit or organize', () => {
    const few = ids({
      launcherAppCount: HOME_GUIDANCE_ORGANIZE_MIN_APPS - 1,
      lastAppName: 'x',
    })
    assert.ok(few.includes('editLastApp'))
    assert.ok(!few.includes('organize'))
    const many = ids({
      launcherAppCount: HOME_GUIDANCE_ORGANIZE_MIN_APPS,
      lastAppName: 'x',
    })
    assert.deepEqual(many.slice(0, 2), ['editLastApp', 'organize'])
    assert.ok(!ids({ launcherAppCount: 4, lastAppName: '  ' }).includes('editLastApp'))
    assert.ok(!ids({ launcherAppCount: 4 }).includes('editLastApp'))
  })

  it('edit and organize asks carry their host action; the rest go to the assistant as text', () => {
    const g = resolveHomeGuidance({
      route: 'official',
      gateState: 'ok',
      launcherAppCount: 5,
      organizeAvailable: true,
      lastAppId: 'app-7',
      lastAppName: '记账',
    })
    const byId = Object.fromEntries(g.prompts.map((p) => [p.id, p]))
    assert.deepEqual(byId.editLastApp?.action, { tool: 'edit_app', appId: 'app-7' })
    assert.deepEqual(byId.organize?.action, { tool: 'organize_apps' })
    for (const p of g.prompts) {
      if (p.id === 'moreIdeas') {
        assert.deepEqual(p.action, {
          tool: 'navigate_host',
          destination: 'create',
          ideaHandoff: true,
        })
        continue
      }
      if (p.id !== 'editLastApp' && p.id !== 'organize') {
        assert.equal(p.action, undefined, `${p.id} is a text ask`)
      }
    }
    // A name without an id cannot target an app, so no edit chip.
    assert.ok(
      !ids({ launcherAppCount: 5, lastAppId: null, lastAppName: '记账' }).includes(
        'editLastApp',
      ),
    )
  })

  it('does not offer organizing where the channel has no organize conversation', () => {
    const got = ids({
      launcherAppCount: HOME_GUIDANCE_ORGANIZE_MIN_APPS + 3,
      lastAppName: 'x',
      organizeAvailable: false,
    })
    assert.ok(!got.includes('organize'))
    assert.ok(got.includes('editLastApp'))
  })

  it('never shows more than the cap and never action asks with zero apps', () => {
    for (const launcherAppCount of [0, 1, 2, 3, 10]) {
      const got = ids({ launcherAppCount, lastAppName: 'x' })
      assert.ok(got.length <= HOME_GUIDANCE_MAX_PROMPTS)
      if (launcherAppCount === 0) {
        assert.ok(!got.includes('editLastApp'))
        assert.ok(!got.includes('organize'))
      }
    }
  })

  it('every guidance prompt has zh and en copy without emoji', () => {
    const all = new Set<string>()
    for (const route of ['official', 'ondevice'] as const) {
      for (const launcherAppCount of [0, 1, 5]) {
        for (const gateState of ['ok', 'exhausted'] as const) {
          const g = resolveHomeGuidance({
            route,
            gateState,
            launcherAppCount,
            organizeAvailable: true,
            lastAppId: 'app-1',
            lastAppName: 'x',
          })
          if (g.greetingKey) all.add(g.greetingKey)
          for (const p of g.prompts) all.add(p.labelKey)
        }
      }
    }
    for (const key of all) {
      for (const locale of [libraryZh, libraryEn]) {
        assert.ok(locale[key]?.trim(), `missing ${key}`)
        assert.doesNotMatch(locale[key], /\p{Extended_Pictographic}/u)
      }
    }
  })
})

describe('one suggestion row above the composer', () => {
  it('uses home asks when the model did not leave follow-ups', () => {
    assert.equal(
      homeSuggestionRow({
        promptCount: 3,
        nextStepCount: 0,
        nextStepsHeld: false,
      }),
      'guidance',
    )
  })

  it('replaces home asks when this turn stayed and wrote follow-ups', () => {
    assert.equal(
      homeSuggestionRow({
        promptCount: 4,
        nextStepCount: 2,
        nextStepsHeld: false,
      }),
      'nextSteps',
    )
  })

  it('keeps home asks while a reply is in flight, failed, or has no route', () => {
    assert.equal(
      homeSuggestionRow({
        promptCount: 3,
        nextStepCount: 2,
        nextStepsHeld: true,
      }),
      'guidance',
    )
  })

  it('draws nothing when there are no asks and no follow-ups', () => {
    assert.equal(
      homeSuggestionRow({
        promptCount: 0,
        nextStepCount: 0,
        nextStepsHeld: false,
      }),
      'none',
    )
    assert.equal(
      homeSuggestionRow({
        promptCount: 0,
        nextStepCount: 2,
        nextStepsHeld: true,
      }),
      'none',
    )
  })
})

describe('guidance wiring', () => {
  it('chips with a known target run the host action, not a model-picked tool', () => {
    const page = readFileSync(
      join(here, '../../views/library/HostRootVoiceChatPage.tsx'),
      'utf8',
    )
    assert.match(page, /if \(item\.action\) \{/)
    assert.match(page, /executeHostAssistantTool\(item\.action\.tool/)
    assert.match(page, /item\.action\.tool === 'navigate_host'/)
    assert.match(page, /ideaHandoff: true/)
    assert.match(page, /seedDraft: text/)
    const swipe = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    assert.match(page, /tool === 'edit_app'[\s\S]{0,180}seedDraft: text/)
    assert.match(page, /\.catch\(showOpenFailed\)/)
    assert.match(swipe, /editApp: \(appId, seedDraft\) =>/)
    assert.match(swipe, /intent: 'edit', openChat: true/)
    assert.match(swipe, /seedDraft: draft/)
    assert.match(swipe, /settingsPage: target\.settingsPage \?\? 'root'/)
    assert.doesNotMatch(swipe, /target\.settingsPage \|\| 'ai'/)
    assert.match(swipe, /organizeApps: \(ask\) =>/)
    assert.match(swipe, /openHomeCustomizeConversation\(\{ ask \}\)/)
    assert.match(page, /organizeAvailable: isHomeCustomizeAvailable\(\)/)
  })

  it('the organize conversation is one session sheet: the ask goes in once it is mounted', () => {
    const session = readFileSync(
      join(here, '../homeCustomize/session.ts'),
      'utf8',
    )
    assert.match(session, /export function consumeHomeCustomizeAsk/)
    assert.match(session, /sendHomeCustomizeMessage\(ask\)/)
    const sheet = readFileSync(
      join(here, '../../home-customize/HomeCustomizeSheet.tsx'),
      'utf8',
    )
    assert.match(sheet, /activateHomeCustomize\(\)\n {4}consumeHomeCustomizeAsk\(\)/)
    const manage = readFileSync(
      join(here, '../../views/home/HomeManageSession.tsx'),
      'utf8',
    )
    assert.match(manage, /<HomeCustomizeSheet\n\s+surface="home"/)
    assert.match(manage, /if \(!homeManageOn\) endHomeCustomize\('home'\)/)
  })

  it('home count and assistant list_apps share one launcher-app filter', () => {
    const org = readFileSync(join(here, '../libraryOrg.ts'), 'utf8')
    const swipe = readFileSync(join(here, '../../app/HostSwipePage.tsx'), 'utf8')
    const app = readFileSync(join(here, '../../App.tsx'), 'utf8')
    assert.match(org, /export function filterVisibleLauncherApps/)
    assert.match(swipe, /filterVisibleLauncherApps\(apps\)\.map/)
    assert.match(app, /filterVisibleLauncherApps\(apps\)\.length/)
    assert.match(app, /launcherAppCount=\{launcherAppCount\}/)
  })

  it('official assistant hands undecided users to create with their words', () => {
    const prompt = readFileSync(join(here, '../hostAssistant/prompt.ts'), 'utf8')
    assert.match(prompt, /navigate_host destination=create/)
    assert.match(prompt, /seedDraft 写用户原话/)
    assert.match(prompt, /ideaHandoff=true/)
    assert.match(prompt, /不要传 ideaHandoff/)
    assert.doesNotMatch(prompt, /先不要跳创作台/)
    assert.match(prompt, /不要自己在对话里先列 2–3 个方向词/)
  })
})
