/** Injected srcdoc script: window.sepzok.activity */

export function installActivityBridge(): string {
  return `<script data-sepzok-activity>
(function () {
  if (window.__sepzokActivityInjected) return;
  window.__sepzokActivityInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-activity') return;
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
          source: 'sepzok-activity',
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
  window.sepzok.activity = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    getSteps: function (options) { return call('getSteps', options || {}); }
  };
})();
</script>`
}
