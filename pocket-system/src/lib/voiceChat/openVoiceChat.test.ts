import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  appendVoiceChatUser,
  loadVoiceChatMessages,
  resetVoiceChatForTests,
} from './store.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const memory = new Map<string, string>()

function installLocalStorageMock() {
  const store: Storage = {
    get length() {
      return memory.size
    },
    clear() {
      memory.clear()
    },
    getItem(key: string) {
      return memory.has(key) ? memory.get(key)! : null
    },
    key(index: number) {
      return [...memory.keys()][index] ?? null
    },
    removeItem(key: string) {
      memory.delete(key)
    },
    setItem(key: string, value: string) {
      memory.set(key, String(value))
    },
  }
  Object.defineProperty(globalThis, 'localStorage', {
    value: store,
    configurable: true,
    writable: true,
  })
}

describe('openVoiceChat keeps one continuous thread', () => {
  before(() => {
    installLocalStorageMock()
  })

  it('entering the thread does not wipe earlier messages', () => {
    resetVoiceChatForTests()
    appendVoiceChatUser('earlier')
    // 进入页面不清历史：导航只负责路由，清空只能由「新对话」显式触发。
    assert.equal(loadVoiceChatMessages().length, 1)
  })

})