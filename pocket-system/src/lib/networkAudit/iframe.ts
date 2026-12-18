import { t } from '../i18n/runtime.ts'

export function networkAuditCspMeta(blocked: boolean): string {
  if (!blocked) return ''
  return `<meta data-pocket-network-csp http-equiv="Content-Security-Policy" content="default-src 'unsafe-inline' 'unsafe-eval' data: blob:; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; media-src data: blob:; connect-src 'none'; frame-src 'none';">`
}

export function installNetworkAuditIframeBridge(opts: {
  blocked: boolean
  appId: string
}): string {
  const appId = JSON.stringify(opts.appId || '')
  const blocked = opts.blocked ? 'true' : 'false'
  const blockMsg = JSON.stringify(t('settings.networkAudit.blockedError'))
  return `<script data-pocket-network-audit>
(function () {
  if (window.__sepzokNetworkAuditInjected) return;
  window.__sepzokNetworkAuditInjected = true;
  var blocked = ${blocked};
  var appId = ${appId};
  var blockMsg = ${blockMsg};
  function resolveHref(input) {
    try { return new URL(String(input), location.href).href; } catch (e) { return String(input || ''); }
  }
  function isRemote(href) {
    try {
      var u = new URL(href);
      var scheme = u.protocol.replace(':', '');
      if (scheme === 'data' || scheme === 'blob' || scheme === 'about' || scheme === 'file' || scheme === 'pocket') return false;
      if (scheme !== 'http' && scheme !== 'https' && scheme !== 'ws' && scheme !== 'wss') return false;
      if (u.hostname === 'appassets.androidplatform.net') return false;
      return true;
    } catch (e) { return true; }
  }
  function report(entry) {
    if (!isRemote(entry.url)) return;
    try {
      parent.postMessage({
        source: 'sepzap-network-audit',
        type: 'event',
        entry: {
          method: entry.method || 'GET',
          url: String(entry.url || '').slice(0, 2000),
          outcome: entry.outcome || 'ok',
          status: entry.status,
          error: entry.error,
          kind: entry.kind || 'fetch',
          appId: appId,
          ts: Date.now()
        }
      }, '*');
    } catch (e) {}
  }
  function blockedErr() {
    var err = new TypeError(blockMsg);
    err.name = 'POCKET_NETWORK_BLOCKED';
    return err;
  }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-network-audit' || data.type !== 'policy') return;
    blocked = !!data.blocked;
  });
  if (typeof fetch === 'function') {
    var origFetch = fetch;
    window.fetch = function (input, init) {
      var href = resolveHref(input && input.url ? input.url : input);
      var method = (init && init.method) || (input && input.method) || 'GET';
      if (!isRemote(href)) return origFetch.apply(this, arguments);
      if (blocked) {
        report({ method: method, url: href, outcome: 'blocked', kind: 'fetch' });
        return Promise.reject(blockedErr());
      }
      return origFetch.apply(this, arguments).then(function (res) {
        report({ method: method, url: href, outcome: 'ok', status: res.status, kind: 'fetch' });
        return res;
      }, function (err) {
        report({ method: method, url: href, outcome: 'error', error: err && err.message ? err.message : String(err), kind: 'fetch' });
        throw err;
      });
    };
  }
  if (window.XMLHttpRequest && XMLHttpRequest.prototype) {
    var origOpen = XMLHttpRequest.prototype.open;
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      this.__sepzokNet = { method: String(method || 'GET').toUpperCase(), url: resolveHref(url) };
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var meta = this.__sepzokNet || {};
      if (meta.url && isRemote(meta.url) && blocked) {
        report({ method: meta.method, url: meta.url, outcome: 'blocked', kind: 'xhr' });
        this.dispatchEvent(new Event('error'));
        return;
      }
      if (meta.url && isRemote(meta.url)) {
        this.addEventListener('loadend', function () {
          var failed = this.status === 0;
          report({
            method: meta.method,
            url: meta.url,
            outcome: failed ? 'error' : 'ok',
            status: failed ? undefined : this.status,
            kind: 'xhr'
          });
        });
      }
      return origSend.apply(this, arguments);
    };
  }
  if (window.WebSocket) {
    var OrigWS = window.WebSocket;
    window.WebSocket = function (url, protocols) {
      var href = resolveHref(url);
      if (isRemote(href) && blocked) {
        report({ method: 'WS', url: href, outcome: 'blocked', kind: 'ws' });
        throw blockedErr();
      }
      if (isRemote(href)) report({ method: 'WS', url: href, outcome: 'ok', kind: 'ws' });
      return protocols === undefined ? new OrigWS(url) : new OrigWS(url, protocols);
    };
    window.WebSocket.prototype = OrigWS.prototype;
    window.WebSocket.CONNECTING = OrigWS.CONNECTING;
    window.WebSocket.OPEN = OrigWS.OPEN;
    window.WebSocket.CLOSING = OrigWS.CLOSING;
    window.WebSocket.CLOSED = OrigWS.CLOSED;
  }
  if (window.EventSource) {
    var OrigES = window.EventSource;
    window.EventSource = function (url, init) {
      var href = resolveHref(url);
      if (isRemote(href) && blocked) {
        report({ method: 'GET', url: href, outcome: 'blocked', kind: 'eventsource' });
        throw blockedErr();
      }
      if (isRemote(href)) report({ method: 'GET', url: href, outcome: 'ok', kind: 'eventsource' });
      return new OrigES(url, init);
    };
    window.EventSource.prototype = OrigES.prototype;
  }
  if (navigator && typeof navigator.sendBeacon === 'function') {
    var origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      var href = resolveHref(url);
      if (!isRemote(href)) return origBeacon(url, data);
      if (blocked) {
        report({ method: 'POST', url: href, outcome: 'blocked', kind: 'beacon' });
        return false;
      }
      report({ method: 'POST', url: href, outcome: 'ok', kind: 'beacon' });
      return origBeacon(url, data);
    };
  }
  try {
    if (typeof PerformanceObserver === 'function') {
      var po = new PerformanceObserver(function (list) {
        list.getEntries().forEach(function (entry) {
          if (entry.initiatorType === 'fetch' || entry.initiatorType === 'xmlhttprequest') return;
          if (!isRemote(entry.name)) return;
          report({ method: 'GET', url: entry.name, outcome: blocked ? 'blocked' : 'ok', kind: 'resource' });
        });
      });
      po.observe({ type: 'resource', buffered: true });
    }
  } catch (e) {}
})();
</script>`
}
