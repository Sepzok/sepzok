/** Injected srcdoc script: window.sepzok.files */

export function installFilesBridge(): string {
  return `<script>
(function () {
  if (window.__sepzokFilesInjected) return;
  window.__sepzokFilesInjected = true;

  var CHUNK = 256 * 1024;
  var MAX = 64 * 1024 * 1024;
  var pending = Object.create(null);
  var seq = 0;

  window.addEventListener('message', function (event) {
    if (event.source !== parent) return;
    var data = event.data;
    if (!data || data.source !== 'sepzok-files') return;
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
          source: 'sepzok-files',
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

  function decodeDataUrl(dataUrl) {
    var value = String(dataUrl || '');
    var comma = value.indexOf('base64,');
    if (comma < 0) throw new Error('file.dataUrl 须为 base64 编码');
    var meta = value.slice(0, comma);
    var mimeMatch = /^data:([^;,]+)/i.exec(meta);
    var mime = (mimeMatch && mimeMatch[1] ? mimeMatch[1] : 'application/octet-stream').toLowerCase();
    var b64 = value.slice(comma + 7);
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    if (!out.length) throw new Error('文件内容为空');
    if (out.length > MAX) throw new Error('文件太大');
    return { mime: mime, bytes: out };
  }

  function bytesToBase64(bytes) {
    var chunk = 0x8000;
    var parts = [];
    for (var i = 0; i < bytes.length; i += chunk) {
      var end = Math.min(i + chunk, bytes.length);
      var chars = [];
      for (var j = i; j < end; j++) chars.push(String.fromCharCode(bytes[j]));
      parts.push(chars.join(''));
    }
    return btoa(parts.join(''));
  }

  async function save(payload) {
    var raw = payload || {};
    if (raw.dest != null || raw.where != null || raw.folder != null) {
      throw new Error('保存位置由宿主按类型决定');
    }
    var name = String(raw.name || '').trim();
    if (!name) throw new Error('需要文件名');
    var blob = raw.blob instanceof Blob ? raw.blob : null;
    var parsed = blob ? { mime: blob.type } : decodeDataUrl(raw.dataUrl);
    var size = blob ? blob.size : parsed.bytes.length;
    if (!size) throw new Error('文件内容为空');
    if (size > MAX) throw new Error('文件太大');
    var mimeType = String(raw.mimeType || parsed.mime || 'application/octet-stream').toLowerCase();
    var began = await call('begin', { name: name, mimeType: mimeType });
    var id = began && began.id;
    if (!id) throw new Error('保存会话无效');
    try {
      for (var offset = 0; offset < size; offset += CHUNK) {
        var slice = blob ? new Uint8Array(await blob.slice(offset, offset + CHUNK).arrayBuffer()) : parsed.bytes.subarray(offset, offset + CHUNK);
        await call('append', { id: id, base64: bytesToBase64(slice) });
      }
      return await call('finish', { id: id });
    } catch (err) {
      try { await call('cancel', { id: id }); } catch (e) {}
      throw err;
    }
  }

  window.sepzok = window.sepzok || {};
  window.sepzok.files = {
    readPrivate: function () { return call('readPrivate'); },
    writePrivate: function (value) { return call('writePrivate', { value: value }); },
    removePrivate: function () { return call('removePrivate'); },
    save: save,
    available: function () { return call('available'); }
  };
})();
</script>`
}
