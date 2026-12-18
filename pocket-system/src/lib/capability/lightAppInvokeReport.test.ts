import {
  readAppSource,
  readRunnerFrameSource,
} from '../../../scripts/lib/read-app-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { clearIssueJournal, listIssues } from '../diagnostics/issueJournal.ts'
import {
  __resetAutoUploadStateForTests,
  __setAutoUploadDepsForTests,
} from '../diagnostics/autoUpload.ts'
import { CapabilityHealError } from './ensureReady.ts'
import { LightAppInvokeError, lightAppInvokeFixAppId } from './lightAppInvokeError.ts'
import {
  confirmLightAppInvokeFix,
  getLightAppInvokeNotice,
  resetLightAppInvokeNoticeForTests,
} from './lightAppInvokeNotice.ts'
import {
  reportLightAppInvokeFailure,
  shouldSurfaceLightAppInvokeNotice,
  surfaceLightAppInvokeFailure,
} from './lightAppInvokeReport.ts'

const here = dirname(fileURLToPath(import.meta.url))
const originalLocalStorage = globalThis.localStorage

function mockLocalStorage() {
  const store = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem(key: string) {
        return store.has(key) ? store.get(key)! : null
      },
      setItem(key: string, value: string) {
        store.set(key, String(value))
      },
      removeItem(key: string) {
        store.delete(key)
      },
      clear() {
        store.clear()
      },
    },
  })
}

beforeEach(() => {
  mockLocalStorage()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests({
    canUpload: () => false,
    hasConsent: () => false,
    submit: async () => {},
  })
  resetLightAppInvokeNoticeForTests()
  clearIssueJournal()
})

afterEach(() => {
  resetLightAppInvokeNoticeForTests()
  clearIssueJournal()
  __resetAutoUploadStateForTests()
  __setAutoUploadDepsForTests(null)
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: originalLocalStorage,
  })
})

function noRouteErr() {
  return new LightAppInvokeError({
    code: 'no_route',
    connectionId: 'light:cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
    name: 'add-item',
    calleeAppId: 'cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
    calleeName: '语音速记清单',
    message: '未找到轻应用能力：light:cee9df54.add-item',
  })
}

describe('lightAppInvokeFixAppId', () => {
  it('sends no_route to the callee and not_found to the caller', () => {
    assert.equal(
      lightAppInvokeFixAppId({
        code: 'no_route',
        callerAppId: 'caller-1',
        calleeAppId: 'callee-1',
      }),
      'callee-1',
    )
    assert.equal(
      lightAppInvokeFixAppId({
        code: 'not_found',
        callerAppId: 'caller-1',
      }),
      'caller-1',
    )
    assert.equal(
      lightAppInvokeFixAppId({
        code: 'not_granted',
        callerAppId: 'caller-1',
        calleeAppId: 'callee-1',
      }),
      null,
    )
    assert.equal(
      lightAppInvokeFixAppId({
        code: 'not_installed',
        callerAppId: 'caller-1',
      }),
      null,
    )
  })
})

describe('light-app invoke report and notice', () => {
  it('journals ids without the invoke argument body', () => {
    const rec = reportLightAppInvokeFailure(noRouteErr(), {
      callerAppId: 'ec7eb008-40e4-40fe-96d2-9534a7e593d2',
      callerName: '家务速记单',
      connectionId: 'light:cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
      routeName: 'add-item',
    })
    assert.ok(rec)
    assert.equal(rec!.kind, 'host')
    assert.ok(rec!.tags.includes('light-app-invoke'))
    assert.ok(rec!.tags.includes('no_route'))
    assert.match(rec!.formatted || '', /"code":"no_route"/)
    assert.match(rec!.formatted || '', /家务速记单/)
    assert.doesNotMatch(rec!.formatted || '', /倒垃圾/)
    assert.doesNotMatch(rec!.formatted || '', /"arguments"/)
    assert.ok(listIssues().some((row) => row.tags.includes('light-app-invoke')))
  })

  it('offers a notice even when the caller swallowed the promise', () => {
    surfaceLightAppInvokeFailure(noRouteErr(), {
      callerAppId: 'caller-1',
      callerName: '家务速记单',
      connectionId: 'light:cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
      routeName: 'add-item',
    })
    const notice = getLightAppInvokeNotice()
    assert.equal(notice?.code, 'no_route')
    assert.equal(notice?.fixAppId, 'cee9df54-7c94-4540-a7ca-6142f6b0dc9a')
    const picked = confirmLightAppInvokeFix()
    assert.equal(picked?.fixAppId, 'cee9df54-7c94-4540-a7ca-6142f6b0dc9a')
    assert.equal(getLightAppInvokeNotice(), null)
  })

  it('a peer that is not installed is quiet: no notice, no issue record, and the code reaches app code', () => {
    const err = new LightAppInvokeError({
      code: 'not_installed',
      connectionId: 'pkg:ledger.spend',
      name: 'write',
      message: '对方应用未安装：pkg:ledger.spend',
    })
    const ctx = {
      callerAppId: 'caller-1',
      callerName: '购物清单',
      connectionId: 'pkg:ledger.spend',
      routeName: 'write',
    }
    assert.equal(shouldSurfaceLightAppInvokeNotice(err), false)
    assert.equal(reportLightAppInvokeFailure(err, ctx), null)
    surfaceLightAppInvokeFailure(err, ctx)
    assert.equal(getLightAppInvokeNotice(), null)
    assert.equal(listIssues().length, 0)
    // The reply carries err.code and the injected bridge puts it on the rejection.
    const runner = readRunnerFrameSource()
    assert.match(runner, /isLightAppInvokeError\(err\) \? err\.code : undefined/)
    const bridge = readFileSync(join(here, '../runtime/sandboxBridges.ts'), 'utf8')
    assert.match(bridge, /failure\.code = data\.code/)
  })

  it('a peer that is installed but lacks the route is still a real fault that gets reported', () => {
    const ctx = {
      callerAppId: 'caller-1',
      connectionId: 'light:cee9df54-7c94-4540-a7ca-6142f6b0dc9a',
      routeName: 'add-item',
    }
    assert.equal(shouldSurfaceLightAppInvokeNotice(noRouteErr()), true)
    assert.ok(reportLightAppInvokeFailure(noRouteErr(), ctx))
  })

  it('does not offer a notice when grant was cancelled', () => {
    const err = new CapabilityHealError('已取消', 'grant')
    assert.equal(shouldSurfaceLightAppInvokeNotice(err), false)
    surfaceLightAppInvokeFailure(err, {
      callerAppId: 'caller-1',
      connectionId: 'light:abc',
      routeName: 'add-item',
    })
    assert.equal(getLightAppInvokeNotice(), null)
    assert.equal(listIssues().length, 0)
  })

  it('does not offer this notice for sepzok-llm', () => {
    surfaceLightAppInvokeFailure(new Error('缺少对话内容'), {
      callerAppId: 'caller-1',
      connectionId: 'sepzok-llm',
      routeName: 'chat_completions',
    })
    assert.equal(getLightAppInvokeNotice(), null)
  })

  it('wires the run-frame catch and create-page fix', () => {
    const runner = readRunnerFrameSource()
    assert.match(runner, /surfaceLightAppInvokeFailure/)
    assert.match(runner, /isLightAppConnectionId\(connectionId\)/)
    assert.match(runner, /callerName: ctx\.titleRef\.current/)
    const app = readAppSource()
    assert.match(app, /LightAppInvokeNoticeHost[\s\S]*autoSubmit: true/)
    assert.match(app, /LightAppInvokeNoticeHost[\s\S]*intent: 'edit'/)
    const host = readFileSync(
      join(here, '../../components/LightAppInvokeNoticeHost.tsx'),
      'utf8',
    )
    assert.match(host, /data-testid="light-app-invoke-fix"/)
    assert.match(host, /activeStudioAppId === picked.fixAppId/)
  })
})
