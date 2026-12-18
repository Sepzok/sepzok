import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { EMPTY_HOST_ENGINE_COPY } from './emptyHostCopy.ts'

const ABSENT = [
  ['../../../plugins/ondevice-engine-sherpa/absent.json', EMPTY_HOST_ENGINE_COPY.speech],
  ['../../../plugins/ondevice-engine-llamacpp/absent.json', EMPTY_HOST_ENGINE_COPY.llm],
  ['../../../plugins/ondevice-engine-sdcpp/absent.json', EMPTY_HOST_ENGINE_COPY.image],
  ['../../../plugins/ondevice-base/absent.json', EMPTY_HOST_ENGINE_COPY.ondevice],
] as const

describe('empty host engine copy', () => {
  it('uses the install-package sentence in each engine absent envelope', () => {
    for (const [rel, sentence] of ABSENT) {
      const doc = JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'))
      assert.equal(doc.default.body.error, sentence, rel)
      assert.equal(sentence.startsWith('当前安装包没有'), true)
    }
  })
})
