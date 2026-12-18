/** Injected srcdoc script: window.sepzok.device */

export function installDeviceBridge(): string {
  return `<script data-sepzok-device>
(function () {
  if (window.__sepzokDeviceInjected) return;
  window.__sepzokDeviceInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-device') return;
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
          source: 'sepzok-device',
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
  window.sepzok.device = {
    getCapabilities: function () { return call('getCapabilities'); },
    vibrate: function (pattern) { return call('vibrate', { pattern: pattern }); },
    keepAwake: function () { return call('keepAwake'); },
    releaseAwake: function () { return call('releaseAwake'); }
  };
})();
</script>`
}
