/** Injected srcdoc script: window.sepzok.remind */

export function installRemindBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokRemindInjected) return;
  window.__sepzokRemindInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-remind') return;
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
          source: 'sepzap-remind',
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

  var remind = {
    getPermission: function () { return call('getPermission'); },
    requestPermission: function () { return call('requestPermission'); },
    schedule: function (options) { return call('schedule', options || {}); },
    cancel: function (id) { return call('cancel', { id: id }); },
    cancelAll: function () { return call('cancelAll'); },
    list: function () { return call('list'); }
  };

  window.sepzok = window.sepzok || {};
  window.sepzok.remind = remind;
})();
</script>`
}
