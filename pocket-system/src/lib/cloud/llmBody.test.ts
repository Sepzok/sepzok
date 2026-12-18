import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { describe, it } from 'node:test'
import {
  OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET,
  OFFICIAL_LLM_HTTP_SAFE_BODY_BYTES,
  WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET,
  encodeOfficialLlmBody,
  llmContextJsonByteBudget,
  officialLlmBodyOverLimit,
  toArrayBuffer,
  utf8ByteLength,
} from './llmBody.ts'

describe('encodeOfficialLlmBody', () => {
  it('uses octet-stream raw JSON for a typical chat', async () => {
    const body = {
      messages: [
        {
          role: 'user',
          content: '摩斯电台预览报错 '.repeat(2000),
        },
      ],
    }
    const encoded = await encodeOfficialLlmBody(body)
    assert.ok(encoded.rawBytes > 20_000)
    assert.equal(encoded.wireBytes, encoded.rawBytes)
    assert.equal(encoded.headers['Content-Type'], 'application/octet-stream')
    assert.equal(encoded.headers['Content-Encoding'], undefined)
    assert.equal(new TextDecoder().decode(encoded.payload), encoded.rawJson)
    assert.equal(officialLlmBodyOverLimit(encoded), false)
  })

  it('uses the same format for a long thread', async () => {
    const body = {
      messages: [
        {
          role: 'user',
          content: randomBytes(100_000).toString('base64'),
        },
      ],
    }
    const encoded = await encodeOfficialLlmBody(body)
    assert.ok(encoded.rawBytes > 100_000)
    assert.equal(encoded.headers['Content-Type'], 'application/octet-stream')
    assert.equal(encoded.headers['Content-Encoding'], undefined)
    assert.equal(officialLlmBodyOverLimit(encoded), false)
  })

  it('uses the same format for a tiny body', async () => {
    const encoded = await encodeOfficialLlmBody({ messages: [] })
    assert.ok(encoded.rawBytes < 64)
    assert.equal(encoded.headers['Content-Type'], 'application/octet-stream')
    assert.equal(encoded.headers['Content-Encoding'], undefined)
  })

  it('keeps a few seconds of 16 kHz WAV ASR JSON under the 6MB cap', async () => {
    // 3s 16 kHz s16le ≈ 96KB raw → ~128KB base64 JSON; over the 100KB text cap.
    const pcm = randomBytes(16_000 * 2 * 3)
    const encoded = await encodeOfficialLlmBody({
      audioBase64: pcm.toString('base64'),
      format: 'wav',
      sampleRate: 16_000,
    })
    assert.ok(encoded.rawBytes > 100_000)
    assert.equal(encoded.headers['Content-Type'], 'application/octet-stream')
    assert.equal(officialLlmBodyOverLimit(encoded), false)
  })

  it('flags a wire body over the 6MB-safe cap', async () => {
    const encoded = await encodeOfficialLlmBody({ messages: [] })
    assert.equal(
      officialLlmBodyOverLimit({
        ...encoded,
        wireBytes: OFFICIAL_LLM_HTTP_SAFE_BODY_BYTES + 1,
      }),
      true,
    )
    assert.equal(utf8ByteLength('测'), 3)
  })

  it('reuses the TextEncoder buffer when the view covers it', async () => {
    const encoded = await encodeOfficialLlmBody({ messages: [] })
    const raw = new TextEncoder().encode(encoded.rawJson)
    assert.equal(encoded.payload.byteLength, raw.byteLength)
    if (
      raw.byteOffset === 0 &&
      raw.byteLength === raw.buffer.byteLength &&
      raw.buffer instanceof ArrayBuffer
    ) {
      const again = toArrayBuffer(raw)
      assert.equal(again, raw.buffer)
    }
  })
})

describe('llmContextJsonByteBudget', () => {
  it('caps the web-loop V8 path at 768KiB and keeps desktop official at 4MiB', () => {
    assert.equal(WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET, 768 * 1024)
    assert.equal(OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET, 4 * 1024 * 1024)
    assert.equal(
      llmContextJsonByteBudget({ nativeShell: true }),
      WEBVIEW_LLM_CONTEXT_JSON_BYTE_BUDGET,
    )
    assert.equal(
      llmContextJsonByteBudget({ nativeShell: false }),
      OFFICIAL_LLM_CONTEXT_JSON_BYTE_BUDGET,
    )
  })

  it('asserts the native loop must not use the 768KiB WebView budget', () => {
    assert.throws(
      () => llmContextJsonByteBudget({ nativeLoopAssembled: true }),
      /ART \/ org\.json/,
    )
  })
})
