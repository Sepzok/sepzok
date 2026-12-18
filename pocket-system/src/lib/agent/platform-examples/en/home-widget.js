/**
 * Sepzok platform example: home dashboard widget
 * Source of truth for Agent tool read_platform_example id=home-widget
 * Runtime: widget iframe when the host still paints one; surface === 'widget'
 * (__sepzokRuntimeSurface). The host home is an icon grid; widgets no longer replace the desktop.
 *
 * Studio Agent (not app JS):
 *   First read_agent_workflow id=home-widget-skeleton
 *   write_file widget.html — use widgetHtml()
 *   then set_meta({ homeWidget: { entry: 'widget.html', size: 's' } })
 * Clear: set_meta({ homeWidget: null })
 *
 * The API remains. The host desktop is icon cells; do not write the widget iframe as the home screen itself.
 * entry must already exist in the app files. size: s half-width, m full-width short, l full-width tall.
 * After the user changes size, set_meta no longer overwrites it. Cell height is clamped by the host.
 * html,body use height:100%. No full-page viewport units and no mobile-safe-layout.
 * Must overflow-x: hidden. Empty taps open the full app (host); buttons stopPropagation themselves.
 */
function isHomeWidgetSurface() {
  return (
    typeof window !== 'undefined' &&
    window.__sepzokRuntimeSurface === 'widget'
  )
}

function widgetHtml() {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<style>',
    'html,body{margin:0;height:100%;overflow-x:hidden;overflow-y:hidden}',
    '.card{box-sizing:border-box;height:100%;padding:12px;display:flex;flex-direction:column;justify-content:space-between}',
    'button{appearance:none;border:0;min-height:32px}',
    '</style>',
    '</head>',
    '<body>',
    '<div class="card">',
    '<p id="line">Summary</p>',
    '<button type="button" id="refresh">Refresh</button>',
    '</div>',
    '<script>',
    'document.getElementById("refresh").addEventListener("click", function (ev) {',
    '  ev.stopPropagation()',
    '})',
    '</script>',
    '</body>',
    '</html>',
  ].join('')
}

void isHomeWidgetSurface
void widgetHtml
