/** Injected srcdoc script: window.sepzok.connections */

export function installConnectionsBridge(): string {
  return `<script data-sepzap-connections>
(function () {
  if (window.__sepzokConnectionsInjected) return;
  window.__sepzokConnectionsInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-connections') return;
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
          source: 'sepzap-connections',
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
  window.sepzok.connections = {
    publish: function (options) { return call('publish', options || {}); },
    list: function (options) { return call('list', options || {}); },
    get: function (id) {
      return call('get', typeof id === 'string' ? { id: id } : (id || {}));
    },
    revoke: function (id) {
      return call('revoke', typeof id === 'string' ? { id: id } : (id || {}));
    }
  };
})();
</script>`
}
