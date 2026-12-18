/**
 * Voice-first composer copy. Assigned under studio.composer.* and
 * library.assistant.* so VoiceFirstComposer copyPrefix lookups resolve.
 */
export const composerVoiceEn: Record<string, string> = {
  holdToTalk: 'Hold to talk',
  placeholderTyped: 'Message',
  releaseToFinish: 'Release to finish',
  keyboard: 'Keyboard',
  voice: 'Voice',
  recognizing: 'Recognizing…',
  voiceUnavailable: 'Voice input unavailable — use the keyboard',
  micDenied: 'Microphone permission is required',
  openSystemSettings: 'Open system settings',
  openSpeechSettings: 'Sign in to start',
  openSpeechSettingsLocal: 'Sign in to start, or download speech first',
  openSpeechSettingsStart: 'Open Speech settings to start the model',
  speechSettings: 'Speech settings',
  plus: 'More',
  micBusy:
    'Could not open the microphone. Check that another app is not using it, or allow microphone access in system settings.',
  emptyTranscript: 'Nothing heard — please try again',
  recordFailed: 'Recording or recognition failed',
}
