/** Injected srcdoc script: window.sepzok.store */

// Some generated readers use row.values.field. Limit this view to embedded
// readers. A second, serialized cache can carry unrelated local record IDs.
function nestedReaders(html: string, schema?: string): string[] {
  if (!schema || !/\.values\s*\.\s*\w/.test(html) || /<script\b[^>]*\bsrc\s*=/i.test(html)) return []
  if (/\blocalStorage\b/.test(html) && /JSON\s*\.\s*(parse|stringify)\s*\(/.test(html)) return []
  try {
    const models = JSON.parse(schema)?.collections
    return Object.keys(models).filter(name => {
      const fields = models[name]?.fields
      return /^[a-zA-Z0-9_]+$/.test(name) && fields && typeof fields === 'object' && !('values' in fields)
    })
  } catch {
    // Invalid schemas are reported by the store host.
    return []
  }
}

export function installStoreBridge(html = '', schema?: string): string {
  const readers = nestedReaders(html, schema)
  return `<script data-sepzok-store>
(function () {
  if (window.__sepzokStoreInjected) return;
  window.__sepzokStoreInjected = true;

  var pending = Object.create(null);
  var seq = 0;

  // Only the JS boundary exposes these views. Keep the protocol and JSON
  // serialization canonical, and never shadow an envelope or prototype key.
  function alias(target, key, read) {
    Object.defineProperty(target, key, {
      configurable: true,
      get: read,
      set: function (value) {
        Object.defineProperty(this, key, { value: value, writable: true, enumerable: true, configurable: true });
      }
    });
  }

  var nested = ${JSON.stringify(readers)};
  function present(method, result, model) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return result;
    if (method === 'search' && Array.isArray(result.records) && !('items' in result)) {
      var page = { ...result };
      if (nested.indexOf(model) >= 0) {
        page.records = page.records.map(function (row) {
          if (!row || typeof row !== 'object' || Array.isArray(row) || 'values' in row) return row;
          var copy = { ...row };
          alias(copy, 'values', function () { return copy; });
          return copy;
        });
      }
      alias(page, 'items', function () { return page.records; });
      return page;
    }
    var row = result.record;
    if (method !== 'create' || !row || typeof row !== 'object' || Array.isArray(row)) return result;
    var created = { ...result };
    Object.keys(row).forEach(function (key) {
      if (key in created || key === 'then' || key === 'toJSON' || key.indexOf('__') === 0) return;
      alias(created, key, function () { return row[key]; });
    });
    return created;
  }

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzok-store') return;
    if (data.type !== 'response') return;
    var entry = pending[data.id];
    if (!entry) return;
    clearTimeout(entry.timer);
    delete pending[data.id];
    if (data.error) {
      var err = new Error(data.error);
      if (data.code) err.code = data.code;
      entry.reject(err);
    } else {
      try {
        entry.resolve(present(entry.method, data.result, entry.model));
      } catch (error) {
        // The host already completed the request. Never resend a write.
        console.warn('Could not expose store result fields', error);
        entry.resolve(data.result);
      }
    }
  });

  window.addEventListener('pagehide', function () {
    Object.keys(pending).forEach(function (key) {
      clearTimeout(pending[key].timer);
      pending[key].reject(new Error('已离开页面'));
      delete pending[key];
    });
  });

  function call(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      var model = params && params.model;
      var timer = setTimeout(function () {
        delete pending[id];
        var err = new Error('操作超时，请刷新后核对结果');
        err.code = 'result_unknown';
        reject(err);
      }, method === 'open' ? 90000 : 30000);
      pending[id] = { method: method, model: model, resolve: resolve, reject: reject, timer: timer };
      try {
        parent.postMessage({
          source: 'sepzok-store',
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

  window.sepzok = window.sepzok || {};
  window.sepzok.store = {
    search: function (args) { return call('search', args || {}); },
    read: function (args) { return call('read', args || {}); },
    create: function (args) { return call('create', args || {}); },
    write: function (args) { return call('write', args || {}); },
    unlink: function (args) { return call('unlink', args || {}); },
    putBlob: function (args) { return call('putBlob', args || {}); },
    getBlob: function (args) { return call('getBlob', args || {}); },
    recordsV2: function (args) { return call('recordsV2', args || {}); },
    deleteBlob: function (args) { return call('deleteBlob', args || {}); }
  };
})();
</script>`
}
