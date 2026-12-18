/**
 * Classic-script snippet: window.sepzok.ocr.recognize
 * On-device only. Host picks the image — do not send pixels through JS.
 */

export function installOcrBridge(): string {
  return `
  window.sepzok.ocr = {
    recognize: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-ocr', 'recognize', {
        body: {
          source: opts.source
        }
      });
    }
  };
`
}
