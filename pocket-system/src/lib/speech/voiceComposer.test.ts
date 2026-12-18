import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  FIELD_HOLD_MS,
  FIELD_HOLD_SLOP_PX,
  catalogAfterSpeechMeFailure,
  composerModeAfterIoChange,
  fieldHoldVoiceAllowed,
  initialComposerMode,
  resolveFieldNativeMenu,
  resolveFieldPlaceholder,
  isSpeechAsrReady,
  modeAfterTranscript,
  parseSpeechCatalog,
  resolveFieldHoldVoicePhase,
  resolvePendingAfterMicGrant,
  resolveVoiceAvailable,
  resolveVoiceHoldLabel,
  shouldAbortMicSession,
  voiceRecognizeJournalContext,
} from './voiceComposer.ts'

describe('speech catalog + composer mode', () => {
  it('parses /v1/me speech catalog', () => {
    assert.equal(parseSpeechCatalog(null), null)
    assert.deepEqual(
      parseSpeechCatalog({ configured: true, tts: true, asr: true }),
      {
        configured: true,
        tts: true,
        asr: true,
        defaultSpeaker: '',
        speakers: [],
        asrResourceId: '',
        ttsResourceId: '',
      },
    )
    assert.deepEqual(parseSpeechCatalog({ configured: true }), {
      configured: true,
      tts: true,
      asr: true,
      defaultSpeaker: '',
      speakers: [],
      asrResourceId: '',
      ttsResourceId: '',
    })
    assert.deepEqual(
      parseSpeechCatalog({
        configured: true,
        tts: true,
        asr: true,
        defaultSpeaker: 'zh_female_x',
        speakers: [{ id: 'zh_female_x', label: 'X' }],
        asrResourceId: 'volc.seedasr.sauc.duration',
        ttsResourceId: 'seed-tts-2.0',
      }),
      {
        configured: true,
        tts: true,
        asr: true,
        defaultSpeaker: 'zh_female_x',
        speakers: [{ id: 'zh_female_x', label: 'X' }],
        asrResourceId: 'volc.seedasr.sauc.duration',
        ttsResourceId: 'seed-tts-2.0',
      },
    )
    assert.equal(
      isSpeechAsrReady({ configured: true, tts: true, asr: false }),
      false,
    )
    assert.equal(
      isSpeechAsrReady({ configured: true, tts: true, asr: true }),
      true,
    )
  })

  it('maps unauthenticated / unconfigured /v1/me to text-first', () => {
    assert.deepEqual(catalogAfterSpeechMeFailure(401), {
      configured: false,
      tts: false,
      asr: false,
      defaultSpeaker: '',
      speakers: [],
      asrResourceId: '',
      ttsResourceId: '',
    })
    assert.deepEqual(catalogAfterSpeechMeFailure(503), {
      configured: false,
      tts: false,
      asr: false,
      defaultSpeaker: '',
      speakers: [],
      asrResourceId: '',
      ttsResourceId: '',
    })
    assert.equal(catalogAfterSpeechMeFailure(500), null)
    assert.equal(
      resolveVoiceAvailable({ catalog: catalogAfterSpeechMeFailure(401) }),
      false,
    )
  })

  it('voice is primary when on-device ASR is ready without cloud', () => {
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: false, tts: false, asr: false },
        ondeviceAsrReady: true,
      }),
      true,
    )
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: false, tts: false, asr: false },
        ondeviceAsrReady: true,
        speechPath: 'cloud',
      }),
      false,
    )
  })

  it('voice is primary only when ASR is ready', () => {
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: true, tts: true, asr: true },
      }),
      true,
    )
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: false, tts: false, asr: false },
      }),
      false,
    )
    assert.equal(
      resolveVoiceAvailable({
        catalog: { configured: true, tts: true, asr: true },
        recognizeReady: false,
      }),
      false,
    )
    assert.equal(initialComposerMode(true), 'text')
    assert.equal(initialComposerMode(false), 'text')
    assert.equal(initialComposerMode(true, false), 'text')
    assert.equal(initialComposerMode(true, true), 'voice')
    assert.equal(
      composerModeAfterIoChange({
        voiceAvailable: true,
        prevPreferInput: true,
        nextPreferInput: true,
      }),
      null,
    )
    assert.equal(
      composerModeAfterIoChange({
        voiceAvailable: true,
        prevPreferInput: true,
        nextPreferInput: false,
      }),
      'text',
    )
    assert.equal(
      composerModeAfterIoChange({
        voiceAvailable: true,
        prevPreferInput: false,
        nextPreferInput: true,
      }),
      'voice',
    )
  })

  it('mic grant never latches after the user already released', () => {
    assert.equal(
      resolvePendingAfterMicGrant({ pending: 'stop', waitedMs: 399 }),
      'stop',
    )
    assert.equal(
      resolvePendingAfterMicGrant({ pending: 'stop', waitedMs: 400 }),
      'stop',
    )
    assert.equal(
      resolvePendingAfterMicGrant({ pending: 'none', waitedMs: 800 }),
      'none',
    )
  })

  it('starts field hold after the delay and cancels on move', () => {
    assert.equal(
      resolveFieldHoldVoicePhase({ elapsedMs: 0, movePx: 0 }),
      'pending',
    )
    assert.equal(
      resolveFieldHoldVoicePhase({
        elapsedMs: FIELD_HOLD_MS - 1,
        movePx: FIELD_HOLD_SLOP_PX,
      }),
      'pending',
    )
    assert.equal(
      resolveFieldHoldVoicePhase({
        elapsedMs: FIELD_HOLD_MS,
        movePx: FIELD_HOLD_SLOP_PX,
      }),
      'start',
    )
    assert.equal(
      resolveFieldHoldVoicePhase({
        elapsedMs: FIELD_HOLD_MS,
        movePx: FIELD_HOLD_SLOP_PX + 1,
      }),
      'cancel',
    )
    assert.equal(
      resolveFieldHoldVoicePhase({ elapsedMs: 20, movePx: 40 }),
      'cancel',
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: true,
        classicVoiceMode: false,
        disabled: false,
        recognizing: false,
      }),
      true,
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: true,
        classicVoiceMode: true,
        disabled: false,
        recognizing: false,
      }),
      false,
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: false,
        classicVoiceMode: false,
        disabled: false,
        recognizing: false,
      }),
      false,
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: true,
        classicVoiceMode: false,
        disabled: true,
        recognizing: false,
      }),
      false,
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: true,
        classicVoiceMode: false,
        disabled: false,
        recognizing: true,
      }),
      false,
    )
    assert.equal(
      fieldHoldVoiceAllowed({
        voiceAvailable: true,
        classicVoiceMode: false,
        disabled: false,
        recognizing: false,
        nativeMenu: true,
      }),
      false,
    )
    assert.equal(resolveFieldNativeMenu('tap'), true)
    assert.equal(resolveFieldNativeMenu('blur'), false)
    assert.equal(resolveFieldNativeMenu('hold'), false)
  })

  it('drops hold-to-talk from the field placeholder after a tap', () => {
    assert.equal(
      resolveFieldPlaceholder({
        placeholder: '发消息或按住说话',
        nativeMenu: false,
        holdToTalk: '按住说话',
        typedPlaceholder: '发消息',
      }),
      '发消息或按住说话',
    )
    assert.equal(
      resolveFieldPlaceholder({
        placeholder: '发消息或按住说话',
        nativeMenu: true,
        holdToTalk: '按住说话',
        typedPlaceholder: '发消息',
      }),
      '发消息',
    )
    assert.equal(
      resolveFieldPlaceholder({
        placeholder: 'Message or hold to talk',
        nativeMenu: true,
        holdToTalk: 'Hold to talk',
        typedPlaceholder: 'Message',
      }),
      'Message',
    )
    assert.equal(
      resolveFieldPlaceholder({
        placeholder: '输入回答…',
        nativeMenu: true,
        holdToTalk: '按住说话',
        typedPlaceholder: '发消息',
      }),
      '输入回答…',
    )
    assert.equal(
      resolveFieldPlaceholder({
        placeholder: '当前离线：可预览已有应用，生成需联网',
        nativeMenu: true,
        holdToTalk: '按住说话',
        typedPlaceholder: '发消息',
      }),
      '当前离线：可预览已有应用，生成需联网',
    )
    assert.equal(
      resolveFieldPlaceholder({
        nativeMenu: true,
        holdToTalk: '按住说话',
        typedPlaceholder: '发消息',
      }),
      undefined,
    )
  })

  it('transcript with text opens keyboard', () => {
    assert.equal(modeAfterTranscript('你好'), 'text')
    assert.equal(modeAfterTranscript('  '), 'voice')
  })

  it('journals record-stop as host and recognize as cloud or ondevice', () => {
    assert.deepEqual(voiceRecognizeJournalContext(false), {
      kind: 'host',
      tags: ['speech', 'record'],
    })
    assert.deepEqual(voiceRecognizeJournalContext(true), {
      kind: 'cloud',
      tags: ['speech', 'asr'],
    })
    assert.deepEqual(voiceRecognizeJournalContext(true, { ondevice: true }), {
      kind: 'host',
      tags: ['speech', 'asr', 'ondevice'],
    })
  })

  it('puts listen status on the hold button', () => {
    const copy = {
      holdToTalk: '按住说话',
      releaseToFinish: '松开结束',
      recognizing: '识别中…',
    }
    assert.equal(
      resolveVoiceHoldLabel({
        recording: false,
        recognizing: false,
        copy,
      }),
      '按住说话',
    )
    assert.equal(
      resolveVoiceHoldLabel({
        recording: false,
        recognizing: false,
        liveText: 'ignored while idle',
        copy,
      }),
      '按住说话',
    )
    assert.equal(
      resolveVoiceHoldLabel({
        recording: true,
        recognizing: false,
        copy,
      }),
      '松开结束',
    )
    assert.equal(
      resolveVoiceHoldLabel({
        recording: true,
        recognizing: false,
        liveText: '今天天气',
        copy,
      }),
      '今天天气',
    )
    assert.equal(
      resolveVoiceHoldLabel({
        recording: false,
        recognizing: true,
        liveText: '今天天气',
        copy,
      }),
      '今天天气',
    )
    assert.equal(
      resolveVoiceHoldLabel({
        recording: false,
        recognizing: true,
        copy,
      }),
      '识别中…',
    )
  })

  it('aborts stale mic sessions', () => {
    assert.equal(
      shouldAbortMicSession({ sessionGen: 2, startGen: 1, pending: 'none' }),
      true,
    )
    assert.equal(
      shouldAbortMicSession({ sessionGen: 1, startGen: 1, pending: 'cancel' }),
      true,
    )
    assert.equal(
      shouldAbortMicSession({ sessionGen: 1, startGen: 1, pending: 'stop' }),
      false,
    )
  })
})
