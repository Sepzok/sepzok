/**
 * Shared voice switcher for speech TTS demos.
 * Requires sepzok.speech.getSpeakers / selectSpeaker / onProvidersChange.
 */
(function (global) {
  function byId(id) {
    return document.getElementById(id);
  }

  function hasSpeakerBridge() {
    return typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.getSpeakers === 'function' &&
      typeof sepzok.speech.selectSpeaker === 'function';
  }

  function renderSpeakers(view, toast) {
    var groupsEl = byId('speaker-groups');
    var row = byId('speaker-row');
    var hint = byId('speaker-hint');
    var stage = byId('speaker-stage');
    if (!row) return;
    row.textContent = '';
    if (groupsEl) groupsEl.textContent = '';
    if (!view || !Array.isArray(view.options) || !view.options.length) {
      if (stage) stage.hidden = true;
      if (hint) {
        hint.textContent = '当前朗读方式还没有可选音色。';
        hint.hidden = false;
      }
      return;
    }
    if (stage) stage.hidden = false;
    var groups = Array.isArray(view.groups) ? view.groups : [];
    var selected = null;
    for (var i = 0; i < view.options.length; i += 1) {
      if (view.options[i].id === view.selectedId) selected = view.options[i];
    }
    var group = window.__sepzokSpeechSpeakerGroup || '';
    if (!groups.some(function (g) { return g.id === group; })) {
      group = (selected && selected.group) || (groups[0] && groups[0].id) || '';
      window.__sepzokSpeechSpeakerGroup = group;
    }
    if (groups.length > 1 && groupsEl) {
      groups.forEach(function (g) {
        var tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'provider-chip' + (g.id === group ? ' is-active' : '');
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', g.id === group ? 'true' : 'false');
        tab.textContent = g.label;
        tab.addEventListener('click', function () {
          window.__sepzokSpeechSpeakerGroup = g.id;
          renderSpeakers(view, toast);
        });
        groupsEl.appendChild(tab);
      });
    }
    view.options.forEach(function (opt) {
      if (group && opt.group && opt.group !== group) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'provider-chip' + (view.selectedId === opt.id ? ' is-active' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', view.selectedId === opt.id ? 'true' : 'false');
      btn.textContent = opt.label;
      btn.addEventListener('click', function () {
        void selectSpeaker(opt, toast);
      });
      row.appendChild(btn);
    });
    if (hint) {
      hint.hidden = true;
      hint.textContent = '';
    }
  }

  async function refreshSpeakers(toast) {
    if (!hasSpeakerBridge()) return;
    try {
      renderSpeakers(await sepzok.speech.getSpeakers(), toast);
    } catch (err) {
      var hint = byId('speaker-hint');
      if (hint) {
        hint.textContent = err && err.message ? err.message : '无法读取音色列表';
        hint.hidden = false;
      }
    }
  }

  async function selectSpeaker(opt, toast) {
    if (!hasSpeakerBridge()) return;
    try {
      var view = await sepzok.speech.selectSpeaker(opt.id);
      renderSpeakers(view, toast);
      if (toast) toast('已切换为「' + opt.label + '」', 'ok');
    } catch (err) {
      if (toast) toast(err && err.message ? err.message : '切换音色失败', 'error');
    }
  }

  global.installSpeechSpeakerSwitcher = function (toast) {
    void refreshSpeakers(toast);
    if (typeof sepzok !== 'undefined' && sepzok.speech &&
      typeof sepzok.speech.onProvidersChange === 'function') {
      sepzok.speech.onProvidersChange(function () {
        void refreshSpeakers(toast);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') void refreshSpeakers(toast);
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
