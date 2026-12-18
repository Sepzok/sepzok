/**
 * Classic-script snippet: window.requestHostPermission / openHostAppSettings
 * inside the light-app iframe (camera / album / microphone / …).
 * Must be injected before speechBridge so the record fallback does not steal these.
 */

export function installHostPermissionBridge(): string {
  return `
  if (typeof window.requestHostPermission !== 'function' || !window.__sepzokHostPermBridge) {
    var permPending = Object.create(null);
    var permSeq = 0;
    window.__sepzokHostPermBridge = true;
    window.addEventListener('message', function (event) {
      var data = event.data;
      if (!data || data.source !== 'sepzok-host-perm') return;
      if (data.type !== 'response') return;
      var entry = permPending[data.id];
      if (!entry) return;
      delete permPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
    });
    function callHostPerm(method, params) {
      return new Promise(function (resolve, reject) {
        var id = ++permSeq;
        permPending[id] = { resolve: resolve, reject: reject };
        try {
          parent.postMessage({
            source: 'sepzok-host-perm',
            type: 'request',
            id: id,
            method: method,
            params: params || {}
          }, '*');
        } catch (err) {
          delete permPending[id];
          reject(err);
        }
      });
    }
    window.requestHostPermission = function (name) {
      return callHostPerm('request', { name: name });
    };
    window.openHostAppSettings = function () {
      return callHostPerm('openSettings').then(function (result) {
        return !!(result && result.opened);
      });
    };
  }`
}
