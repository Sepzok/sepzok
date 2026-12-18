import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const dir = path.dirname(fileURLToPath(import.meta.url))
const src = readFileSync(path.join(dir, 'lib/modelExport.js'), 'utf8')

function loadExport() {
  const sandbox: {
    TextEncoder: typeof TextEncoder
    PocketWebGLModelExport?: {
      writeGLB: (parts: unknown[]) => ArrayBuffer
      writeOBJ: (parts: unknown[]) => { obj: string; mtl: string }
      toDataUrl: (buf: ArrayBuffer, mime: string) => string
    }
  } = { TextEncoder }
  vm.runInNewContext(src, sandbox)
  assert.ok(sandbox.PocketWebGLModelExport)
  return sandbox.PocketWebGLModelExport
}

const triangle = {
  name: 'tri',
  translation: [0, 0.5, 0],
  rotation: [0, 0, 0, 1],
  scale: [1, 1, 1],
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: new Uint16Array([0, 1, 2]),
  color: [0.72, 0.54, 0.35],
  metalness: 0.1,
  roughness: 0.6,
}

describe('PocketWebGLModelExport', () => {
  it('writes a glTF binary with magic and JSON chunk', () => {
    const api = loadExport()
    const buf = api.writeGLB([triangle])
    const view = new DataView(buf)
    assert.equal(view.getUint32(0, true), 0x46546c67)
    assert.equal(view.getUint32(4, true), 2)
    assert.equal(view.getUint32(8, true), buf.byteLength)
    const jsonLen = view.getUint32(12, true)
    assert.equal(view.getUint32(16, true), 0x4e4f534a)
    const json = new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)).trim()
    assert.match(json, /"generator":"Sepzok 道具工坊"/)
    assert.match(json, /"POSITION"/)
    assert.match(json, /"baseColorFactor"/)
  })

  it('writes OBJ with vertices and a matching MTL', () => {
    const api = loadExport()
    const pack = api.writeOBJ([triangle])
    assert.match(pack.obj, /^# Sepzok 道具工坊/m)
    assert.match(pack.obj, /^v /m)
    assert.match(pack.obj, /^f /m)
    assert.match(pack.mtl, /newmtl tri/)
    assert.match(pack.mtl, /Kd 0.7200 0.5400 0.3500/)
  })

  it('refuses an empty scene', () => {
    const api = loadExport()
    assert.throws(() => api.writeGLB([]), /没有可导出/)
    assert.throws(() => api.writeOBJ([]), /没有可导出/)
  })
})
