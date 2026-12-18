/**
 * Classic-script snippet: window.sepzok.detect
 * Host runs models and returns boxes only. Do not send pixels.
 */

export function installDetectBridge(): string {
  return `
  (function () {
    if (window.__sepzokDetectInjected) return;
    window.__sepzokDetectInjected = true;
    var pending = Object.create(null);
    var seq = 0;
    var watchFn = null;

    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || data.source !== 'sepzok-detect') return;
      if (data.type === 'boxes') {
        if (typeof watchFn === 'function') {
          try { watchFn(data.frame || { boxes: [] }); } catch (err) {}
        }
        return;
      }
      if (data.type !== 'response') return;
      var entry = pending[data.id];
      if (!entry) return;
      delete pending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    });

    function call(method, params) {
      return new Promise(function (resolve, reject) {
        var id = ++seq;
        pending[id] = { resolve: resolve, reject: reject };
        try {
          parent.postMessage({
            source: 'sepzok-detect',
            type: 'request',
            id: id,
            method: method,
            params: params || {}
          }, '*');
        } catch (err) {
          delete pending[id];
          reject(err);
        }
      });
    }

    window.sepzok = window.sepzok || {};
    window.sepzok.detect = {
      detect: function (options) {
        var opts = options || {};
        return window.sepzok.capability.invoke('sepzok-detect', 'detect', {
          body: {
            source: opts.source,
            kinds: opts.kinds
          }
        });
      },
      watch: function (options) {
        var opts = options || {};
        watchFn = typeof opts.onFrame === 'function' ? opts.onFrame : null;
        return call('watch', { kinds: opts.kinds });
      },
      stop: function () {
        watchFn = null;
        return call('stop');
      }
    };
  })();
`
}
