/** Injected srcdoc script: window.sepzok.home.info (info-bar notices) */

export function installHomeInfoBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokHomeInfoInjected) return;
  window.__sepzokHomeInfoInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-home-info') return;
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
          source: 'sepzok-home-info',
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
  window.sepzok.home = window.sepzok.home || {};
  window.sepzok.home.info = {
    say: function (options) { return call('say', options || {}); },
    clear: function (options) { return call('clear', options || {}); }
  };
})();
</script>`
}
