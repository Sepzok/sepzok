import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { getCloudApiBase } from '../../src/lib/cloud/index.ts'
import {
  assertScriptSyntax,
  collectClassicRuntimeErrors,
} from '../../src/lib/agent/syntaxGate.ts'
import {
  runPreviewCheck,
  setPreviewCheckRunner,
  clampPreviewWaitMs,
} from '../../src/lib/agent/previewCheck.ts'
import {
  hasRunnableAppTests,
  runAppTests,
  setAppTestRunner,
  listUiTestPaths,
  listUnitTestPaths,
  clampAppTestWaitMs,
  parseUnitIncludes,
} from '../../src/lib/agent/appTestRunner.ts'
import { buildRuntimeDocument, buildUnitTestDocument } from '../../src/lib/runtime.ts'
import { loadAppWorkspaceFromRoot } from './sepzok-data-app-files.mjs'
import { runMetaGate } from './sepzok-data-meta-gate.mjs'
import {
  runPreviewSrcdocInChrome,
  runAppTestSrcdocInChrome,
} from './sepzok-data-verify-chrome.mjs'

/**
 * @param {string} argvFlag
 * @param {string[]} argv
 */
export function parseVerifyCliArgs(argv) {
  let appId
  let only
  let root
  let requireTests = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--app') {
      appId = argv[i + 1]
      i += 1
      continue
    }
    if (arg.startsWith('--app=')) {
      appId = arg.slice('--app='.length)
      continue
    }
    if (arg === '--only') {
      only = argv[i + 1]
      i += 1
      continue
    }
    if (arg.startsWith('--only=')) {
      only = arg.slice('--only='.length)
      continue
    }
    if (arg === '--root') {
      root = argv[i + 1]
      i += 1
      continue
    }
    if (arg.startsWith('--root=')) {
      root = arg.slice('--root='.length)
      continue
    }
    if (arg === '--require-tests') {
      requireTests = true
      continue
    }
    if (arg.startsWith('-')) {
      return { ok: false, error: `unsupported flag ${arg}` }
    }
    return { ok: false, error: `unsupported arg ${arg}` }
  }
  if (!appId || !String(appId).trim()) {
    return { ok: false, error: 'use --app <id>' }
  }
  const step = only ? String(only).trim().toLowerCase() : 'all'
  if (!['all', 'meta', 'syntax', 'preview', 'test'].includes(step)) {
    return { ok: false, error: '--only must be meta|syntax|preview|test' }
  }
  return {
    ok: true,
    appId: String(appId).trim(),
    only: step,
    root,
    requireTests,
  }
}

/**
 * @param {Record<string, string>} files
 */
export function runSyntaxGate(files) {
  const errors = []
  for (const [path, body] of Object.entries(files)) {
    try {
      assertScriptSyntax(path, body, false)
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err))
    }
  }
  for (const message of collectClassicRuntimeErrors(files, false)) {
    errors.push(message)
  }
  return {
    ok: errors.length === 0,
    errors,
  }
}

/**
 * Install Chromium runners so runPreviewCheck / runAppTests never return
 * unsupported from Node's missing document.
 */
export function installChromeGateRunners() {
  setPreviewCheckRunner(async (opts) => {
    const waitMs = clampPreviewWaitMs(opts.waitMs)
    let srcdoc
    try {
      srcdoc = buildRuntimeDocument(opts.files, opts.entry, {
        storageSnapshot: {},
        cloudApiBase: getCloudApiBase(),
        observeConsole: true,
        ...(opts.documentOptions || {}),
      }).srcdoc
    } catch (err) {
      const bootError = err instanceof Error ? err.message : String(err)
      return {
        ok: false,
        waitMs,
        bootError,
        errors: [{ type: 'error', message: bootError }],
        consoles: [],
      }
    }
    return await runPreviewSrcdocInChrome(srcdoc, waitMs)
  })

  setAppTestRunner(async (opts) => {
    const waitMs = clampAppTestWaitMs(opts.waitMs)
    const suite = opts.suite || 'all'
    const capabilityMode = opts.capabilityMode === 'live' ? 'live' : 'stub'
    const files = opts.files
    const uiPaths = listUiTestPaths(files)
    const unitPaths = listUnitTestPaths(files)
    const wantUi = suite === 'ui' || suite === 'all'
    const wantUnit = suite === 'unit' || suite === 'all'

    if (!uiPaths.length && !unitPaths.length) {
      return {
        ok: true,
        waitMs,
        empty: true,
        suite,
        capabilityMode,
        results: [],
        screenshots: [],
        runtimeErrors: [],
        message: '未找到可跑测试文件（tests/ui.js / tests/unit.js 等）',
      }
    }

    const merged = {
      ok: true,
      waitMs,
      suite,
      capabilityMode,
      results: [],
      screenshots: [],
      runtimeErrors: [],
    }

    if (wantUi && uiPaths.length) {
      const srcdoc = buildRuntimeDocument(files, opts.entry || 'index.html', {
        storageSnapshot: {},
        capabilityBridge: true,
        cloudApiBase: getCloudApiBase(),
        testHarness: true,
        appendScripts: uiPaths.map((p) => files[p] || ''),
      }).srcdoc
      const uiResult = await runAppTestSrcdocInChrome(srcdoc, waitMs, 'ui')
      if (uiResult.unsupported) {
        throw new Error('app test returned unsupported inside Chrome runner')
      }
      merged.ok = merged.ok && uiResult.ok
      merged.results.push(
        ...(uiResult.results || []).map((r) => ({
          ...r,
          name: r.name ? `ui:${r.name}` : 'ui',
        })),
      )
      merged.screenshots.push(...(uiResult.screenshots || []))
      merged.runtimeErrors.push(...(uiResult.runtimeErrors || []))
      if (uiResult.message) merged.message = uiResult.message
    }

    if (wantUnit && unitPaths.length) {
      const includeSet = new Set()
      for (const p of unitPaths) {
        for (const inc of parseUnitIncludes(files[p] || '')) {
          if (files[inc] != null) includeSet.add(inc)
        }
      }
      const includeScripts = [...includeSet]
        .sort()
        .map((p) => [p, files[p]])
      const testScripts = unitPaths.map((p) => files[p] || '')
      const srcdoc = buildUnitTestDocument({
        includeScripts,
        testScripts,
        storageSnapshot: {},
      }).srcdoc
      const unitResult = await runAppTestSrcdocInChrome(srcdoc, waitMs, 'unit')
      if (unitResult.unsupported) {
        throw new Error('unit test returned unsupported inside Chrome runner')
      }
      merged.ok = merged.ok && unitResult.ok
      merged.results.push(
        ...(unitResult.results || []).map((r) => ({
          ...r,
          name: r.name ? `unit:${r.name}` : 'unit',
        })),
      )
      merged.screenshots.push(...(unitResult.screenshots || []))
      merged.runtimeErrors.push(...(unitResult.runtimeErrors || []))
    }

    return merged
  })
}

export function uninstallChromeGateRunners() {
  setPreviewCheckRunner(null)
  setAppTestRunner(null)
}

/**
 * @param {{
 *   root: string,
 *   appId: string,
 *   only?: 'all'|'meta'|'syntax'|'preview'|'test',
 *   requireTests?: boolean,
 * }} opts
 */
export async function verifyAppAtRoot(opts) {
  const only = opts.only || 'all'
  const requireTests = opts.requireTests === true
  const workspace = loadAppWorkspaceFromRoot(opts.root, opts.appId)
  const { files, entry, id, name, meta } = workspace

  /** @type {Record<string, unknown>} */
  const report = {
    ok: true,
    appId: id,
    name,
    entry,
    root: opts.root,
    only,
    requireTests,
  }

  const runMeta = only === 'all' || only === 'meta'
  const runSyntax = only === 'all' || only === 'syntax'
  const runPreview = only === 'all' || only === 'preview'
  const runTest = only === 'all' || only === 'test'

  if (runMeta) {
    const metaResult = runMetaGate({ meta, files })
    report.meta = metaResult
    if (!metaResult.ok) report.ok = false
  }

  if (runSyntax) {
    const syntax = runSyntaxGate(files)
    report.syntax = syntax
    if (!syntax.ok) report.ok = false
  }

  if (report.ok && runPreview) {
    installChromeGateRunners()
    try {
      const preview = await runPreviewCheck({ files, entry })
      if (preview.unsupported) {
        report.preview = {
          ok: false,
          unsupported: true,
          errors: [
            {
              type: 'error',
              message:
                'preview unsupported — Chrome page runner did not run (internal bug)',
            },
          ],
        }
        report.ok = false
      } else {
        report.preview = {
          ok: preview.ok,
          waitMs: preview.waitMs,
          errors: preview.errors,
          consoles: preview.consoles,
          unresolved: preview.unresolved,
          bootError: preview.bootError,
        }
        if (!preview.ok) report.ok = false
      }
    } catch (err) {
      report.preview = {
        ok: false,
        errors: [
          {
            type: 'error',
            message: err instanceof Error ? err.message : String(err),
          },
        ],
      }
      report.ok = false
    } finally {
      uninstallChromeGateRunners()
    }
  }

  if (runTest) {
    const hasTests = hasRunnableAppTests(files)
    if (!hasTests) {
      if (requireTests) {
        report.tests = {
          status: 'failed',
          ok: false,
          message: 'require-tests: missing tests/ui.js (or no runnable tests)',
        }
        report.ok = false
      } else {
        report.tests = 'skipped'
        // Do not claim tests passed; umbrella may still be ok for first version.
      }
    } else if (report.ok || only === 'test') {
      // When only=test, run even if prior steps failed is N/A; when all, skip
      // tests after preview fail to save time — still document skipped reason.
      if (!report.ok && only === 'all') {
        report.tests = 'skipped'
        report.testsSkipReason = 'preview_or_syntax_failed'
      } else {
        installChromeGateRunners()
        try {
          const testResult = await runAppTests({
            files,
            entry,
            suite: 'all',
            appId: id,
            // Preview already spent a Chrome launch; leave room for UI walks.
            waitMs: 5000,
          })
          if (testResult.unsupported) {
            report.tests = {
              status: 'failed',
              ok: false,
              unsupported: true,
              message:
                'tests unsupported — Chrome page runner did not run (internal bug)',
            }
            report.ok = false
          } else {
            report.tests = {
              status: testResult.ok ? 'passed' : 'failed',
              ok: testResult.ok,
              empty: testResult.empty,
              results: testResult.results,
              runtimeErrors: testResult.runtimeErrors,
              message: testResult.message,
              bootError: testResult.bootError,
            }
            if (!testResult.ok) report.ok = false
          }
        } catch (err) {
          report.tests = {
            status: 'failed',
            ok: false,
            message: err instanceof Error ? err.message : String(err),
          }
          report.ok = false
        } finally {
          uninstallChromeGateRunners()
        }
      }
    }
  }

  if ((only === 'all' || only === 'test') && report.tests === undefined) {
    report.tests = 'skipped'
  }

  return report
}

/**
 * List app ids under root/apps that have a files/ directory.
 * @param {string} root
 */
export function listAppIdsAtRoot(root) {
  const appsDir = join(root, 'apps')
  if (!existsSync(appsDir) || !statSync(appsDir).isDirectory()) return []
  return readdirSync(appsDir).filter((id) => {
    const files = join(appsDir, id, 'files')
    try {
      return existsSync(files) && statSync(files).isDirectory()
    } catch {
      return false
    }
  })
}
