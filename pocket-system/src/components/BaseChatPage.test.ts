import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const base = readFileSync(join(here, 'BaseChatPage.tsx'), 'utf8')
const voice = readFileSync(
  join(here, '../views/library/VoiceChatPage.tsx'),
  'utf8',
)
const frame = readFileSync(join(here, 'HostChatThreadFrame.tsx'), 'utf8')
const project = readFileSync(join(here, '../views/ProjectView.tsx'), 'utf8')
const sheet = readFileSync(
  join(here, '../views/studio/StudioCreateSheet.tsx'),
  'utf8',
)

describe('BaseChatPage shared shell', () => {
  it('exports BaseChatPage with body and foot slots', () => {
    assert.match(base, /export function BaseChatPage/)
    assert.match(base, /data-base-chat-page/)
    assert.match(base, /base-chat-page-body/)
    assert.match(base, /base-chat-page-foot/)
  })

  it('is mounted from daily, project, and create surfaces', () => {
    assert.match(voice, /HostChatThreadFrame/)
    assert.match(frame, /BaseChatPage/)
    assert.match(project, /BaseChatPage/)
    assert.match(sheet, /BaseChatPage/)
  })
})
