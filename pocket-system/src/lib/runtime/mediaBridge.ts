/** Injected srcdoc script: window.sepzok.media */

export function installMediaBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokMediaInjected) return;
  window.__sepzokMediaInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-media') return;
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
          source: 'sepzok-media',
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
  window.sepzok.media = {
    getCapabilities: function () { return call('getCapabilities'); },
    pick: function (options) { return call('pick', options || {}); },
    /** Paste / drop / in-app File → host normalize (same purpose limits as pick). */
    ingest: function (options) { return call('ingest', options || {}); },
    scanQr: function () { return call('scanQr'); }
  };
})();
</script>`
}
