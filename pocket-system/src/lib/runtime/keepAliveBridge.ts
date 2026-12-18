/** Injected srcdoc script: window.sepzok.keepAlive */

export function installKeepAliveBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokKeepAliveInjected) return;
  window.__sepzokKeepAliveInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-keepalive') return;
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
          source: 'sepzap-keepalive',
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
  window.sepzok.keepAlive = {
    getCapabilities: function () { return call('getCapabilities'); },
    start: function (options) { return call('start', options || {}); },
    update: function (options) { return call('update', options || {}); },
    stop: function () { return call('stop'); }
  };
})();
</script>`
}
