/**
 * Classic-script snippet: window.sepzok.image.generate
 * On-device only. Do not route through sepzok-llm image_generation.
 */

export function installImageBridge(): string {
  return `
  window.sepzok.image = {
    generate: function (options) {
      var opts = options || {};
      return window.sepzok.capability.invoke('sepzok-image', 'image_generation', {
        body: {
          prompt: opts.prompt || '',
          size: opts.size,
          steps: opts.steps,
          cfg: opts.cfg,
          seed: opts.seed,
          negativePrompt: opts.negativePrompt || ''
        }
      });
    }
  };
`
}
