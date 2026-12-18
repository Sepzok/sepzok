/** Injected srcdoc script: window.sepzok.camera — transferred ImageBitmap frames. */

export function installCameraBridge(): string {
  return `<script data-sepzok-camera>
(function () {
  if (window.__sepzokCameraInjected) return;
  window.__sepzokCameraInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var listeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-camera') return;
    if (data.type === 'frame') {
      var frame = data.frame;
      if (!frame || typeof frame !== 'object') return;
      if (typeof frame.dataUrl === 'string' || typeof frame.jpeg === 'string') return;
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](frame); } catch (err) { /* game loop must not throw */ }
      }
      try {
        parent.postMessage({ source: 'sepzok-camera', type: 'frame-ack' }, '*');
      } catch (e) {}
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
          source: 'sepzok-camera',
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
  window.sepzok.camera = {
    start: function (options) { return call('start', options || {}); },
    stop: function () { return call('stop'); },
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
