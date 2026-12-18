import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { voiceChatEn } from '../i18n/locales/en/voiceChat.ts'
import { voiceChatZh } from '../i18n/locales/zh-CN/voiceChat.ts'

const here = dirname(fileURLToPath(import.meta.url))

function read(rel: string) {
  return readFileSync(join(here, rel), 'utf8')
}

const PENDING_KEYS = [
  'voiceChat.reply.pending.thinking',
  'voiceChat.reply.pending.continuing',
  'voiceChat.reply.pending.slow',
]

describe('home chat pending reply feedback (read-source)', () => {
  it('thread shows a pending row while busy, driven by the reply phase', () => {
    const page = read('../../views/library/HostRootVoiceChatPage.tsx')
    assert.match(page, /<ChatPendingReply/)
    assert.match(page, /busy && !failure[\s\S]{0,80}<ChatPendingReply/)
    assert.match(page, /readVoiceChatReplyPhase/)
    for (const key of PENDING_KEYS) assert.ok(page.includes(key), key)
  })

  it('official assistant reports phases instead of hard-coded copy', () => {
    const run = read('../hostAssistant/run.ts')
    assert.doesNotMatch(run, /text: turn === 0/)
    assert.match(run, /type: 'status', phase:/)
    const reply = read('./reply.ts')
    assert.match(reply, /deps\.onPhase\?\.\(event\.phase\)/)
  })

  it('both locales carry the pending copy', () => {
    for (const key of PENDING_KEYS) {
      assert.ok(voiceChatZh[key], `zh ${key}`)
      assert.ok(voiceChatEn[key], `en ${key}`)
    }
  })
})
