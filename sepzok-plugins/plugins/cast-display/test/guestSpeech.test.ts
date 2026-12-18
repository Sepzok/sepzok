import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { OFFICIAL_SPEECH_PACKS_BASE } from '../../../src/lib/cloud/officialEndpoints.ts'
import {
  SPEECH_ENGINE_WASM_BYTES,
  SPEECH_ENGINE_WASM_FILE,
  SPEECH_ENGINE_WASM_PACK_ID,
  SPEECH_ENGINE_WASM_SHA256,
  SPEECH_ENGINE_WASM_URL,
} from '../../ondevice-engine-sherpa/web/ondevice/engine.ts'
import {
  SPEECH_ASR_ONDEVICE_ZH_ID,
  SPEECH_TTS_ONDEVICE_XIAOYA_ID,
} from '../../../src/lib/speech/ondevice/ids.ts'
import { getSpeechPack } from '../../ondevice-engine-sherpa/web/ondevice/packs.ts'
import { buildGuestSrcdoc } from '../web/displayCast/guestSrcdoc.ts'
import { renderDisplayDiscoverHtml } from '../web/displayCast/discoverHtml.ts'
import { renderDisplayGuestHtml } from '../web/displayCast/guestHtml.ts'
import {
  EXTRACT_TAR_BZ2_JS,
  SEEK_BZIP_BROWSER_JS,
} from '../web/displayCast/guestSpeechBzip.generated.js'
import { getExtractTarBz2Js, getSeekBzipBrowserJs } from '../web/displayCast/guestSpeechExtract.mjs'
import { getGuestSpeechHostJs } from '../web/displayCast/guestSpeechHost.mjs'
import {
  GUEST_SPEECH_ASR,
  GUEST_SPEECH_ENGINE,
  GUEST_SPEECH_PACKS_BASE,
  GUEST_SPEECH_TTS,
  guestSpeechManifest,
} from '../web/displayCast/guestSpeechPacks.mjs'

const fixturePkg = {
  app: {
    files: {
      'index.html': '<!doctype html><html><head></head><body><p>展板</p></body></html>',
    },
  },
}

const here = dirname(fileURLToPath(import.meta.url))

describe('display guest on-device speech', () => {
  it('keeps Node seek-bzip resolve out of the host speech modules', () => {
    const host = readFileSync(join(here, '../web/displayCast/guestSpeechHost.mjs'), 'utf8')
    const html = readFileSync(join(here, '../web/displayCast/guestHtml.ts'), 'utf8')
    assert.doesNotMatch(host, /model\.int8\.onnx|zh_CN-xiao_ya|tokens\.txt|lexicon\.txt|phone\.fst/)
    assert.doesNotMatch(host, /guestSpeechExtract/)
    assert.doesNotMatch(host, /createRequire/)
    assert.doesNotMatch(host, /node:module/)
    assert.doesNotMatch(host, /node:fs/)
    assert.doesNotMatch(html, /guestSpeechExtract/)
    assert.match(host, /guestSpeechBzip\.generated\.js/)
  })

  it('reads the guest wasm engine from engine.json', () => {
    const handwritten = readFileSync(join(here, '../web/displayCast/guestSpeechPacks.mjs'), 'utf8')
    assert.equal(handwritten.includes('sherpa'), false)
    assert.equal(GUEST_SPEECH_ENGINE.file.length > 0, true)
  })

  it('pins official first-slice URLs and hashes to the speech catalog', () => {
    const zh = getSpeechPack(SPEECH_ASR_ONDEVICE_ZH_ID)
    const xiaoya = getSpeechPack(SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.ok(zh && xiaoya)
    assert.equal(GUEST_SPEECH_PACKS_BASE, OFFICIAL_SPEECH_PACKS_BASE)
    assert.equal(GUEST_SPEECH_ENGINE.packId, SPEECH_ENGINE_WASM_PACK_ID)
    assert.equal(GUEST_SPEECH_ENGINE.file, SPEECH_ENGINE_WASM_FILE)
    assert.equal(GUEST_SPEECH_ENGINE.sha256, SPEECH_ENGINE_WASM_SHA256)
    assert.equal(GUEST_SPEECH_ENGINE.bytes, SPEECH_ENGINE_WASM_BYTES)
    assert.equal(GUEST_SPEECH_ASR.id, SPEECH_ASR_ONDEVICE_ZH_ID)
    assert.equal(GUEST_SPEECH_ASR.sha256, zh.sha256)
    assert.equal(GUEST_SPEECH_ASR.bytes, zh.bytes)
    assert.equal(GUEST_SPEECH_TTS.id, SPEECH_TTS_ONDEVICE_XIAOYA_ID)
    assert.equal(GUEST_SPEECH_TTS.sha256, xiaoya.sha256)
    assert.equal(GUEST_SPEECH_TTS.bytes, xiaoya.bytes)
    const man = guestSpeechManifest()
    assert.equal(man.engine.url, '')
    assert.equal(man.asr.url, '')
    assert.equal(man.tts.url, '')
    assert.equal(SPEECH_ENGINE_WASM_URL, '')
  })

  it('inlines a parent host that fetches official packs and blob-workers glue', () => {
    const js = getGuestSpeechHostJs()
    assert.doesNotMatch(js, /https:\/\/[^"'\\\s]+\/speech-packs\//)
    assert.match(js, /speech-engine-ondevice-wasm/)
    assert.match(js, new RegExp(SPEECH_ENGINE_WASM_SHA256))
    assert.match(js, /sepzok-speech-worker\.js/)
    assert.match(js, /new Blob/)
    assert.match(js, /getReader/)
    assert.match(js, /importScripts\\/)
    assert.match(js, /function extractTarBz2/)
    assert.equal(SEEK_BZIP_BROWSER_JS, getSeekBzipBrowserJs())
    assert.equal(EXTRACT_TAR_BZ2_JS, getExtractTarBz2Js())
    assert.match(SEEK_BZIP_BROWSER_JS, /Bunzip/)
    assert.match(SEEK_BZIP_BROWSER_JS, /toString\(16\)\.padStart\(2,"0"\)/)
    assert.match(EXTRACT_TAR_BZ2_JS, /function extractTarBz2/)
    assert.match(js, /model\.int8\.onnx/)
    assert.match(js, /zh_CN-xiao_ya-medium\.onnx/)
    assert.match(js, /phone\.fst/)
    assert.match(js, /frame\.contentWindow/)
    assert.match(js, /AbortController/)
    assert.match(js, /worker = null/)
    assert.doesNotMatch(js, /geekLocalToolsEnabled/)
    assert.doesNotMatch(js, /SPEECH_ENGINE_WASM_LOCAL_URL/)
    assert.doesNotMatch(js, /new Worker\('\/sherpa-onnx/)
    assert.doesNotMatch(js, /new Worker\("\/sherpa-onnx/)
    assert.doesNotMatch(js, /设置 → 语音/)
    assert.doesNotMatch(js, /capability\.invoke/)
  })

  it('extracts a tar.bz2 with the inlined browser bunzip shim', () => {
    const dir = join(tmpdir(), `guest-speech-bz2-${Date.now()}`)
    mkdirSync(dir)
    writeFileSync(join(dir, 'hello.txt'), 'hello-guest-speech')
    const tar = join(dir, 't.tar')
    assert.equal(spawnSync('tar', ['-cf', tar, '-C', dir, 'hello.txt']).status, 0)
    assert.equal(spawnSync('bzip2', ['-k', '-f', tar]).status, 0)
    const bytes = new Uint8Array(readFileSync(`${tar}.bz2`))
    const js = getSeekBzipBrowserJs() + '\n' + getExtractTarBz2Js()
    const extract = new Function(`${js}; return extractTarBz2`)() as (
      archive: Uint8Array,
    ) => Record<string, Uint8Array>
    const out = extract(bytes)
    assert.equal(new TextDecoder().decode(out['hello.txt']), 'hello-guest-speech')
  })

  it('injects sepzok.speech only when the guest switch is on', () => {
    const off = buildGuestSrcdoc(fixturePkg, null)
    const on = buildGuestSrcdoc(fixturePkg, null, { speech: true })
    assert.doesNotMatch(off, /sepzok\.speech/)
    assert.match(on, /sepzok\.speech/)
    assert.match(on, /recognize:/)
    assert.match(on, /speak:/)
    assert.match(on, /sepzok-speech-record/)
    assert.doesNotMatch(on, /capability\.invoke/)
    assert.doesNotMatch(on, /设置 → 语音/)
    assert.doesNotMatch(on, /去设置/)
  })

  it('puts a default-off switch on the computer guest page', () => {
    const html = renderDisplayGuestHtml({
      apiBase: '',
      code: 'abcd1234',
      claimUrl: 'http://192.168.1.8:9/display',
      cloudApiBase: null,
    })
    assert.match(html, /id="speechToggle"/)
    assert.match(html, />设备内语音</)
    assert.match(html, /sepzok-display-speech/)
    assert.match(html, /speechOn/)
    assert.match(html, /\{ speech: speechOn \}/)
    assert.doesNotMatch(html, /https:\/\/[^"'\\\s]+\/speech-packs\//)
    assert.match(html, /if \(speechOn \|\| speechBusy\) turnSpeechOff/)
    assert.doesNotMatch(html, /btn\.disabled = speechBusy/)
    assert.doesNotMatch(html, /geekLocalToolsEnabled/)
    assert.match(html, /var speechOn = false/)
    assert.match(html, /var speechGen = 0/)
  })

  it('keeps the discover page from fetching speech packs', () => {
    const html = renderDisplayDiscoverHtml({
      onlineUrl: 'https://example.test/v1/display/online',
    })
    assert.doesNotMatch(html, /speech-packs/)
    assert.doesNotMatch(html, /speech-engine-ondevice-wasm/)
    assert.doesNotMatch(html, /设备内语音/)
    assert.doesNotMatch(html, /lan-ready/)
  })
})
