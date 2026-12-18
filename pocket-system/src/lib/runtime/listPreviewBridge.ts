/** Injected srcdoc script: window.sepzok.listPreview */

export function installListPreviewBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokListPreviewInjected) return;
  window.__sepzokListPreviewInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-list-preview') return;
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
          source: 'sepzap-list-preview',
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
  window.sepzok.listPreview = {
    set: function (options) { return call('set', options || {}); },
    get: function () { return call('get'); },
    clear: function () { return call('clear'); }
  };
})();
</script>`
}
