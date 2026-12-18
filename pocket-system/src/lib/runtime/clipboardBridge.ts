/** Injected srcdoc script: window.sepzok.clipboard */

export function installClipboardBridge(): string {
  return `<script data-sepzap-clipboard>
(function () {
  if (window.__sepzokClipboardInjected) return;
  window.__sepzokClipboardInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-clipboard') return;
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
          source: 'sepzap-clipboard',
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
  window.sepzok.clipboard = {
    write: function (options) { return call('write', options || {}); },
    read: function () { return call('read'); },
    available: function () { return call('available'); }
  };
})();
</script>`
}
