import assert from 'node:assert/strict'
import test from 'node:test'

// Node runs this file in its own process. Set the same compile flag as Vite
// before loading the runtime, without relying on the browser host identity.
test('personal Web builds preserve scripts and private storage but omit host access', async () => {
  Object.assign(globalThis, { __PERSONAL_WEB__: true })
  const { personalActionAllowed, PERSONAL_SANDBOX } = await import('./personalWeb.ts')
  const { buildRuntimeDocument } = await import('./runtime/buildDocument.ts')
  const { externalFileImportOn } = await import('./fileImport/external.ts')
  const { buildAppsActionItems } = await import('./appsActionItems.ts')
  const { IOS_STORE_WEB_TIER_OFF_KEYS } = await import('./webPwa/iosStoreWebTier.ts')
  const options = Object.fromEntries(IOS_STORE_WEB_TIER_OFF_KEYS.map(key => [key, true]))
  const ids = buildAppsActionItems({} as Parameters<typeof buildAppsActionItems>[0]).map(item => item.id)
  assert.ok(ids.includes('edit') && ids.includes('createPrompt'))
  for (const id of ['share', 'shareMine', 'packApk', 'exportWeb', 'export', 'copy', 'importBackup']) {
    assert.equal(personalActionAllowed(id), false, id)
    assert.ok(!ids.some(item => item === id))
  }
  assert.equal(externalFileImportOn(), false)
  assert.equal(PERSONAL_SANDBOX, 'allow-scripts allow-modals')
  for (const preview of [false, true]) {
    const { srcdoc } = buildRuntimeDocument({
      'index.html': '<html><head></head><body><script src="app.js"></script></body></html>',
      'app.js': 'document.title = "personal-script"; // sepzok.clipboard sepzok.connections',
    }, 'index.html', {
      ...options, observeConsole: preview,
      cloudApiBase: 'https://example.invalid/private-api',
      storageSnapshot: { note: 'saved-before-reopen' },
    })
    assert.match(srcdoc, /personal-script/)
    assert.match(srcdoc, /saved-before-reopen/)
    assert.doesNotMatch(srcdoc, /private-api|__sepzok(?:Host|Session|Clipboard|Camera|Files|Connections|Share|Device|Media|Cloud|Capability|Gamepad|Motion|Harness)Injected|data-sepzap-home/)
  }
})

test('mounted personal frames cannot dispatch native requests or install external packages', async () => {
  Object.assign(globalThis, { __PERSONAL_WEB__: true })
  const { createRunnerFrameOnMessage } = await import('../components/runnerFrameOnMessage.ts')
  const { installOrUpdateFromPackage } = await import('./appsDedupe.ts')
  const { applyRepairPackage } = await import('./diagnostics/applyRepairDelivery.ts')
  const { installOfficialPackage } = await import('./officialInstall.ts')
  const source = { postMessage: () => assert.fail('unexpected host response') }
  // A blocked message must stop before resolving app metadata, grants or handlers.
  const ctx = {
    iframeRef: { current: { contentWindow: source } },
    get appIdRef() { return assert.fail('unexpected host dispatch') },
  } as unknown as Parameters<typeof createRunnerFrameOnMessage>[0]
  const receive = createRunnerFrameOnMessage(ctx)
  for (const channel of ['sepzok-host', 'sepzok-camera', 'sepzok-files', 'sepzap-capability', 'sepzap-clipboard', 'sepzok-session', 'sepzap-share']) {
    receive({ source, data: { source: channel, type: 'request', id: 1, method: 'listApps' } } as unknown as MessageEvent)
  }
  const pkg = {} as Parameters<typeof installOrUpdateFromPackage>[0]
  await assert.rejects(installOrUpdateFromPackage(pkg), /External packages/)
  await assert.rejects(applyRepairPackage(pkg, 'existing'), /External packages/)
  await assert.rejects(installOfficialPackage('{}'), /External packages/)
})
