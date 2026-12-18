/**
 * Style for the invisible sandbox frames that run light apps for the Agent
 * (run_tests, check_preview, interact_preview).
 *
 * The frame stays inside the viewport, fully transparent, under the page and
 * not clickable. Parking it offscreen (negative left) makes the browser
 * throttle its animation frames, so rAF-driven apps and tests never tick and
 * runtime errors inside rAF callbacks are never seen.
 */
export const HIDDEN_PROBE_FRAME_STYLE =
  'position:fixed;left:0;top:0;z-index:-1;width:320px;height:480px;opacity:0;pointer-events:none;border:0'
