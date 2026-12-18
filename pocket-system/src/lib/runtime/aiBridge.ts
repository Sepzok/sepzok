/**
 * Classic-script snippet installed inside the capability IIFE:
 * window.sepzok.ai (chat / chatStream / provider picker).
 */

export function installAiBridge(): string {
  return `
  /* Thin helpers — still use gateway capabilities; never accept free-form baseUrl */
  var aiPrefsPending = Object.create(null);
  var aiPrefsSeq = 0;
  var aiProviderChangeListeners = [];

  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || data.source !== 'sepzap-ai-prefs') return;
    if (data.type === 'response') {
      var entry = aiPrefsPending[data.id];
      if (!entry) return;
      delete aiPrefsPending[data.id];
      if (data.error) entry.reject(new Error(data.error));
      else entry.resolve(data.result);
      return;
    }
    if (data.type === 'prefs-changed') {
      aiProviderChangeListeners.slice().forEach(function (fn) {
        try { fn(); } catch (e) { /* ignore */ }
      });
    }
  });

  function callAiPrefs(method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++aiPrefsSeq;
      aiPrefsPending[id] = { resolve: resolve, reject: reject };
      try {
        parent.postMessage({
          source: 'sepzap-ai-prefs',
          type: 'request',
          id: id,
          method: method,
          params: params || {}
        }, '*');
      } catch (err) {
        delete aiPrefsPending[id];
        reject(err);
      }
    });
  }

  window.sepzok.ai = {
    chat: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invoke('sepzok-llm', 'chat_completions', { body: body });
    },
    /**
     * Streaming chat. options: { messages, model?, onDelta, onDone, onError }
     * Returns { cancel: function }
     */
    chatStream: function (options) {
      var opts = options || {};
      var body = { messages: opts.messages || [] };
      if (opts.model) body.model = opts.model;
      return window.sepzok.capability.invokeStream(
        'sepzok-llm',
        'chat_completions',
        { body: body },
        {
          onDelta: opts.onDelta,
          onDone: opts.onDone,
          onError: opts.onError
        }
      );
    },
    getProviders: function () {
      return callAiPrefs('getLlmProviders');
    },
    selectProvider: function (optionId) {
      return callAiPrefs('selectLlmProvider', { id: optionId });
    },
    onProvidersChange: function (listener) {
      if (typeof listener !== 'function') return function () {};
      aiProviderChangeListeners.push(listener);
      return function () {
        var idx = aiProviderChangeListeners.indexOf(listener);
        if (idx >= 0) aiProviderChangeListeners.splice(idx, 1);
      };
    }
  };`
}
