import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  hostSpacesForCapabilityRequest,
  hostSpacesForLightAppRuntime,
  hostSpacesForRequestedCapabilities,
  lightAppPortSpace,
} from './lightAppCapabilityMap.ts'
import { HOST_SPACES } from './hostPlugins.ts'

describe('lightAppCapabilityMap', () => {
  it('maps speech_recognize to ASR host space only', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'pocket-speech',
        capabilities: ['speech_recognize'],
      }),
      [HOST_SPACES.speechAsr],
    )
  })

  it('maps speech_synthesis to TTS host space only', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-speech',
        capabilities: ['speech_synthesis'],
      }),
      [HOST_SPACES.speechTts],
    )
  })

  it('maps both speech caps when declared together', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-speech',
        capabilities: ['speech_recognize', 'speech_synthesis'],
      }),
      [HOST_SPACES.speechAsr, HOST_SPACES.speechTts],
    )
  })

  it('maps sepzok-activity to device.activity', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-activity',
        capabilities: ['activity_steps'],
      }),
      [HOST_SPACES.deviceActivity],
    )
  })

  it('maps sepzok-motion to device.motion', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-motion',
        capabilities: ['motion'],
      }),
      [HOST_SPACES.deviceMotion],
    )
  })

  it('maps sepzok-gamepad to gamepad.bridge', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-gamepad',
        capabilities: ['gamepad'],
      }),
      [HOST_SPACES.deviceGamepad],
    )
  })

  it('maps sepzok-shake to device.motion', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-shake',
        capabilities: ['shake'],
      }),
      [HOST_SPACES.deviceMotion],
    )
  })

  it('maps sepzok-media to device.media', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-media',
        capabilities: ['media_pick'],
      }),
      [HOST_SPACES.deviceMedia],
    )
  })

  it('maps sepzok-files to the light-app space, not device.media', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-files',
        capabilities: ['files_save'],
      }),
      [HOST_SPACES.lightApp],
    )
  })

  it('maps sepzok-store to the light-app space', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-store',
        capabilities: ['store_read'],
      }),
      [HOST_SPACES.lightApp],
    )
  })

  it('maps sepzok-llm to llm.chat', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-llm',
        capabilities: ['chat_completions'],
      }),
      [HOST_SPACES.llmChat],
    )
  })

  it('does not AND sepzok-translate engines into instance requires', () => {
    const requests = [
      { connectionId: 'sepzok-translate', capabilities: ['translate'] },
    ]
    assert.deepEqual(
      hostSpacesForCapabilityRequest(requests[0]!),
      [HOST_SPACES.chatOnDevice, HOST_SPACES.llmChat],
    )
    const runtime = hostSpacesForLightAppRuntime(requests)
    assert.equal(runtime.includes(HOST_SPACES.chatOnDevice), false)
    assert.equal(runtime.includes(HOST_SPACES.llmChat), false)
    assert.equal(runtime.includes(HOST_SPACES.lightApp), true)
  })

  it('maps sepzok-translate to chat.ondevice and llm.chat', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-translate',
        capabilities: ['translate'],
      }),
      [HOST_SPACES.chatOnDevice, HOST_SPACES.llmChat],
    )
  })

  it('maps sepzok-reply to chat.reply', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-reply',
        capabilities: ['chat_completions'],
      }),
      [HOST_SPACES.chatReply],
    )
  })

  it('maps sepzok-camera to device.media', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-camera',
        capabilities: ['camera_preview'],
      }),
      [HOST_SPACES.deviceMedia],
    )
  })

  it('maps sepzok-detect to vision.detect', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-detect',
        capabilities: ['detect'],
      }),
      [HOST_SPACES.visionDetect],
    )
  })

  it('maps sepzok-video to video.edit', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-video',
        capabilities: ['edit'],
      }),
      [HOST_SPACES.videoEdit],
    )
  })

  it('maps sepzok-ocr to vision.ocr', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-ocr',
        capabilities: ['recognize'],
      }),
      [HOST_SPACES.visionOcr],
    )
  })

  it('maps sepzok-image to image.ondevice', () => {
    assert.deepEqual(
      hostSpacesForCapabilityRequest({
        connectionId: 'sepzok-image',
        capabilities: ['image_generation'],
      }),
      [HOST_SPACES.imageOnDevice],
    )
  })

  it('includes runtime.light-app for all apps', () => {
    const spaces = hostSpacesForRequestedCapabilities([
      { connectionId: 'sepzok-web', capabilities: ['web_search'] },
    ])
    assert.equal(spaces.includes(HOST_SPACES.lightApp), true)
    assert.equal(spaces.includes(HOST_SPACES.webSearch), true)
  })

  it('uses appId in port space names', () => {
    assert.equal(
      lightAppPortSpace('abc', 'material.ready'),
      'app.port.abc.material.ready',
    )
  })
})
