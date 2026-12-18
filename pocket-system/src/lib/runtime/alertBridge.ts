/** Injected srcdoc script: window.sepzok.alert */

export function installAlertBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokAlertInjected) return;
  window.__sepzokAlertInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var actionListeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-alert') return;
    if (data.type === 'event' && data.event === 'action') {
      for (var i = 0; i < actionListeners.length; i++) {
        try { actionListeners[i](data.payload); } catch (err) { console.error(err); }
      }
      return;
    }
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
          source: 'sepzap-alert',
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

  var alertApi = {
    present: function (options) { return call('present', options || {}); },
    schedule: function (options) { return call('schedule', options || {}); },
    cancel: function (id) { return call('cancel', { id: id }); },
    cancelAll: function () { return call('cancelAll'); },
    list: function () { return call('list'); },
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    onAction: function (fn) {
      if (typeof fn !== 'function') return function () {};
      actionListeners.push(fn);
      return function () {
        var idx = actionListeners.indexOf(fn);
        if (idx >= 0) actionListeners.splice(idx, 1);
      };
    }
  };

  window.sepzok = window.sepzok || {};
  window.sepzok.alert = alertApi;
})();
</script>`
}
