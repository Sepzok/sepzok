/**
 * Sepzok platform example: multi-scene, many-action workbench
 * Source of truth for Agent tool read_platform_example id=mobile-dense-workbench-scale
 * Read mobile-dense-workbench first; this example adds complexity scaling only.
 * Keep at most five fixed modes. Scene + selection + mode resolves the current tools.
 * Remember scroll and selection per scene. Put rare commands under More, not new dock items.
 */
var COMPLEX_SCENES = [
  { id: 'intro', label: 'Intro', items: [{ id: 'voice', label: 'Voice', type: 'track' }, { id: 'title', label: 'Title', type: 'layer' }] },
  { id: 'main', label: 'Main', items: [{ id: 'music', label: 'Music', type: 'track' }, { id: 'hero', label: 'Hero', type: 'layer' }] },
]
var COMPLEX_ACTIONS = {
  none: { Objects: ['New track', 'New layer'], Edit: ['Select all', 'Paste'], Effects: ['Scene effects'], Export: ['Export scene', 'Export project'] },
  track: { Objects: ['Rename', 'Group'], Edit: ['Trim', 'Duplicate', 'Delete'], Effects: ['Fade', 'Equalizer'], Export: ['Export selection'] },
  layer: { Objects: ['Rename', 'Group'], Edit: ['Transform', 'Duplicate', 'Delete'], Effects: ['Opacity', 'Blur'], Export: ['Export selection'] },
}
var complexState = { sceneId: 'intro', mode: 'Edit', selectedId: '', views: {} }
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
  stage.innerHTML = '<div class="scene-strip"><div role="tablist">' + tabs + '</div><button type="button" data-list>Objects</button></div><div class="complex-stage"><aside class="object-list">' + items + '</aside><div class="canvas-area">Current scene workspace</div></div>'
  var view = complexState.views[scene.id] || {}; requestAnimationFrame(function () { stage.scrollLeft = view.scrollLeft || 0 })
}
function renderComplexTools(root) {
  var scene = currentComplexScene(), selected = scene.items.find(function (row) { return row.id === complexState.selectedId })
  var actions = complexState.mode === 'More' ? ['Batch rename', 'Clean unused assets', 'Workspace settings'] : (COMPLEX_ACTIONS[selected ? selected.type : 'none'][complexState.mode] || [])
  root.querySelector('#tool-title').textContent = complexState.mode + (selected ? ' · ' + selected.label : '')
  root.querySelector('.tool-body').innerHTML = (complexState.mode === 'More' ? '<input class="command-search" aria-label="Search commands" placeholder="Search commands">' : '') +
    '<div class="choices">' + actions.map(function (label) { return '<button type="button" class="choice">' + label + '</button>' }).join('') + '</div>'
}
function mountComplexWorkbench(root) {
  mountDenseWorkbench(root)
  var style = document.createElement('style'); style.textContent = complexCss; document.head.appendChild(style)
  root.querySelector('.mode-dock').innerHTML = ['Objects', 'Edit', 'Effects', 'Export', 'More'].map(function (label) { return '<button type="button" class="mode" data-mode="' + label + '">' + label + '</button>' }).join('')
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
    var query = event.target.value.trim().toLowerCase(); root.querySelectorAll('.tool-body .choice').forEach(function (button) { button.hidden = query && !button.textContent.toLowerCase().includes(query) })
  })
}
var complexApp = document.getElementById('app'); if (complexApp) mountComplexWorkbench(complexApp)
