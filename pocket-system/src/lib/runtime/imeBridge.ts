/** Injected srcdoc script: window.sepzok.ime */

import { IME_PAD_POINTERS_SCRIPT } from './imePadPointers.ts'

export function installImeBridge(options?: { pinyin?: boolean }): string {
  const pinyin =
    options?.pinyin === true
      ? `
  window.sepzok.ime.pinyin = {
    type: function (options) { return call('pinyinType', options || {}); },
    delete: function () { return call('pinyinDelete', {}); },
    pick: function (options) { return call('pinyinPick', options || {}); },
    finish: function () { return call('pinyinFinish', {}); },
    clear: function () { return call('pinyinClear', {}); },
    state: function () { return call('pinyinState', {}); }
  };`
      : ''
  return `<script data-sepzap-ime>
(function () {
  if (window.__sepzokImeInjected) return;
  window.__sepzokImeInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-ime') return;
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
          source: 'sepzap-ime',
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
  window.sepzok.ime = {
    status: function () { return call('status'); },
    field: function () { return call('field'); },
    claim: function () { return call('claim'); },
    unclaim: function () { return call('unclaim'); },
    commit: function (options) { return call('commit', options || {}); },
    deleteBackward: function (options) { return call('deleteBackward', options || {}); },
    surrounding: function (options) { return call('surrounding', options || {}); },
    setComposing: function (options) { return call('setComposing', options || {}); },
    finishComposing: function () { return call('finishComposing'); },
    sendKey: function (options) { return call('sendKey', options || {}); },
    setHeight: function (options) { return call('setHeight', options || {}); },
    openSettings: function () { return call('openSettings'); },
    showPicker: function () { return call('showPicker'); },
    applyProfile: function (options) { return call('applyProfile', options || {}); },
    clearProfile: function () { return call('clearProfile'); }
  };${pinyin}
})();
</script>
<script data-sepzap-ime-pad>
${IME_PAD_POINTERS_SCRIPT}
</script>`
}
