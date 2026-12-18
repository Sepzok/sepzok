/**
 * Classic-script snippet: window.sepzok.video.edit
 * Installed Android only. Host picks the clips — do not send bytes through JS.
 */

export function installVideoBridge(): string {
  return `
  window.sepzok.video = {
    edit: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-video', 'edit', {
        body: {
          op: opts.op,
          startMs: opts.startMs,
          endMs: opts.endMs
        }
      });
    }
  };
`
}
