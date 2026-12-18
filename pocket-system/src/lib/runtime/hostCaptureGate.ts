/**
 * Classic-script snippet: light-app iframe must not open mic/camera via
 * browser APIs. Capture goes through sepzok.speech / sepzok.camera / sepzok.media.
 * Inject early in capability boot (before speechBridge).
 */

export const HOST_CAPTURE_GATE_MSG =
  '轻应用不能在 iframe 里 getUserMedia / MediaRecorder。' +
  '录音与电平用 sepzok.speech.record / listen；开镜用 sepzok.camera；选图/扫码用 sepzok.media。' +
  '请 read_platform_example speech-asr、speech-mic-level 或 camera-preview。'

export function installHostCaptureGate(): string {
  return `
  if (!window.__sepzokHostCaptureGate) {
    window.__sepzokHostCaptureGate = true;
    var __sepzokCaptureBlocked = function () {
      return Promise.reject(new Error(${JSON.stringify(HOST_CAPTURE_GATE_MSG)}));
    };
    try {
      if (navigator.mediaDevices) {
        try {
          Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
            configurable: true,
            writable: true,
            value: __sepzokCaptureBlocked
          });
        } catch (e1) {
          navigator.mediaDevices.getUserMedia = __sepzokCaptureBlocked;
        }
      }
    } catch (e2) {}
    try {
      var __MR = window.MediaRecorder;
      if (typeof __MR === 'function') {
        window.MediaRecorder = function () {
          throw new Error(${JSON.stringify(HOST_CAPTURE_GATE_MSG)});
        };
        if (__MR) {
          try { window.MediaRecorder.prototype = __MR.prototype; } catch (e3) {}
          try { window.MediaRecorder.isTypeSupported = __MR.isTypeSupported; } catch (e4) {}
        }
      }
    } catch (e5) {}
  }`
}
