/** Injected srcdoc script: window.sepzok.gamepad */

export function installGamepadBridge(): string {
  return `<script data-sepzok-gamepad>
(function () {
  if (window.__sepzokGamepadInjected) return;
  window.__sepzokGamepadInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-gamepad') return;
    if (data.type === 'event') {
      var evt = data.event;
      if (!evt || typeof evt !== 'object') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](evt); } catch (err) { /* game loop must not throw */ }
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
          source: 'sepzok-gamepad',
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
  window.sepzok.gamepad = {
    getCapabilities: function () { return call('getCapabilities'); },
    start: function () { return call('start'); },
    stop: function () { return call('stop'); },
    getState: function (slot) { return call('getState', { slot: slot }); },
    subscribe: function (fn) {
      if (typeof fn !== 'function') return function () {};
      listeners.push(fn);
      return function () {
        var idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      };
    }
  };
})();
</script>`
}