/** Injected srcdoc script: window.sepzok.session */

export function installSessionBridge(): string {
  return `<script data-sepzok-session>
(function () {
  if (window.__sepzokSessionInjected) return;
  window.__sepzokSessionInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var opened = false;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-session') return;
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
          source: 'sepzok-session',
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
  window.sepzok.session = {
    open: function (options) {
      return call('open', options || {}).then(function (res) {
        opened = !!(res && res.ok !== false);
        return res;
      });
    },
    close: function () {
      opened = false;
      return call('close');
    },
    search: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('search', args || {});
    },
    read: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('read', args || {});
    },
    create: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('create', args || {});
    },
    write: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('write', args || {});
    },
    unlink: function (args) {
      if (!opened) return Promise.reject(new Error('请先打开会话数据'));
      return call('unlink', args || {});
    }
  };
})();
</script>`
}
