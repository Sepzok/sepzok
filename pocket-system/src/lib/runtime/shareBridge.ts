/** Injected srcdoc script: window.sepzok.share */

export function installShareBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokShareInjected) return;
  window.__sepzokShareInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-share') return;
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
          source: 'sepzap-share',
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
  window.sepzok.share = {
    getPending: function () { return call('getPending'); },
    consume: function () { return call('consume'); },
    canSend: function () { return call('canSend'); },
    send: function (payload) { return call('send', payload || {}); }
  };
})();
</script>`
}
