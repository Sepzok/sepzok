/** Injected srcdoc script: window.sepzok.shake */

export function installShakeBridge(): string {
  return `<script data-sepzok-shake>
(function () {
  if (window.__sepzokShakeInjected) return;
  window.__sepzokShakeInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-shake') return;
    if (data.type === 'shake') {
      var payload = data.event;
      if (!payload || typeof payload !== 'object') return;
      if (typeof payload.ax === 'number' || typeof payload.ay === 'number' || typeof payload.az === 'number') return;
      if (typeof payload.t !== 'number' || typeof payload.strength !== 'number') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](payload); } catch (err) { /* game loop must not throw */ }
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
          source: 'sepzok-shake',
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
  window.sepzok.shake = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    start: function () { return call('start'); },
    stop: function () { return call('stop'); },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    },
    unsubscribe: function (fn) {
      if (typeof fn !== 'function') {
        listeners.length = 0;
        return;
      }
      var idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    }
  };
})();
</script>`
}
