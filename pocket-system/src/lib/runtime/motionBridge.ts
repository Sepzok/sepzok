/** Injected srcdoc script: window.sepzok.motion */

export function installMotionBridge(): string {
  return `<script data-sepzok-motion>
(function () {
  if (window.__sepzokMotionInjected) return;
  window.__sepzokMotionInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-motion') return;
    if (data.type === 'sample') {
      var sample = data.sample;
      if (!sample || typeof sample !== 'object') return;
      if (Array.isArray(sample.samples) || Array.isArray(data.samples)) return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](sample); } catch (err) { /* game loop must not throw */ }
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
          source: 'sepzok-motion',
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
  window.sepzok.motion = {
    getCapabilities: function () { return call('getCapabilities'); },
    requestPermission: function () { return call('requestPermission'); },
    start: function (options) { return call('start', options || {}); },
    stop: function () { return call('stop'); },
    getReading: function () { return call('getReading'); },
    /** subscribe samples are { ok:true, t, ax, ay, ... } — same shape as getReading. */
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
