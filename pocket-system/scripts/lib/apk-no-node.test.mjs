import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const libDir = dirname(fileURLToPath(import.meta.url))
const script = join(libDir, '..', 'check-apk-no-node.sh')

const ZIP_WRITER = `
import base64
import json
import sys
import zipfile

out = sys.argv[1]
spec = json.loads(sys.argv[2])
with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_STORED) as zf:
    for entry in spec:
        name = entry["name"]
        if entry.get("binary"):
            data = base64.b64decode(entry["content"])
        else:
            data = entry["content"].encode("utf-8")
        zf.writestr(name, data)
`

function writeZip(outPath, entries) {
  execFileSync('python3', ['-c', ZIP_WRITER, outPath, JSON.stringify(entries)])
}

function runCheck(apk) {
  try {
    return {
      code: 0,
      out: execFileSync('bash', [script, apk], { encoding: 'utf8' }),
      err: '',
    }
  } catch (err) {
    return {
      code: err.status ?? 1,
      out: err.stdout ?? '',
      err: err.stderr ?? '',
    }
  }
}

describe('apk-no-node', () => {
  it('passes when no forbidden tokens are present', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-clean-'))
    try {
      const apk = join(dir, 'clean.apk')
      writeZip(apk, [{ name: 'classes.dex', content: 'HelloLocal' }])
      const { code, out } = runCheck(apk)
      assert.equal(code, 0, `${out}`)
      assert.match(out, /ok: no node payloads/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('ignores the core seam name that only contains the class token inside a longer identifier', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-seam-'))
    try {
      const apk = join(dir, 'seam.apk')
      writeZip(apk, [{ name: 'assets/replicaBridge.js', content: 'function isOpenAppReplicaAvailable(){return false}' }])
      const { code, out, err } = runCheck(apk)
      assert.equal(code, 0, `${out}\n${err}`)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails when the class name starts an identifier', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-class-'))
    try {
      const apk = join(dir, 'class.apk')
      writeZip(apk, [{ name: 'classes.dex', content: 'Lapp/sepzok/runtime/lan/OpenAppReplicaCore;' }])
      const { code, err } = runCheck(apk)
      assert.equal(code, 1, err)
      assert.match(err, /OpenAppReplica/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails when entry bytes contain OpenAppReplica', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-bytes-'))
    try {
      const apk = join(dir, 'replica.apk')
      writeZip(apk, [{ name: 'classes.dex', content: 'OpenAppReplica' }])
      const { code, err } = runCheck(apk)
      assert.equal(code, 1, err)
      assert.match(err, /OpenAppReplica/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails when entry name contains runtime/lan', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-name-'))
    try {
      const apk = join(dir, 'lan.apk')
      writeZip(apk, [{ name: 'runtime/lan/Foo.class', content: 'harmless' }])
      const { code, err } = runCheck(apk)
      assert.equal(code, 1, err)
      assert.match(err, /runtime\/lan/)
      assert.match(err, /runtime\/lan\/Foo\.class/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('fails on nested assets/*.apk with forbidden bytes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'apk-node-nested-'))
    try {
      const inner = join(dir, 'inner.apk')
      writeZip(inner, [{ name: 'stubs/Dispatch.class', content: 'PackageTransfer' }])
      const innerB64 = readFileSync(inner).toString('base64')
      const outer = join(dir, 'outer.apk')
      writeZip(outer, [
        { name: 'assets/player.apk', content: innerB64, binary: true },
      ])
      const { code, err } = runCheck(outer)
      assert.equal(code, 1, err)
      assert.match(err, /PackageTransfer/)
      assert.match(err, /assets\/player\.apk/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('exits 2 when archive path is missing', () => {
    const { code, err } = runCheck(join(tmpdir(), 'no-such-archive.apk'))
    assert.equal(code, 2)
    assert.match(err, /missing/)
  })
})