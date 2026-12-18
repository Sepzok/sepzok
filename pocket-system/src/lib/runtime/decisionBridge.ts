/**
 * Classic-script snippet: window.sepzok.decision
 * Host runs System-1 decisions on-device. Do not invent a cloud fallback.
 */

export function installDecisionBridge(): string {
  return `
  (function () {
    if (window.__sepzokDecisionInjected) return;
    window.__sepzokDecisionInjected = true;

    window.sepzok = window.sepzok || {};
    window.sepzok.decision = {
      systemOne: function (options) {
        var opts = options || {};
        return window.sepzok.capability.invoke('sepzok-decision', 'systemOne', {
          body: {
            state: opts.state,
            questions: opts.questions,
            packId: opts.packId
          }
        });
      }
    };
  })();
`
}
