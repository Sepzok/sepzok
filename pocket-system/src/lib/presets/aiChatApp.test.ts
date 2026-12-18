import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  AI_CHAT_REQUESTED_CAPABILITIES,
  getAiChatFiles,
} from './aiChatApp.ts'

describe('ai-chat voice-first', () => {
  it('declares speech_recognize', () => {
    const speech = AI_CHAT_REQUESTED_CAPABILITIES.find(
      (c) => c.connectionId === 'sepzok-speech',
    )
    assert.ok(speech)
    assert.ok(speech.capabilities.includes('speech_recognize'))
  })

  it('ships hold-to-talk WAV helper', () => {
    const files = getAiChatFiles()
    assert.match(files['voice-input.js'] || '', /sepzok\.speech\.record/)
    assert.match(files['voice-input.js'] || '', /PocketVoiceInput/)
    assert.doesNotMatch(files['voice-input.js'] || '', /getUserMedia\s*\(/)
    assert.match(files['index.html'] || '', /voice-input\.js/)
    assert.doesNotMatch(files['voice-input.js'] || '', /new MediaRecorder/)
    assert.match(files['voice-input.js'] || '', /pendingAfterStart = 'stop'/)
    assert.doesNotMatch(files['voice-input.js'] || '', /点一下结束/)
    assert.doesNotMatch(files['voice-input.js'] || '', /voice-listening-strip/)
    assert.doesNotMatch(files['voice-input.js'] || '', /正在聆听/)
    assert.match(files['voice-input.js'] || '', /syncHoldLabel/)
    assert.match(files['voice-listening.css'] || '', /pocket-voice-hold-pulse/)
    assert.match(files['voice-listening.css'] || '', /\.has-live/)
    assert.match(files['voice-input.js'] || '', /sepzok\.speech\.record/)
    assert.match(files['voice-input.js'] || '', /snapshot/)
    assert.match(files['voice-input.js'] || '', /liveText/)
  })
})
