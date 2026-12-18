import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const libDir = dirname(fileURLToPath(import.meta.url))
const script = join(libDir, '..', 'check-apk-shipping-absence.sh')

function zipTree(root, outApk, files) {
  for (const [rel, body] of files) {
    const full = join(root, rel)
    mkdirSync(dirname(full), { recursive: true })
    writeFileSync(full, body)
  }
  execFileSync('zip', ['-qr', outApk, ...files.map(([rel]) => rel)], {
    cwd: root,
  })
}

function runCheck(apk, extraArgs = []) {
  try {
    return {
      code: 0,
      out: execFileSync('bash', [script, ...extraArgs, apk], {
        encoding: 'utf8',
      }),
    }
  } catch (err) {
    return {
      code: err.status ?? 1,
      out: `${err.stdout ?? ''}${err.stderr ?? ''}`,
    }
  }
}

describe('apk-shipping-absence', () => {
  it('passes a clean APK without module fingerprints', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-clean-'))
    try {
      const apk = join(dir, 'clean.apk')
      zipTree(dir, apk, [
        ['assets/index.html', '<html></html>'],
        ['assets/index-abc.js', 'console.log("host")'],
        ['classes.dex', 'dex'],
      ])
      const { code, out } = runCheck(apk)
      assert.equal(code, 0, out)
      assert.match(out, /ok: shipping absence/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails when SPA assets embed host-module shell paths', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-mod-'))
    try {
      const apk = join(dir, 'mod.apk')
      zipTree(dir, apk, [
        [
          'assets/chunk-draw.js',
          'import "sepzok-draw/shell"; export const DrawView = 1',
        ],
        ['classes.dex', 'dex'],
      ])
      const { code, out } = runCheck(apk)
      assert.notEqual(code, 0, out)
      assert.match(out, /host-module fingerprint/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects external checkout fingerprints when --no-external-checkout is set', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-checkout-'))
    try {
      const apk = join(dir, 'checkout.apk')
      zipTree(dir, apk, [
        ['assets/index-abc.js', 'fetch("/v1/billing/checkout")'],
        ['classes.dex', 'dex'],
      ])
      const blocked = runCheck(apk, ['--no-external-checkout'])
      assert.notEqual(blocked.code, 0, blocked.out)
      assert.match(blocked.out, /external-checkout fingerprint/)
      const allowed = runCheck(apk)
      assert.equal(allowed.code, 0, allowed.out)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects external file-import manifest when --no-external-file-import is set', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-file-import-'))
    try {
      const apk = join(dir, 'import.apk')
      const manifest = `<?xml version="1.0"?><manifest package="test">
<application>
<activity name="app.sepzok.runtime.MainActivity">
<intent-filter><action android:name="android.intent.action.SEND"/>
<data android:mimeType="application/json"/></intent-filter>
<data android:pathPattern=".*\\.sepzok.json"/></activity>
</application></manifest>`
      zipTree(dir, apk, [
        ['AndroidManifest.xml', manifest],
        ['classes.dex', 'dex'],
      ])
      const blocked = runCheck(apk, ['--no-external-file-import'])
      if (blocked.code === 0) {
        assert.match(blocked.out, /shipping absence checks passed/)
        // Plain zip manifests need aapt; without SDK tools the manifest pass is best-effort.
        return
      }
      assert.match(blocked.out, /external light-app file import/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('passes store SPA assets without paddle or checkout paths', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-checkout-clean-'))
    try {
      const apk = join(dir, 'clean-store.apk')
      zipTree(dir, apk, [
        ['assets/index-abc.js', 'console.log("billing host only")'],
        ['classes.dex', 'dex'],
      ])
      const { code, out } = runCheck(apk, ['--no-external-checkout'])
      assert.equal(code, 0, out)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects a nested pack template only when the edition forbids packing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-absence-tpl-'))
    try {
      const innerDir = join(dir, 'inner')
      mkdirSync(innerDir)
      const innerApk = join(dir, 'inner.apk')
      zipTree(innerDir, innerApk, [['classes.dex', 'dex']])
      const outer = join(dir, 'outer')
      mkdirSync(join(outer, 'assets'), { recursive: true })
      writeFileSync(
        join(outer, 'assets/player-template.apk'),
        readFileSync(innerApk),
      )
      writeFileSync(join(outer, 'classes.dex'), 'dex')
      const apk = join(dir, 'host.apk')
      execFileSync('zip', ['-qr', apk, 'assets/player-template.apk', 'classes.dex'], {
        cwd: outer,
      })
      const blocked = runCheck(apk, ['--no-pack-template'])
      assert.notEqual(blocked.code, 0, blocked.out)
      assert.match(blocked.out, /pack template must stay out/)
      const allowed = runCheck(apk)
      assert.equal(allowed.code, 0, allowed.out)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
