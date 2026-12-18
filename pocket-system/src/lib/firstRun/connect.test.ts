import { readAppSource } from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../speech/ondevice/ids.ts'
import {
  ONDEVICE_MODEL_QWEN35_08B_ID,
  ONDEVICE_MODEL_QWEN35_4B_ID,
} from '../llm/ondevice/ids.ts'
import { resolveDefaultOnDeviceStack } from '../ondevice/defaultStack.ts'
import { getInviteGateState, isInviteGateSettled } from '../inviteGate.ts'
import {
  canOfferOnDeviceRefusalPath,
  completeFirstRunOwnPath,
  hasSavedOwnAiKey,
  hasStudioGenerationPath,
  isDefaultOnDeviceStackReady,
  isFirstRunConnectPending,
  resolveFirstRunBootView,
  studioCreateConnectTarget,
  tryCompleteFirstRunOwnPath,
} from './connect.ts'
import {
  getFirstRunPhase,
  markFirstRunRitualDone,
  resetFirstRun,
  shouldForceCloudSpeech,
} from './state.ts'
import type { ApiSettings } from '../../types.ts'

const mem = new Map<string, string>()

beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: Storage }).localStorage = {
    get length() {
      return mem.size
    },
    clear() {
      mem.clear()
    },
    getItem(key: string) {
      return mem.has(key) ? mem.get(key)! : null
    },
    setItem(key: string, value: string) {
      mem.set(key, value)
    },
    removeItem(key: string) {
      mem.delete(key)
    },
    key() {
      return null
    },
  } as Storage
})

afterEach(() => {
  mem.clear()
  resetFirstRun()
})

function ownKeySettings(key: string): ApiSettings {
  return {
    providers: [
      {
        id: 'mine',
        kind: 'chat_completions',
        name: 'Mine',
        apiKey: key,
        models: [],
      },
    ],
    effortBindings: {
      turbo: { providerId: 'mine', modelId: 'm' },
      standard: { providerId: 'mine', modelId: 'm' },
      siege: { providerId: 'mine', modelId: 'm' },
      uncapped: { providerId: 'mine', modelId: 'm' },
    },
    baseUrl: '',
    apiKey: key,
    model: 'm',
  }
}

describe('first-run connect', () => {
  it('treats a non-official keyed provider as a saved own key', () => {
    assert.equal(hasSavedOwnAiKey(ownKeySettings('sk-1')), true)
    assert.equal(hasSavedOwnAiKey(ownKeySettings('')), false)
    assert.equal(
      hasSavedOwnAiKey({
        providers: [
          {
            id: 'pocket_official',
            kind: 'pocket_official',
            name: 'Official',
            models: [],
          },
        ],
        effortBindings: {
          turbo: { providerId: 'pocket_official', modelId: 'm' },
          standard: { providerId: 'pocket_official', modelId: 'm' },
          siege: { providerId: 'pocket_official', modelId: 'm' },
          uncapped: { providerId: 'pocket_official', modelId: 'm' },
        },
        baseUrl: '',
        apiKey: '',
        model: 'm',
      }),
      false,
    )
    assert.equal(hasSavedOwnAiKey({} as ApiSettings), false)
  })

  it('default stack ready matches empty setup jobs, not 4B page studio', () => {
    const stack = resolveDefaultOnDeviceStack({
      abi: 'arm64-v8a',
      totalRamMb: 3800,
    })
    assert.ok(stack)
    assert.equal(stack.slmId, ONDEVICE_MODEL_QWEN35_08B_ID)
    assert.notEqual(stack.slmId, ONDEVICE_MODEL_QWEN35_4B_ID)
    assert.equal(
      isDefaultOnDeviceStackReady({
        stack,
        installedSpeechIds: [],
        installedSlmIds: [],
      }),
      false,
    )
    assert.equal(
      isDefaultOnDeviceStackReady({
        stack,
        installedSpeechIds: [SPEECH_ASR_ONDEVICE_ZH_ID, SPEECH_TTS_ONDEVICE_XIAOYA_ID],
        installedSlmIds: [ONDEVICE_MODEL_QWEN35_08B_ID],
      }),
      false,
    )
  })

  it('pending until the invite gate is settled', () => {
    markFirstRunRitualDone()
    assert.equal(isFirstRunConnectPending(), true)
    assert.equal(isInviteGateSettled(), false)
    completeFirstRunOwnPath()
    assert.equal(isFirstRunConnectPending(), false)
    assert.equal(getInviteGateState(), 'skipped')
    assert.equal(getFirstRunPhase(), 'done')
    assert.equal(shouldForceCloudSpeech(), false)
  })

  it('tryComplete only finishes when a path is already ready', () => {
    markFirstRunRitualDone()
    assert.equal(tryCompleteFirstRunOwnPath(), false)
    assert.equal(isFirstRunConnectPending(), true)
  })

  it('experience leave settles without a key and does not open the key form', () => {
    markFirstRunRitualDone()
    assert.equal(tryCompleteFirstRunOwnPath(), false)
    completeFirstRunOwnPath()
    assert.equal(isFirstRunConnectPending(), false)
    assert.equal(getFirstRunPhase(), 'done')
    const here = dirname(fileURLToPath(import.meta.url))
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    const app = readAppSource()
    const nav = readFileSync(join(here, '../../app/useAppNavigation.ts'), 'utf8')
    const settings = readFileSync(join(here, '../../views/SettingsView.tsx'), 'utf8')
    assert.match(
      router,
      /onSkip=\{\(\) => \{\s*setInviteError\(null\)\s*completeFirstRunOwnPath\(\)\s*goHome\(\)/,
    )
    assert.doesNotMatch(
      router,
      /onSkip=\{\(\) => \{[\s\S]*?setByokUiEnabled\(true\)/,
    )
    assert.doesNotMatch(router, /onSkip=\{\(\) => \{[\s\S]*?settingsPage: 'ai'/)
    assert.doesNotMatch(app, /isFirstRunConnectPending\(\)/)
    assert.match(nav, /if \(isFirstRunConnectPending\(\)\) completeFirstRunOwnPath\(\)/)
    assert.doesNotMatch(
      nav,
      /isFirstRunConnectPending\(\)[\s\S]{0,180}settingsPage: 'ai'/,
    )
    assert.doesNotMatch(settings, /isFirstRunConnectPending\(\)/)
  })

  it('studio generation needs session or own key', () => {
    assert.equal(
      hasStudioGenerationPath({
        hasSession: false,
        hasOwnKey: false,
      }),
      false,
    )
    assert.equal(
      hasStudioGenerationPath({
        hasSession: true,
        hasOwnKey: false,
      }),
      true,
    )
    assert.equal(
      hasStudioGenerationPath({
        hasSession: false,
        hasOwnKey: false,
        onDeviceReady: true,
      }),
      true,
    )
  })

  it('create without AI explains before jumping to settings or login', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const launcher = readFileSync(
      join(here, '../../app/useStudioLauncher.ts'),
      'utf8',
    )
    const confirm = readFileSync(
      join(here, './settingsNavigateConfirm.ts'),
      'utf8',
    )
    assert.match(launcher, /requestMissingAiNavigateConfirm/)
    const confirmAt = launcher.indexOf('requestMissingAiNavigateConfirm(t)')
    const targetAt = launcher.indexOf('const target = studioCreateConnectTarget(')
    assert.ok(confirmAt >= 0)
    assert.ok(targetAt >= 0 && targetAt < confirmAt)
    assert.match(launcher.slice(targetAt, confirmAt), /studio\.login\.create/)
    assert.match(launcher.slice(confirmAt), /if \(!go\) return[\s\S]*navigateView\('settings'/)
    assert.match(confirm, /requestHostConfirm/)
    assert.match(confirm, /studio\.connectGate\.body/)
    assert.match(confirm, /downloadOnDeviceModel/)
    assert.match(confirm, /chrome\.settingsJump\.downloadModel\.body/)
    const gate = launcher.slice(
      launcher.indexOf('!hasStudioGenerationPath'),
      confirmAt,
    )
    assert.doesNotMatch(gate, /navigateView\('settings'/)
  })

  it('picking an undownloaded on-device model explains before settings', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const studio = readFileSync(
      join(here, '../../views/studio/view/useStudioModel.ts'),
      'utf8',
    )
    const picker = readFileSync(
      join(
        here,
        '../../components/ai-settings/DialogueModelPickerSheet.tsx',
      ),
      'utf8',
    )
    assert.match(studio, /requestSettingsNavigateConfirm/)
    assert.match(studio, /downloadOnDeviceModel/)
    const studioConfirmAt = studio.indexOf('downloadOnDeviceModel')
    const studioNavAt = studio.indexOf("onGoSettings('ai-ondevice')", studioConfirmAt)
    assert.ok(studioConfirmAt >= 0)
    assert.ok(studioNavAt > studioConfirmAt)
    assert.match(picker, /requestSettingsNavigateConfirm/)
    assert.match(picker, /downloadOnDeviceModel/)
    const pickerConfirmAt = picker.indexOf('downloadOnDeviceModel')
    const pickerNavAt = picker.indexOf("onNavigate('speech')", pickerConfirmAt)
    assert.ok(pickerConfirmAt >= 0)
    assert.ok(pickerNavAt > pickerConfirmAt)
  })

  it('offers sign-in on official channels even if own-key settings are visible', () => {
    assert.equal(studioCreateConnectTarget({
      hasGenerationPath: false, byokUiEnabled: true, cloudEnabled: true,
      hasSession: false, preferOfficialCloudBuild: false, officialProfile: true,
    }), 'account')
  })

  it('own-key opt-in sends create to AI settings, not login', () => {
    assert.equal(
      studioCreateConnectTarget({
        hasGenerationPath: false,
        byokUiEnabled: true,
        cloudEnabled: true,
        hasSession: false,
        preferOfficialCloudBuild: true,
      }),
      'ai-settings',
    )
    assert.equal(
      studioCreateConnectTarget({
        hasGenerationPath: false,
        byokUiEnabled: false,
        cloudEnabled: true,
        hasSession: false,
        preferOfficialCloudBuild: true,
        officialProfile: true,
      }),
      'account',
    )
    assert.equal(
      studioCreateConnectTarget({
        hasGenerationPath: false,
        byokUiEnabled: false,
        cloudEnabled: true,
        hasSession: false,
        preferOfficialCloudBuild: false,
      }),
      'ai-settings',
    )
    assert.equal(
      studioCreateConnectTarget({
        hasGenerationPath: true,
        byokUiEnabled: true,
        cloudEnabled: true,
        hasSession: false,
        preferOfficialCloudBuild: true,
      }),
      'proceed',
    )
  })

  it('cold start is home for both priorities', () => {
    assert.equal(resolveFirstRunBootView(), 'scene')
  })

  it('AppRouter does not mount the own-connection welcome', () => {
    const here = dirname(fileURLToPath(import.meta.url))
    const router = readFileSync(join(here, '../../app/AppRouter.tsx'), 'utf8')
    const app = readAppSource()
    assert.doesNotMatch(router, /OwnAiWelcomeView/)
    assert.doesNotMatch(app, /FirstRunConnectRemind/)
    assert.equal(
      existsSync(join(here, '../../views/OwnAiWelcomeView.tsx')),
      false,
    )
    assert.equal(
      existsSync(join(here, '../../components/FirstRunConnectRemind.tsx')),
      false,
    )
    assert.equal(
      existsSync(join(here, './connectRemind.ts')),
      false,
    )
    assert.match(router, /view === 'invite'/)
    assert.match(
      router,
      /if \(view !== 'onboarding'\) return[\s\S]*markFirstRunDone\(\)[\s\S]*goHome\(\)/,
    )
  })

  it('does not offer the on-device refusal path without a native bridge', () => {
    assert.equal(canOfferOnDeviceRefusalPath(), false)
  })
})
