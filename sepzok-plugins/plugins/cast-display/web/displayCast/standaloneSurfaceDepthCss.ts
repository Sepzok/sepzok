/** Alpha depth tokens for offline cast HTML (no host stylesheet). Chromium 97 safe. */
export const STANDALONE_SURFACE_DEPTH_CSS = `
  --edge-line: rgba(15, 23, 42, 0.16);
  --edge-line-strong: rgba(15, 23, 42, 0.26);
  --edge-line-soft: rgba(15, 23, 42, 0.09);
  --surface-raised: oklch(99% 0.006 95);
  --depth-inset: inset 0 1px 2px rgba(15, 23, 42, 0.1), inset 0 0 0 1px rgba(15, 23, 42, 0.02);
  --depth-control: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 1px rgba(15, 23, 42, 0.07), 0 1px 3px rgba(15, 23, 42, 0.08);
  --depth-card: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 1px 2px rgba(15, 23, 42, 0.07), 0 4px 14px rgba(15, 23, 42, 0.08);
  --depth-float: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 2px 4px rgba(15, 23, 42, 0.07), 0 16px 44px rgba(15, 23, 42, 0.22);
`