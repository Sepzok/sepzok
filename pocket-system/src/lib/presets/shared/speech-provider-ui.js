/**
 * Shared supplier switcher for speech demos.
 * Requires sepzok.speech.getProviders / selectProvider / onProvidersChange.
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
    return typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.getProviders === 'function' &&
      typeof sepzok.speech.selectProvider === 'function';
  }

  async function refreshProviders(kind, toast) {
    if (!hasProviderBridge()) return;
    try {
      renderProviders(await sepzok.speech.getProviders(kind), toast);
    } catch (err) {
      var hint = byId('provider-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取供应商列表';
        hint.hidden = false;
      }
    }
  }

  async function selectProvider(opt, toast) {
    if (!hasProviderBridge()) return;
    try {
      var view = await sepzok.speech.selectProvider(window.__sepzokSpeechProviderKind, opt.id);
      renderProviders(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换失败', 'error');
    }
  }

  global.installSpeechProviderSwitcher = function (kind, toast) {
    window.__sepzokSpeechProviderKind = kind === 'tts' ? 'tts' : 'asr';
    void refreshProviders(window.__sepzokSpeechProviderKind, toast);
    if (typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.onProvidersChange === 'function') {
      sepzok.speech.onProvidersChange(function () {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        void refreshProviders(window.__sepzokSpeechProviderKind, toast);
      }
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
