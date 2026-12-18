/**
 * Sepzok platform example: home dashboard widget
 * Source of truth for Agent tool read_platform_example id=home-widget
 * Runtime: widget iframe when the host still paints one; surface === 'widget'
 * （__sepzokRuntimeSurface）。宿主主屏是宫格桌面，不再用 widget 替换桌面。
 *
 * Studio Agent (not app JS):
 *   先 read_agent_workflow id=home-widget-skeleton
 *   write_file widget.html — 用 widgetHtml()
 *   再 set_meta({ homeWidget: { entry: 'widget.html', size: 's' } })
 * Clear: set_meta({ homeWidget: null })
 *
 * API 仍在。宿主桌面是宫格图标；不要把 widget iframe 写成主屏本身。
 * entry 须为应用 files 里已有文件。size：s 半宽、m 整宽矮卡、l 整宽高卡。
 * 用户改过尺寸后不再被 set_meta 覆盖。格子高度由宿主夹死。
 * html,body 用 height:100%。禁止整页视口高度单位和 mobile-safe-layout。
 * 必须 overflow-x: hidden。点空白由宿主打开完整应用；按钮自己 stopPropagation。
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
    '<html lang="zh-CN">',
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
    '<p id="line">摘要</p>',
    '<button type="button" id="refresh">刷新</button>',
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
