/** Injected srcdoc script: window.sepzok.cloud.getApiBase + fn + capability */

export function installCloudBridge(apiBase: string | null): string {
  const value = apiBase ? JSON.stringify(apiBase) : 'null'
  return `<script>
(function () {
  if (window.__sepzokCloudInjected) return;
  window.__sepzokCloudInjected = true;
  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || (data.source !== 'sepzok-cloud-fn' && data.source !== 'sepzok-cloud-cap')) return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    delete pending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });

  function call(source, method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      var timer = setTimeout(function () {
        if (!pending[id]) return;
        delete pending[id];
        reject(new Error('现在连不上线上服务，请先在设置里登录该后端'));
      }, 8000);
      var wrapResolve = function (value) {
        clearTimeout(timer);
        resolve(value);
      };
      var wrapReject = function (err) {
        clearTimeout(timer);
        reject(err);
      };
      pending[id] = { resolve: wrapResolve, reject: wrapReject };
      try {
        parent.postMessage({
          source: source,
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        clearTimeout(timer);
        delete pending[id];
        reject(err);
      }
    });
  }

  function fnCall(method, params) { return call('sepzok-cloud-fn', method, params); }
  function capCall(method, params) { return call('sepzok-cloud-cap', method, params); }

  window.sepzok = window.sepzok || {};
  window.sepzok.cloud = {
    getApiBase: function () { return ${value}; },
    fn: {
      listBackends: function () { return fnCall('listBackends', {}); },
      listFns: function (params) { return fnCall('listFns', params || {}); },
      publish: function (params) { return fnCall('publish', params || {}); },
      invoke: function (params) { return fnCall('invoke', params || {}); },
      createRoom: function (params) { return fnCall('createRoom', params || {}); },
      joinRoom: function (params) { return fnCall('joinRoom', params || {}); },
      send: function (params) { return fnCall('send', params || {}); },
      poll: function (params) { return fnCall('poll', params || {}); }
    },
    capability: {
      ensureAuth: function () { return capCall('ensureAuth', {}); },
      listApps: function () { return capCall('listApps', {}); },
      listProcesses: function () { return capCall('listProcesses', {}); },
      createProcess: function (params) { return capCall('createProcess', params || {}); },
      startProcess: function (id) { return capCall('startProcess', { id: id }); },
      stopProcess: function (id) { return capCall('stopProcess', { id: id }); },
      processStatus: function (id) { return capCall('processStatus', { id: id }); },
      admit: function (processId) { return capCall('admit', { processId: processId }); },
      listNodes: function () { return capCall('listNodes', {}); },
      listData: function (packageKey) { return capCall('listData', { packageKey: packageKey }); }
    }
  };
})();
</script>`
}
