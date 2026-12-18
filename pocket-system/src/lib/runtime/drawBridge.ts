import { isBridgeSource } from '../bridgeChannel.ts'

/** Injected srcdoc script: window.sepzok.draw */

const DRAW_BRIDGE_SOURCE = 'sepzok-draw' as const

export function installDrawBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokDrawInjected) return;
  window.__sepzokDrawInjected = true;

  var pending = Object.create(null);
  var seq = 0;
  var sources = {
    'sepzok-draw': true
  };

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || !sources[data.source]) return;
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
          source: '${DRAW_BRIDGE_SOURCE}',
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
  window.sepzok.draw = {
    sprite_build: function (params) { return call('sprite_build', params || {}); },
    sprite_edit: function (params) { return call('sprite_edit', params || {}); }
  };
})();
</script>`
}

export function isDrawBridgeRequest(data: unknown): data is {
  source: typeof DRAW_BRIDGE_SOURCE
  type: 'request'
  id: number
  method: string
  params?: Record<string, unknown>
} {
  if (!data || typeof data !== 'object') return false
  const d = data as { source?: string; type?: string; id?: unknown; method?: unknown }
  return (
    isBridgeSource(d.source, DRAW_BRIDGE_SOURCE) &&
    d.type === 'request' &&
    typeof d.id === 'number' &&
    typeof d.method === 'string'
  )
}
