/** Classic-script snippet: window.sepzok.models.list / invoke. */

export function installModelSlotBridge(): string {
  return `
  var modelSlotPending = Object.create(null);
  var modelSlotSeq = 0;
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-model-slots') return;
    if (data.type !== 'response') return;
    var entry = modelSlotPending[data.id];
    if (!entry) return;
    delete modelSlotPending[data.id];
    if (data.error) entry.reject(new Error(data.error));
    else entry.resolve(data.result);
  });
  function callModelSlot(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++modelSlotSeq;
      modelSlotPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzok-model-slots',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete modelSlotPending[id];
        reject(err);
      }
    });
  }
  window.sepzok.models = {
    list: function () {
      return callModelSlot('list', {});
    },
    invoke: function (options) {
      var opts = options || {};
      return callModelSlot('invoke', {
        slotId: opts.slotId || '',
        type: opts.type || '',
        input: opts.input || {}
      });
    }
  };`
}
