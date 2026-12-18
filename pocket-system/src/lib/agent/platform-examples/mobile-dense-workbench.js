/**
 * Sepzok platform example: 移动端密集工作台
 * Source of truth for Agent tool read_platform_example id=mobile-dense-workbench
 * 适用：音序器、剪辑、绘图、建模等「主工作区长期可见，辅助操作很多」的创作页。
 * 不适用：文章、设置、普通表单。先定主工作区，再把低频操作按任务收进工具面板。
 * 禁止纵向卡片流；禁止只给 body 加 overflow:hidden 后裁掉功能。
 * 安全区与软键盘另读 mobile-safe-layout。
 */
var denseWorkbenchCss = [
  ':root{--vvh:100dvh;--keyboard-inset:0px;--dock-h:58px;--page:#f3f5f7;--panel:#fff;--ink:#18202a;--line:#dce2e8;--accent:#2768c7}',
  '*{box-sizing:border-box}html,body,#app{height:100%;margin:0;overflow-x:clip;overflow-y:hidden}',
  'body{background:var(--page);color:var(--ink);font:14px/1.4 system-ui,sans-serif}',
  'button{appearance:none;min-height:44px;border:0;background:none;color:inherit;font:inherit}',
  '.workbench{position:relative;height:var(--vvh);display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden}',
  '.command-bar{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;min-height:52px;padding:var(--safe-t,0px) 10px 0;border-bottom:1px solid var(--line);background:var(--panel)}',
  '.command-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}',
  '.primary{padding:0 14px;border-radius:10px;background:var(--accent);color:#fff;font-weight:700}',
  '.workspace{min-height:0;overflow:hidden;padding:10px}',
  '.workspace-scroll{height:100%;min-height:0;overflow:auto;overscroll-behavior:contain;border:1px solid var(--line);border-radius:12px;background:var(--panel)}',
  '.tool-sheet{position:absolute;z-index:3;left:0;right:0;bottom:var(--dock-h);max-height:min(56%,420px);display:flex;flex-direction:column;overflow:hidden;border-top:1px solid var(--line);border-radius:16px 16px 0 0;background:var(--panel);box-shadow:0 -8px 24px #18202a1f}',
  '.tool-sheet[hidden]{display:none}.tool-head{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;min-height:48px;padding:0 8px 0 14px;border-bottom:1px solid var(--line)}',
  '.tool-body{min-height:0;overflow:auto;padding:12px 14px 18px;overscroll-behavior:contain}',
  '.tool-group{display:grid;gap:8px;padding:10px 0;border-bottom:1px solid var(--line)}.choices{display:flex;flex-wrap:wrap;gap:8px}.choice{padding:0 12px;border:1px solid var(--line);border-radius:10px}',
  '.mode-dock{z-index:4;height:calc(var(--dock-h) + var(--safe-b,0px));display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding:0 6px var(--safe-b,0px);border-top:1px solid var(--line);background:var(--panel)}',
  '.mode[aria-selected="true"]{color:var(--accent);font-weight:700}',
  '@media(min-width:768px){.tool-sheet{left:auto;top:52px;right:0;bottom:var(--dock-h);width:min(360px,42vw);max-height:none;border-left:1px solid var(--line);border-radius:0}}',
].join('')
function denseWorkbenchHtml() {
  var modes = ['素材', '参数', '调整', '导出'].map(function (label) {
    return '<button type="button" class="mode" data-mode="' + label + '" aria-selected="false">' + label + '</button>'
  }).join('')
  return '<div class="workbench"><header class="command-bar"><button type="button">返回</button><div class="command-title">创作工具</div><button type="button" class="primary">播放</button></header>' +
    '<main class="workspace"><div class="workspace-scroll">主工作区：画布 / 时间线 / 格子</div></main>' +
    '<section class="tool-sheet" id="tools" hidden><div class="tool-head"><b id="tool-title">参数</b><button type="button" id="tool-close">关闭</button></div><div class="tool-body"><section class="tool-group"><b>范围</b><div class="choices"><button type="button" class="choice">当前</button><button type="button" class="choice">全部</button></div></section><section class="tool-group"><b>强度</b><div class="choices"><button type="button" class="choice">轻微</button><button type="button" class="choice">明显</button></div></section></div></section>' +
    '<nav class="mode-dock" aria-label="工具模式">' + modes + '</nav></div>'
}
function mountDenseWorkbench(root) {
  var style = document.createElement('style')
  style.textContent = denseWorkbenchCss
  document.head.appendChild(style)
  root.innerHTML = denseWorkbenchHtml()
  var sheet = root.querySelector('#tools')
  root.querySelector('.mode-dock').addEventListener('click', function (event) {
    var button = event.target.closest('[data-mode]')
    if (!button) return
    root.querySelectorAll('[data-mode]').forEach(function (item) {
      item.setAttribute('aria-selected', String(item === button))
    })
    root.querySelector('#tool-title').textContent = button.getAttribute('data-mode')
    sheet.hidden = false
  })
  root.querySelector('#tool-close').addEventListener('click', function () {
    sheet.hidden = true
    root.querySelectorAll('[data-mode]').forEach(function (item) { item.setAttribute('aria-selected', 'false') })
  })
}
var denseApp = document.getElementById('app')
if (denseApp) mountDenseWorkbench(denseApp)
