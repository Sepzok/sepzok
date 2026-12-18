export const VOXEL_HUD_STYLE_ID = 'sepzok-voxel-hud'

export const VOXEL_HUD_CSS = `
:root {
  --wz-bubble-bg: rgba(10, 16, 24, 0.72);
  --wz-bubble-fg: #f4f7fb;
  --wz-void: #0a1018;
  --wz-line: rgba(244, 247, 251, 0.22);
  --wz-accent: #7ec8ff;
}
html, body {
  margin: 0;
  background: transparent;
  pointer-events: auto;
}
.wz-speech, .wz-name, .wz-choices, .wz-bar, .wz-toast {
  pointer-events: none;
  position: absolute;
}
.wz-speech {
  left: 16px;
  right: 16px;
  bottom: 120px;
  padding: 12px 14px;
  border-radius: 14px;
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
  font: 15px/1.45 ui-sans-serif, system-ui, sans-serif;
  backdrop-filter: blur(10px);
}
.wz-name {
  left: 16px;
  top: 16px;
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--wz-accent);
  color: var(--wz-void);
  font: 13px/1.3 ui-sans-serif, system-ui, sans-serif;
  font-weight: 650;
}
.wz-choices {
  pointer-events: auto;
  left: 16px;
  right: 16px;
  bottom: 56px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.wz-choices button {
  appearance: none;
  border: 1px solid var(--wz-line);
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
  border-radius: 999px;
  min-height: 40px;
  padding: 0 14px;
  font: 14px/1 ui-sans-serif, system-ui, sans-serif;
  font-weight: 650;
  white-space: nowrap;
}
.wz-bar {
  left: 16px;
  top: 48px;
  width: 140px;
  height: 10px;
  border-radius: 999px;
  background: rgba(244, 247, 251, 0.18);
  overflow: hidden;
}
.wz-bar > i, .wz-bar > span {
  display: block;
  height: 100%;
  background: var(--wz-accent);
}
.wz-toast {
  left: 50%;
  top: 24px;
  transform: translateX(-50%);
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--wz-bubble-bg);
  color: var(--wz-bubble-fg);
}
[data-wz-click], .wz-choices button {
  pointer-events: auto;
}
`

export function installVoxelHudStyles(): string {
  return `<style id="${VOXEL_HUD_STYLE_ID}">${VOXEL_HUD_CSS}</style>`
}

export function installVoxelOverlayPassThrough(): string {
  return `<script>
(function () {
  if (window.__sepzokVoxelHudPass) return;
  window.__sepzokVoxelHudPass = true;
  function isHud(node) {
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return Boolean(el && el.closest && el.closest('.wz-choices, .wz-panel, .wz-btn, .overlay, [data-wz-click]'));
  }
  function forward(type, event) {
    try {
      parent.postMessage({
        source: 'sepzok-voxel-look',
        type: type,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId
      }, '*');
    } catch (err) {}
  }
  window.addEventListener('pointerdown', function (event) {
    if (isHud(event.target)) return;
    forward('pointerdown', event);
  }, true);
  window.addEventListener('pointermove', function (event) {
    if (isHud(event.target)) return;
    forward('pointermove', event);
  }, true);
  window.addEventListener('pointerup', function (event) {
    if (isHud(event.target)) return;
    forward('pointerup', event);
  }, true);
  window.addEventListener('pointercancel', function (event) {
    forward('pointerup', event);
  }, true);
})();
</script>`
}
