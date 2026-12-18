/**
 * Shared model switcher for on-device short reply demos.
 * Requires sepzok.reply.getProviders / selectProvider / onProvidersChange.
 * Do not call sepzok.ai from this file.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function renderProviders(view, toast) {
    var row = byId('provider-row');
    var hint = byId('provider-hint');
    if (!row) return;
    row.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) return;
    view.options.forEach(function (opt) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      if (!opt.ready) btn.classList.add('is-muted');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectProvider(opt, toast);
      });
      row.appendChild(btn);
    });
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    if (hint) {
      if (selected && !selected.ready && selected.hint) {
        hint.textContent = selected.hint;
        hint.hidden = false;
      } else {
        hint.hidden = true;
        hint.textContent = '';
      }
    }
  }

  function hasProviderBridge() {
    return typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.getProviders === 'function' &&
      typeof sepzok.reply.selectProvider === 'function';
  }

  async function refreshProviders(toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.reply.getProviders(), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取本机模型列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.reply.selectProvider(opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installReplyProviderSwitcher = function (toast) {
    void refreshProviders(toast);
    if (typeof sepzok !== 'undefined' && sepzok.reply &&
      typeof sepzok.reply.onProvidersChange === 'function') {
      sepzok.reply.onProvidersChange(function () {
        void refreshProviders(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
