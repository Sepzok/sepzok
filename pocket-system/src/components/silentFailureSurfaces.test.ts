import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const read = (rel: string) => readFileSync(join(here, rel), 'utf8')

test('home dock scan failure is shown, not swallowed', () => {
  const src = read('HomeChatDock.tsx')
  assert.doesNotMatch(src, /onScan\(\)\s*\.catch\(\(\) => \{\}\)/)
  assert.match(src, /setScanError\(/)
  assert.match(src, /<HostToast/)
})

test('error detail fold shows a copy failure label', () => {
  const src = read('../views/studio/StudioErrorDetailFold.tsx')
  assert.match(src, /setCopyFailed\(true\)/)
  assert.match(src, /chat\.bubble\.copyFailed/)
})

test('home info bar announces notices and paging, not the rotating tip facets', () => {
  const src = read('HostHomeInfoBar.tsx')
  for (const id of ['home-info-tip', 'home-info-device-status']) {
    const at = src.indexOf(`data-testid="${id}"`)
    assert.ok(at > 0, id)
    assert.doesNotMatch(src.slice(at, src.indexOf('>', at)), /aria-live/)
  }
  assert.match(src, /data-testid="home-info-notice"[\s\S]{0,80}aria-live="polite"/)
})

test('root host chat opens conversation on textarea focus from home strip', () => {
  const src = read('RootHostChatComposer.tsx')
  assert.match(src, /onComposerFocus/)
  assert.match(src, /onOpenVoiceChat\(\)/)
  const dock = read('HomeChatDock.tsx')
  assert.match(dock, /home-chat-dock-composer-slot/)
})

test('home-strip send opens conversation instead of silently dropping the message', () => {
  const src = read('RootHostChatComposer.tsx')
  const onSendAt = src.indexOf('const onSend = useCallback')
  assert.ok(onSendAt > 0)
  const onSend = src.slice(onSendAt, src.indexOf('onComposerFocus', onSendAt))
  assert.match(onSend, /onOpenVoiceChat\(\)/)
  assert.match(onSend, /queueHostChatPendingSend/)
  assert.doesNotMatch(onSend, /^\s*bridge\?\.send\(payload\)\s*$/m)
})
