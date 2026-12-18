#!/usr/bin/env node
/** Copy official k2-fsa sherpa-onnx 1.13.7 engine-only WASM + JS glue into public/. */
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'sherpa-onnx')
const VERSION = '1.13.7'
const WASM = 'sherpa-onnx-wasm-nodejs.wasm'
const WASM_SHA256 = 'ef5926d45aae2738dabf649a5f626cf9827ba18f45453840c56eebb31ca2dd1b'
const JS_FILES = [
  'sherpa-onnx-asr.js',
  'sherpa-onnx-tts.js',
  'sherpa-onnx-wasm-nodejs.js',
  'sherpa-onnx-wave.js',
]
const UPSTREAM_HEADER =
  '/* Upstream glue from k2-fsa/sherpa-onnx, Apache-2.0. See ./LICENSE-APACHE-2.0 and ./NOTICE. SPDX-License-Identifier: Apache-2.0 */\n'
const NPM_TGZ = `https://registry.npmjs.org/sherpa-onnx/-/sherpa-onnx-${VERSION}.tgz`

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

async function download(url, dest) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`download ${url} failed ${res.status}`)
  mkdirSync(dirname(dest), { recursive: true })
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest))
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const wasmDest = join(OUT, WASM)
  if (existsSync(wasmDest) && sha256File(wasmDest) === WASM_SHA256) {
    console.log(`fetch-sherpa-wasm: ${WASM} already present`)
    return
  }
  const work = join(tmpdir(), `sherpa-onnx-${VERSION}`)
  mkdirSync(work, { recursive: true })
  const tgz = join(work, `sherpa-onnx-${VERSION}.tgz`)
  await download(NPM_TGZ, tgz)
  const extract = join(work, 'pkg')
  mkdirSync(extract, { recursive: true })
  const tar = spawnSync('tar', ['-xzf', tgz, '-C', extract], { encoding: 'utf8' })
  if (tar.status !== 0) throw new Error(tar.stderr || 'tar failed')
  const pkg = join(extract, 'package')
  const wasmSrc = join(pkg, WASM)
  if (sha256File(wasmSrc) !== WASM_SHA256) {
    throw new Error(`sherpa wasm sha mismatch`)
  }
  writeFileSync(wasmDest, readFileSync(wasmSrc))
  for (const name of JS_FILES) {
    const src = join(pkg, name)
    if (!existsSync(src)) throw new Error(`missing ${name} in sherpa-onnx ${VERSION}`)
    const text = readFileSync(src, 'utf8')
    const body = text.startsWith(UPSTREAM_HEADER) ? text : UPSTREAM_HEADER + text
    writeFileSync(join(OUT, name), body)
  }
  console.log(`fetch-sherpa-wasm: wrote ${WASM} + glue js`)
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
