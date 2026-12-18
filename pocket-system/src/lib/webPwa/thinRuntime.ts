import {
  WEB_PWA_BACKUP_FORMAT,
  WEB_PWA_BACKUP_INTERVAL_MS,
  WEB_PWA_BACKUP_VERSION,
  WEB_PWA_HAD_DATA_KEY,
  WEB_PWA_LAST_BACKUP_AT_KEY,
  WEB_PWA_RUNTIME_KEY_PREFIX,
  WEB_PWA_RUNTIME_SCRIPT,
  WEB_PWA_SNOOZE_DAY_KEY,
} from './constants.ts'

/**
 * Thin runtime for static PWA: host-bridge stubs, backup export/import,
 * 7-day on-open reminder, best-effort storage.persist(). Classic JS string.
 */
export function buildThinRuntimeScript(meta: {
  appName: string
  packageKey: string
}): string {
  const appName = JSON.stringify(meta.appName || 'App')
  const packageKey = JSON.stringify(meta.packageKey || '')
  const interval = String(WEB_PWA_BACKUP_INTERVAL_MS)
  const format = JSON.stringify(WEB_PWA_BACKUP_FORMAT)
  const version = String(WEB_PWA_BACKUP_VERSION)
  const prefix = JSON.stringify(WEB_PWA_RUNTIME_KEY_PREFIX)
  const lastKey = JSON.stringify(WEB_PWA_LAST_BACKUP_AT_KEY)
  const snoozeKey = JSON.stringify(WEB_PWA_SNOOZE_DAY_KEY)
  const hadKey = JSON.stringify(WEB_PWA_HAD_DATA_KEY)
  const copyJson = JSON.stringify({
    zh: {
      remindBody: '建议导出备份到本机随造安装版。',
      exportBackup: '导出备份',
      notToday: '今日不再显示',
      exportData: '导出数据',
      importData: '导入数据',
      badFormat: '备份文件格式不支持。',
      badFile: '备份文件读取失败。',
      ok: '确定',
      unavailable: '在此网页应用中不可用',
    },
    en: {
      remindBody: 'Export a backup to Sepzok on this device.',
      exportBackup: 'Export backup',
      notToday: 'Not today',
      exportData: 'Export data',
      importData: 'Import data',
      badFormat: 'Backup file format is not supported.',
      badFile: 'Could not read backup file.',
      ok: 'OK',
      unavailable: 'is not available in this web app',
    },
  })
  return `/*! ${WEB_PWA_RUNTIME_SCRIPT} */
(function () {
  if (window.__sepzokWebPwaRuntime) return;
  window.__sepzokWebPwaRuntime = true;
  var APP_NAME = ${appName};
  var PACKAGE_KEY = ${packageKey};
  var INTERVAL_MS = ${interval};
  var BACKUP_FORMAT = ${format};
  var BACKUP_VERSION = ${version};
  var RUNTIME_PREFIX = ${prefix};
  var LAST_KEY = ${lastKey};
  var SNOOZE_KEY = ${snoozeKey};
  var HAD_KEY = ${hadKey};
  var COPY_PACK = ${copyJson};
  function pickCopy() {
    var lang = '';
    try {
      lang = String(
        (typeof navigator !== 'undefined' &&
          (navigator.languages && navigator.languages[0])) ||
          (typeof navigator !== 'undefined' && navigator.language) ||
          '',
      ).toLowerCase();
    } catch (e) {}
    return lang.indexOf('zh') === 0 ? COPY_PACK.zh : COPY_PACK.en;
  }
  var COPY = pickCopy();

  function unavailable(name) {
    return function () {
      return Promise.reject(new Error(name + ' ' + COPY.unavailable));
    };
  }
  function stubNs(keys) {
    var o = {};
    for (var i = 0; i < keys.length; i++) o[keys[i]] = unavailable(keys[i]);
    return o;
  }

  if (typeof window.sepzok === 'undefined') {
    window.sepzok = {};
  }
  var s = window.sepzok;
  s.speech = stubNs(['recognize', 'listen', 'record', 'speak']);
  s.camera = stubNs(['open', 'close', 'capture']);
  s.media = stubNs(['pick', 'scanQr']);
  s.files = stubNs(['save']);
  s.activity = stubNs(['steps']);
  s.motion = stubNs(['read']);
  s.shake = stubNs(['read']);
  s.lan = stubNs(['send', 'receive', 'discover']);
  s.remind = stubNs(['schedule', 'cancel', 'list']);
  s.ai = stubNs(['chat', 'chatStream', 'getProviders', 'selectProvider']);
  s.slm = stubNs(['chat', 'chatStream']);
  s.image = stubNs(['generate']);
  s.ocr = stubNs(['recognize']);
  s.detect = stubNs(['detect', 'watch']);
  s.decision = stubNs(['systemOne']);
  s.video = stubNs(['edit']);
  s.translate = stubNs(['translate']);
  s.web = stubNs(['search', 'news']);
  s.ime = stubNs(['show', 'hide']);
  s.ports = stubNs(['emit', 'request', 'subscribe']);
  s.capability = {
    invoke: unavailable('capability.invoke'),
    listCapabilities: unavailable('capability.listCapabilities'),
  };
  s.cloud = {
    getApiBase: function () { return null; },
  };
  s.device = {
    keepAwake: unavailable('device.keepAwake'),
    vibrate: function (ms) {
      try {
        if (navigator.vibrate) navigator.vibrate(ms || 20);
      } catch (e) {}
    },
  };
  s.clipboard = {
    write: function (text) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(String(text || ''));
      }
      return Promise.reject(new Error('clipboard unavailable'));
    },
    read: function () {
      if (navigator.clipboard && navigator.clipboard.readText) {
        return navigator.clipboard.readText();
      }
      return Promise.reject(new Error('clipboard unavailable'));
    },
  };
  s.share = {
    send: unavailable('share.send'),
  };

  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(function () {});
    }
  } catch (e) {}

  function dayKey(ms) {
    var d = new Date(ms);
    var m = String(d.getMonth() + 1);
    if (m.length < 2) m = '0' + m;
    var day = String(d.getDate());
    if (day.length < 2) day = '0' + day;
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function isExportableKey(key) {
    return key && key.indexOf(RUNTIME_PREFIX) !== 0;
  }

  function collectStorage() {
    var out = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!isExportableKey(key)) continue;
        out[key] = localStorage.getItem(key);
      }
    } catch (e) {}
    return out;
  }

  function hasBackupableData() {
    var map = collectStorage();
    return Object.keys(map).length > 0;
  }

  function markHadData() {
    try {
      if (hasBackupableData()) localStorage.setItem(HAD_KEY, '1');
    } catch (e) {}
  }

  function shouldRemind(now) {
    markHadData();
    var has = hasBackupableData();
    if (!has) return false;
    try {
      var snooze = localStorage.getItem(SNOOZE_KEY);
      if (snooze && snooze === dayKey(now)) return false;
      var raw = localStorage.getItem(LAST_KEY);
      if (raw == null || raw === '') return true;
      var last = Number(raw);
      if (!isFinite(last)) return true;
      return now - last >= INTERVAL_MS;
    } catch (e) {
      return false;
    }
  }

  function downloadJson(name, text) {
    var blob = new Blob([text], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function exportBackup() {
    var payload = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      packageKey: PACKAGE_KEY || undefined,
      appName: APP_NAME,
      exportedAt: new Date().toISOString(),
      storage: collectStorage(),
    };
    var text = JSON.stringify(payload, null, 2) + '\\n';
    var safe = String(APP_NAME || 'app').replace(/[/\\\\?%*:|"<>]/g, '_').slice(0, 40);
    downloadJson(safe + '-backup.json', text);
    try {
      localStorage.setItem(LAST_KEY, String(Date.now()));
      localStorage.removeItem(SNOOZE_KEY);
    } catch (e) {}
    hideBanner();
  }

  function showNotice(message) {
    var overlay = document.createElement('div');
    overlay.setAttribute('role', 'alertdialog');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.35);';
    var card = document.createElement('div');
    card.style.cssText = 'max-width:20rem;margin:16px;padding:16px;border-radius:12px;background:#fff;color:#111;font:14px/1.4 system-ui,sans-serif;';
    var p = document.createElement('p');
    p.textContent = String(message || '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = COPY.ok;
    btn.style.cssText = 'appearance:none;-webkit-appearance:none;border:0;margin-top:12px;min-height:44px;min-width:6rem;padding:0 16px;border-radius:8px;background:#111;color:#fff;';
    btn.onclick = function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };
    card.appendChild(p);
    card.appendChild(btn);
    overlay.appendChild(card);
    (document.body || document.documentElement).appendChild(overlay);
  }

  function importBackupFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var raw = JSON.parse(String(reader.result || ''));
        if (!raw || raw.format !== BACKUP_FORMAT || raw.version !== BACKUP_VERSION) {
          showNotice(COPY.badFormat);
          return;
        }
        var storage = raw.storage || {};
        var keys = Object.keys(storage);
        for (var i = 0; i < keys.length; i++) {
          var k = keys[i];
          if (!isExportableKey(k)) continue;
          if (typeof storage[k] !== 'string') continue;
          localStorage.setItem(k, storage[k]);
        }
        markHadData();
        location.reload();
      } catch (e) {
        showNotice(COPY.badFile);
      }
    };
    reader.readAsText(file);
  }

  var bannerEl = null;
  function hideBanner() {
    if (bannerEl && bannerEl.parentNode) bannerEl.parentNode.removeChild(bannerEl);
    bannerEl = null;
  }

  function showBanner() {
    if (bannerEl) return;
    bannerEl = document.createElement('div');
    bannerEl.setAttribute('data-sepzok-web-pwa-backup', '1');
    bannerEl.style.cssText =
      'position:fixed;left:0;right:0;top:0;z-index:2147483646;padding:10px 12px;background:#1a2330;color:#f4f7fb;font:14px/1.4 system-ui,sans-serif;display:flex;flex-wrap:wrap;gap:8px;align-items:center;box-sizing:border-box;';
    var msg = document.createElement('span');
    msg.style.flex = '1 1 160px';
    msg.textContent = COPY.remindBody;
    var exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.textContent = COPY.exportBackup;
    exportBtn.style.cssText = 'border:0;border-radius:8px;padding:8px 12px;background:#3d7eff;color:#fff;font:inherit;';
    exportBtn.onclick = function () { exportBackup(); };
    var laterBtn = document.createElement('button');
    laterBtn.type = 'button';
    laterBtn.textContent = COPY.notToday;
    laterBtn.style.cssText = 'border:0;border-radius:8px;padding:8px 12px;background:#334155;color:#fff;font:inherit;';
    laterBtn.onclick = function () {
      try { localStorage.setItem(SNOOZE_KEY, dayKey(Date.now())); } catch (e) {}
      hideBanner();
    };
    bannerEl.appendChild(msg);
    bannerEl.appendChild(exportBtn);
    bannerEl.appendChild(laterBtn);
    document.documentElement.appendChild(bannerEl);
  }

  function ensureMenu() {
    var bar = document.createElement('div');
    bar.setAttribute('data-sepzok-web-pwa-menu', '1');
    bar.style.cssText =
      'position:fixed;right:10px;bottom:10px;z-index:2147483645;display:flex;gap:6px;';
    function mk(label, onClick) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText =
        'border:0;border-radius:999px;padding:8px 12px;background:rgba(26,35,48,.92);color:#f4f7fb;font:12px/1 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);';
      b.onclick = onClick;
      return b;
    }
    bar.appendChild(mk(COPY.exportData, function () { exportBackup(); }));
    var importBtn = mk(COPY.importData, function () {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.style.display = 'none';
      input.onchange = function () {
        var f = input.files && input.files[0];
        input.remove();
        importBackupFile(f);
      };
      document.body.appendChild(input);
      input.click();
    });
    bar.appendChild(importBtn);
    document.documentElement.appendChild(bar);
  }

  function boot() {
    markHadData();
    ensureMenu();
    if (shouldRemind(Date.now())) showBanner();
    try {
      window.addEventListener('storage', markHadData);
      var origSet = localStorage.setItem.bind(localStorage);
      localStorage.setItem = function (k, v) {
        origSet(k, v);
        markHadData();
      };
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
`
}
