/** Injected srcdoc script: window.sepzok.translate */

export function installTranslateBridge(): string {
  return `<script data-sepzok-translate>
(function () {
  if (window.__sepzokTranslateInjected) return;
  window.__sepzokTranslateInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-translate') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });

  function call(params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-translate',
          type: 'request',
          id: id,
          method: 'translate',
          params: params || {}
        }, '*');
      } catch (err) {
        delete pending[id];
        reject(err);
      }
    });
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.translate = function (options) {
    return call(options || {});
  };
})();
</script>`
}
