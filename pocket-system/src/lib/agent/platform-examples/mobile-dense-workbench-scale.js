/**
 * Sepzok platform example: 多场景、多操作工作台
 * Source of truth for Agent tool read_platform_example id=mobile-dense-workbench-scale
 * 先读 mobile-dense-workbench；本例只补复杂度扩展。
 * 固定模式最多五项。场景、选中对象、模式共同决定当前工具；不要同时展开所有参数。
 * 每个场景记住滚动与选中状态；低频命令进“更多操作”，不要继续加底栏项。
 */
var COMPLEX_SCENES = [
  { id: 'intro', label: '开场', items: [{ id: 'voice', label: '旁白', type: 'track' }, { id: 'title', label: '标题', type: 'layer' }] },
  { id: 'main', label: '主体', items: [{ id: 'music', label: '音乐', type: 'track' }, { id: 'hero', label: '主物件', type: 'layer' }] },
]
var COMPLEX_ACTIONS = {
  none: { 对象: ['新建轨道', '新建图层'], 编辑: ['全选', '粘贴'], 效果: ['场景效果'], 导出: ['导出场景', '导出项目'] },
  track: { 对象: ['重命名', '编组'], 编辑: ['裁切', '复制', '删除'], 效果: ['淡入', '均衡'], 导出: ['导出所选'] },
  layer: { 对象: ['重命名', '编组'], 编辑: ['变换', '复制', '删除'], 效果: ['透明度', '模糊'], 导出: ['导出所选'] },
}
var complexState = { sceneId: 'intro', mode: '编辑', selectedId: '', views: {} }
var complexCss = [
  '.scene-strip,.scene-strip>[role="tablist"]{display:flex;gap:6px;min-width:max-content}.scene-strip{padding:6px;border-bottom:1px solid var(--line)}',
  '.scene-tab[aria-selected="true"],.object-row[aria-selected="true"]{color:var(--accent);font-weight:700}',
  '.complex-stage{position:relative;display:grid;grid-template-columns:124px minmax(360px,1fr);min-height:100%;width:max-content;min-width:100%}',
  '.object-list{display:grid;align-content:start;gap:4px;padding:8px;border-right:1px solid var(--line);background:var(--panel)}',
  '.object-row{text-align:left;border-radius:8px}.canvas-area{min-height:280px;padding:16px}',
  '.command-search{appearance:none;width:100%;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font:inherit}',
  '@media(max-width:480px){.complex-stage{grid-template-columns:minmax(320px,1fr)}.object-list{display:none;position:absolute;z-index:2;inset:0 auto 0 0;width:152px;box-shadow:8px 0 20px #18202a1f}.complex-stage[data-list-open] .object-list{display:grid}}',
].join('')
function currentComplexScene() { return COMPLEX_SCENES.find(function (scene) { return scene.id === complexState.sceneId }) }
function rememberComplexView(stage) { complexState.views[complexState.sceneId] = { scrollLeft: stage.scrollLeft, selectedId: complexState.selectedId } }
function renderComplexWorkspace(root) {
  var stage = root.querySelector('.workspace-scroll'), scene = currentComplexScene()
  var tabs = COMPLEX_SCENES.map(function (row) { return '<button type="button" role="tab" class="scene-tab" data-scene="' + row.id + '" aria-selected="' + (row.id === scene.id) + '">' + row.label + '</button>' }).join('')
  var items = scene.items.map(function (row) { return '<button type="button" class="object-row" data-object="' + row.id + '" aria-selected="' + (row.id === complexState.selectedId) + '">' + row.label + '</button>' }).join('')
  stage.innerHTML = '<div class="scene-strip"><div role="tablist">' + tabs + '</div><button type="button" data-list>对象列表</button></div><div class="complex-stage"><aside class="object-list">' + items + '</aside><div class="canvas-area">当前场景主工作区</div></div>'
  var view = complexState.views[scene.id] || {}; requestAnimationFrame(function () { stage.scrollLeft = view.scrollLeft || 0 })
}
function renderComplexTools(root) {
  var scene = currentComplexScene(), selected = scene.items.find(function (row) { return row.id === complexState.selectedId })
  var actions = complexState.mode === '更多操作' ? ['批量重命名', '整理未使用素材', '工作区设置'] : (COMPLEX_ACTIONS[selected ? selected.type : 'none'][complexState.mode] || [])
  root.querySelector('#tool-title').textContent = complexState.mode + (selected ? ' · ' + selected.label : '')
  root.querySelector('.tool-body').innerHTML = (complexState.mode === '更多操作' ? '<input class="command-search" aria-label="搜索操作" placeholder="搜索操作">' : '') +
    '<div class="choices">' + actions.map(function (label) { return '<button type="button" class="choice">' + label + '</button>' }).join('') + '</div>'
}
function mountComplexWorkbench(root) {
  mountDenseWorkbench(root)
  var style = document.createElement('style'); style.textContent = complexCss; document.head.appendChild(style)
  root.querySelector('.mode-dock').innerHTML = ['对象', '编辑', '效果', '导出', '更多操作'].map(function (label) { return '<button type="button" class="mode" data-mode="' + label + '">' + label + '</button>' }).join('')
  renderComplexWorkspace(root)
  root.addEventListener('click', function (event) {
    var sceneButton = event.target.closest('[data-scene]'), objectButton = event.target.closest('[data-object]'), modeButton = event.target.closest('[data-mode]')
    if (sceneButton) { var stage = root.querySelector('.workspace-scroll'); rememberComplexView(stage); complexState.sceneId = sceneButton.dataset.scene; complexState.selectedId = (complexState.views[complexState.sceneId] || {}).selectedId || ''; renderComplexWorkspace(root); renderComplexTools(root) }
    if (objectButton) { complexState.selectedId = objectButton.dataset.object; rememberComplexView(root.querySelector('.workspace-scroll')); renderComplexWorkspace(root); renderComplexTools(root) }
    if (modeButton) { complexState.mode = modeButton.dataset.mode; renderComplexTools(root) }
    if (event.target.closest('[data-list]')) root.querySelector('.complex-stage').toggleAttribute('data-list-open')
  })
  root.addEventListener('input', function (event) {
    if (!event.target.matches('.command-search')) return
    var query = event.target.value.trim(); root.querySelectorAll('.tool-body .choice').forEach(function (button) { button.hidden = query && !button.textContent.includes(query) })
  })
}
var complexApp = document.getElementById('app'); if (complexApp) mountComplexWorkbench(complexApp)
