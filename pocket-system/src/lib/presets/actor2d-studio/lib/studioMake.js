/**
 * Injects a single「制作」step into the existing dock. No second mode.
 */
;(function () {
  var kind = 'face'
  var moreOpen = false
  var selectedMotion = ''
  var selectedFaceEnd = 'rest'
  var selectedParam = ''
  var selectedExpr = ''
  var selectedPhys = ''
  var selectedLip = ''
  var selectedDeform = ''
  var selectedKeyform = null
  var physInputKind = 'param'
  var physOutputKind = 'bone'

  function host() {
    return window.PocketActor2DStudio
  }

  function ensureChrome() {
    var nav = document.querySelector('.steps')
    var scroll = document.querySelector('.dock-scroll')
    if (!nav || !scroll || document.getElementById('tab-make')) return
    var tab = document.createElement('button')
    tab.type = 'button'
    tab.className = 'act'
    tab.setAttribute('role', 'tab')
    tab.id = 'tab-make'
    tab.setAttribute('data-step', 'make')
    tab.setAttribute('aria-controls', 'panel-make')
    tab.setAttribute('aria-selected', 'false')
    tab.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg><span>制作</span>'
    var playTab = document.getElementById('tab-play')
    if (playTab) nav.insertBefore(tab, playTab)
    else nav.appendChild(tab)

    var panel = document.createElement('section')
    panel.className = 'panel'
    panel.id = 'panel-make'
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('data-step', 'make')
    panel.setAttribute('aria-labelledby', 'tab-make')
    panel.hidden = true
    panel.innerHTML =
      '<div class="make-kinds" id="make-kinds"></div>' +
      '<div class="block-body" id="make-body"></div>'
    var playPanel = document.getElementById('panel-play')
    if (playPanel) scroll.insertBefore(panel, playPanel)
    else scroll.appendChild(panel)
  }

  function mainKinds() {
    return [
      { id: 'face', label: '脸部' },
      { id: 'motion', label: '动作' },
    ]
  }

  function extraKinds() {
    return [
      { id: 'param', label: '参数' },
      { id: 'expression', label: '表情' },
      { id: 'physics', label: '物理' },
      { id: 'lip', label: '口型' },
      { id: 'deform', label: '变形' },
    ]
  }

  function isExtraKind(id) {
    var list = extraKinds()
    var i
    for (i = 0; i < list.length; i++) {
      if (list[i].id === id) return true
    }
    return false
  }

  function clearFaceEdit() {
    var api = host()
    if (api && api.setFaceEdit) api.setFaceEdit(null)
  }

  function currentFacePoints(state, paramId, value, deformerId) {
    var Deform = window.PocketActor2DDeformEdit
    var fallback = Deform && Deform.identityPoints ? Deform.identityPoints() : [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ]
    var def = state.params && state.params[paramId]
    var kfs = (def && def.keyforms) || []
    var i
    for (i = 0; i < kfs.length; i++) {
      var row = kfs[i]
      if (row.value !== value) continue
      var pts = row.deformers && row.deformers[deformerId] && row.deformers[deformerId].points
      if (pts && pts.length) return Deform.copyPoints(pts)
    }
    return Deform && Deform.copyPoints ? Deform.copyPoints(fallback) : fallback
  }

  function applyFaceEnd(state, end) {
    var api = host()
    var actor = api && api.actor && api.actor()
    if (actor && actor.stopMotion) actor.stopMotion()
    if (actor && actor.setLookAtEnabled) actor.setLookAtEnabled(false)
    var i
    for (i = 0; i < end.params.length; i++) {
      var row = end.params[i]
      if (actor && actor.setParam && row.id) actor.setParam(row.id, row.value)
    }
    var first = end.params[0]
    var part = window.PocketActor2DDeformEdit && window.PocketActor2DDeformEdit.facePart(state)
    if (!api || !api.setFaceEdit || !first || !part) return
    api.setFaceEdit({
      active: true,
      partId: part.id,
      deformerId: end.deformerId,
      writes: end.params,
      points: currentFacePoints(state, first.id, first.value, end.deformerId),
    })
  }

  function faceEnds(state, ids) {
    var lookX = ids.lookX && state.params && state.params[ids.lookX]
    var lookY = ids.lookY && state.params && state.params[ids.lookY]
    var nod = ids.nod && state.params && state.params[ids.nod]
    var ends = [{ id: 'rest', label: '平时', deformerId: ids.deformerId, params: [] }]
    if (lookX) {
      ends[0].params.push({ id: ids.lookX, value: lookX.default != null ? lookX.default : 0 })
      ends.push({
        id: 'lookL',
        label: '看左',
        deformerId: ids.deformerId,
        params: [{ id: ids.lookX, value: lookX.min }],
      })
      ends.push({
        id: 'lookR',
        label: '看右',
        deformerId: ids.deformerId,
        params: [{ id: ids.lookX, value: lookX.max }],
      })
    }
    if (lookY) {
      ends[0].params.push({ id: ids.lookY, value: lookY.default != null ? lookY.default : 0 })
      ends.push({
        id: 'lookUp',
        label: '看上',
        deformerId: ids.deformerId,
        params: [{ id: ids.lookY, value: lookY.max }],
      })
    }
    if (nod) {
      ends[0].params.push({ id: ids.nod, value: 0 })
      ends.push({
        id: 'nod',
        label: '低头',
        deformerId: ids.deformerId,
        params: [{ id: ids.nod, value: 1 }],
      })
    }
    return ends
  }

  function hasDeformerKeyforms(def) {
    var kfs = (def && def.keyforms) || []
    var i
    for (i = 0; i < kfs.length; i++) {
      if (kfs[i] && kfs[i].deformers) return true
    }
    return false
  }

  function lookAdded(state) {
    var Edit = window.PocketActor2DParamEdit
    var id = Edit && Edit.paramByRole(state, 'lookX')
    return !!(id && state.params && hasDeformerKeyforms(state.params[id]))
  }

  function nodAdded(state) {
    return !!(state.params && state.params.nod && hasDeformerKeyforms(state.params.nod))
  }

  function readyFaceIds(state) {
    var Edit = window.PocketActor2DParamEdit
    var Deform = window.PocketActor2DDeformEdit
    if (!Edit || !Deform) return null
    var lookX = Edit.paramByRole(state, 'lookX')
    var lookY = Edit.paramByRole(state, 'lookY')
    var nod = state.params && state.params.nod ? 'nod' : ''
    var did = ''
    var list = Deform.list(state)
    if (list.indexOf('face') >= 0) did = 'face'
    else if (list.length) did = list[0]
    if (!did || (!lookX && !nod)) return null
    return { deformerId: did, lookX: lookX, lookY: lookY, nod: nod }
  }

  function addCapabilityRow(id, name, onClick) {
    var row = document.createElement('div')
    row.className = 'make-add'
    var label = document.createElement('span')
    label.className = 'make-add-name'
    label.textContent = name
    var btn = document.createElement('button')
    btn.type = 'button'
    if (id) btn.id = id
    btn.textContent = '加上'
    btn.setAttribute('aria-label', '加上' + name)
    btn.addEventListener('click', onClick)
    row.appendChild(label)
    row.appendChild(btn)
    return row
  }

  function renderFace(body, state) {
    var Edit = window.PocketActor2DParamEdit
    var Deform = window.PocketActor2DDeformEdit
    if (!Edit || !Deform) return
    var setup = document.createElement('div')
    setup.className = 'make-setup'
    if (!lookAdded(state)) {
      setup.appendChild(addCapabilityRow('btn-face-look', '视线跟随', function () {
        Edit.ensureLookAndNod(state, { look: true })
        selectedFaceEnd = 'lookR'
        refresh()
        renderMake()
      }))
    }
    if (!nodAdded(state)) {
      setup.appendChild(addCapabilityRow('btn-face-nod', '低头', function () {
        Edit.ensureLookAndNod(state, { nod: true })
        selectedFaceEnd = 'nod'
        refresh()
        renderMake()
      }))
    }
    if (setup.childNodes.length) body.appendChild(setup)
    var ids = readyFaceIds(state)
    if (!ids) {
      clearFaceEdit()
      return
    }
    var ends = faceEnds(state, ids)
    var chips = document.createElement('div')
    chips.className = 'make-ends'
    chips.setAttribute('role', 'group')
    chips.setAttribute('aria-label', '看哪边')
    var chosen = null
    ends.forEach(function (end) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = end.label
      if (end.id === selectedFaceEnd) {
        btn.className = 'is-on'
        chosen = end
      }
      btn.addEventListener('click', function () {
        selectedFaceEnd = end.id
        renderMake()
      })
      chips.appendChild(btn)
    })
    body.appendChild(chips)
    if (!chosen) {
      selectedFaceEnd = ends[0].id
      chosen = ends[0]
    }
    applyFaceEnd(state, chosen)
  }

  function renderKinds() {
    var box = document.getElementById('make-kinds')
    if (!box) return
    box.className = 'make-kinds'
    box.innerHTML = ''
    var main = document.createElement('div')
    main.className = 'make-kinds-main'
    main.setAttribute('role', 'tablist')
    main.setAttribute('aria-label', '制作')
    mainKinds().forEach(function (row) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('role', 'tab')
      btn.setAttribute('aria-selected', kind === row.id ? 'true' : 'false')
      btn.textContent = row.label
      btn.className = kind === row.id ? 'is-on' : ''
      btn.addEventListener('click', function () {
        kind = row.id
        moreOpen = false
        renderMake()
      })
      main.appendChild(btn)
    })
    var moreBtn = document.createElement('button')
    moreBtn.type = 'button'
    moreBtn.setAttribute('role', 'tab')
    moreBtn.setAttribute('aria-selected', moreOpen || isExtraKind(kind) ? 'true' : 'false')
    moreBtn.setAttribute('aria-expanded', moreOpen || isExtraKind(kind) ? 'true' : 'false')
    moreBtn.textContent = '更多'
    moreBtn.className = moreOpen || isExtraKind(kind) ? 'is-on' : ''
    moreBtn.addEventListener('click', function () {
      moreOpen = !moreOpen
      if (moreOpen && !isExtraKind(kind)) kind = 'param'
      if (!moreOpen) kind = 'face'
      renderMake()
    })
    main.appendChild(moreBtn)
    box.appendChild(main)
    if (moreOpen || isExtraKind(kind)) {
      var extra = document.createElement('div')
      extra.className = 'make-kinds-extra'
      extra.setAttribute('role', 'tablist')
      extra.setAttribute('aria-label', '更多')
      extraKinds().forEach(function (row) {
        var btn = document.createElement('button')
        btn.type = 'button'
        btn.setAttribute('role', 'tab')
        btn.setAttribute('aria-selected', kind === row.id ? 'true' : 'false')
        btn.textContent = row.label
        btn.className = kind === row.id ? 'is-on' : ''
        btn.addEventListener('click', function () {
          kind = row.id
          moreOpen = true
          renderMake()
        })
        extra.appendChild(btn)
      })
      box.appendChild(extra)
    }
  }

  function field(label, input) {
    var wrap = document.createElement('div')
    var lab = document.createElement('div')
    lab.className = 'field-label'
    lab.textContent = label
    wrap.appendChild(lab)
    wrap.appendChild(input)
    return wrap
  }

  function textInput(value) {
    var el = document.createElement('input')
    el.type = 'text'
    el.value = value || ''
    return el
  }

  function refresh() {
    var api = host()
    if (api && api.refresh) api.refresh()
  }

  function persistSoft() {
    var api = host()
    if (api && api.persist) api.persist()
  }

  function slider(parent, spec, value, onChange) {
    var api = host()
    if (api && api.makeSlider) return api.makeSlider(parent, spec, value, onChange)
    return null
  }

  function snapshot() {
    var api = host()
    return api && api.snapshot ? api.snapshot() : { bones: {}, params: {}, deformers: {} }
  }

  function actorOf() {
    var api = host()
    return api && api.actor ? api.actor() : null
  }

  function pickId(ids, current) {
    if (current && ids.indexOf(current) >= 0) return current
    return ids[0] || ''
  }

  function idButtons(parent, ids, selected, onPick) {
    var list = document.createElement('div')
    list.className = 'obj-list'
    ids.forEach(function (id) {
      var row = document.createElement('button')
      row.type = 'button'
      row.textContent = id
      if (id === selected) row.className = 'is-on'
      row.addEventListener('click', function () {
        onPick(id)
      })
      list.appendChild(row)
    })
    parent.appendChild(list)
  }

  function chipRow(parent, items, selected, onPick) {
    var box = document.createElement('div')
    box.className = 'make-ends'
    items.forEach(function (item) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = item.label
      if (item.id === selected) btn.className = 'is-on'
      btn.addEventListener('click', function () {
        onPick(item.id)
      })
      box.appendChild(btn)
    })
    parent.appendChild(box)
  }

  function pickRow(parent, items, selected, onPick) {
    var box = document.createElement('div')
    box.className = 'bone-pick'
    items.forEach(function (item) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = item.label
      if (item.id === selected) btn.classList.add('is-on')
      btn.addEventListener('click', function () {
        onPick(item.id)
      })
      box.appendChild(btn)
    })
    parent.appendChild(box)
  }

  function labelEl(text) {
    var lab = document.createElement('div')
    lab.className = 'field-label'
    lab.textContent = text
    return lab
  }

  function actionsRow(parent, buttons) {
    var actions = document.createElement('div')
    actions.className = 'actions'
    buttons.forEach(function (btn) {
      if (btn) actions.appendChild(btn)
    })
    parent.appendChild(actions)
  }

  function textButton(label, onClick) {
    var btn = document.createElement('button')
    btn.type = 'button'
    btn.textContent = label
    btn.addEventListener('click', onClick)
    return btn
  }

  function paramValue(actor, def, id) {
    if (actor && actor.getParam) {
      var live = actor.getParam(id)
      if (live != null) return live
    }
    return def && def.default != null ? def.default : 0
  }

  function applyParam(id, value) {
    var actor = actorOf()
    if (actor && actor.setParam) actor.setParam(id, value)
  }

  function renderMotion(body, state) {
    var Motion = window.PocketActor2DMotionEdit
    if (!Motion) return
    var names = Motion.list(state)
    var list = document.createElement('div')
    list.className = 'obj-list'
    if (!selectedMotion || names.indexOf(selectedMotion) < 0) {
      selectedMotion = names[0] || ''
    }
    names.forEach(function (id) {
      var row = document.createElement('button')
      row.type = 'button'
      var def = state.motions[id]
      row.textContent = (def && def.label) || id
      if (id === selectedMotion) row.className = 'is-on'
      row.addEventListener('click', function () {
        selectedMotion = id
        var actor = host() && host().actor && host().actor()
        if (actor && actor.playMotion) actor.playMotion(id)
        renderMake()
      })
      list.appendChild(row)
    })
    body.appendChild(list)
    var idIn = textInput('wave')
    body.appendChild(field('动作名', idIn))
    var add = document.createElement('button')
    add.type = 'button'
    add.textContent = '添加循环动作'
    add.addEventListener('click', function () {
      Motion.add(state, { id: idIn.value || 'wave', duration: 1, loop: true })
      refresh()
      renderMake()
    })
    var cap = document.createElement('button')
    cap.type = 'button'
    cap.textContent = '把当前姿势打进选中动作'
    cap.addEventListener('click', function () {
      var name = selectedMotion || names[0]
      if (!name) return
      var actor = host() && host().actor && host().actor()
      var snap = { bones: {}, params: {} }
      var pose = actor && actor.getPose ? actor.getPose() : null
      if (pose && pose.bones) {
        Object.keys(pose.bones).forEach(function (id) {
          snap.bones[id] = {
            x: pose.bones[id].x,
            y: pose.bones[id].y,
            rotation: pose.bones[id].rotation,
          }
        })
      }
      if (pose && pose.params) snap.params = pose.params
      else if (actor && actor.listParams) {
        actor.listParams().forEach(function (pid) {
          snap.params[pid] = actor.getParam(pid)
        })
      }
      Motion.capturePose(state, name, 0, snap)
      refresh()
    })
    var actions = document.createElement('div')
    actions.className = 'actions'
    actions.appendChild(add)
    actions.appendChild(cap)
    body.appendChild(actions)
  }

  function roleLabel(role) {
    if (role === 'lookX') return '看左右'
    if (role === 'lookY') return '看上下'
    if (role === 'mouth') return '口型'
    return ''
  }

  function applyParamKeyformEdit(state, id, value) {
    var def = state.params && state.params[id]
    var Deform = window.PocketActor2DDeformEdit
    var api = host()
    if (!def || !Deform || !api || !api.setFaceEdit) return
    var part = Deform.facePart(state)
    var did = ''
    var list = Deform.list(state)
    if (list.indexOf('face') >= 0) did = 'face'
    else if (list.length) did = list[0]
    if (!part || !did) return
    api.setFaceEdit({
      active: true,
      partId: part.id,
      deformerId: did,
      writes: [{ id: id, value: value }],
      points: currentFacePoints(state, id, value, did),
    })
    applyParam(id, value)
  }

  function renderParam(body, state) {
    var Edit = window.PocketActor2DParamEdit
    if (!Edit) return
    var names = Edit.list(state)
    selectedParam = pickId(names, selectedParam)
    idButtons(body, names, selectedParam, function (id) {
      selectedParam = id
      selectedKeyform = null
      var def = state.params[id]
      applyParam(id, paramValue(actorOf(), def, id))
      renderMake()
    })
    var idIn = textInput('gazeH')
    body.appendChild(field('参数名', idIn))
    actionsRow(body, [
      textButton('添加参数', function () {
        selectedParam = Edit.add(state, {
          id: idIn.value || 'param',
          min: -1,
          max: 1,
          default: 0,
          role: '',
        })
        selectedKeyform = null
        refresh()
        renderMake()
      }),
    ])
    if (!selectedParam || !state.params[selectedParam]) return
    var id = selectedParam
    var def = state.params[id]
    var actor = actorOf()
    var live = paramValue(actor, def, id)
    var min = def.min != null ? def.min : 0
    var max = def.max != null ? def.max : 1
    if (min === max) {
      min -= 1
      max += 1
    }
    body.appendChild(labelEl('当前'))
    slider(body, { key: 'live', label: id, min: min, max: max, step: (max - min) / 100 }, live, function (v) {
      applyParam(id, v)
    })
    body.appendChild(labelEl('用途'))
    chipRow(
      body,
      [
        { id: '', label: '不指定' },
        { id: 'lookX', label: '看左右' },
        { id: 'lookY', label: '看上下' },
        { id: 'mouth', label: '口型' },
      ],
      def.role || '',
      function (role) {
        Edit.setMeta(state, id, { role: role })
        persistSoft()
        refresh()
        renderMake()
      },
    )
    body.appendChild(labelEl('范围'))
    slider(body, { key: 'min', label: '最小', min: -60, max: 60, step: 1 }, min, function (v) {
      Edit.setMeta(state, id, { min: v })
      persistSoft()
    })
    slider(body, { key: 'max', label: '最大', min: -60, max: 60, step: 1 }, max, function (v) {
      Edit.setMeta(state, id, { max: v })
      persistSoft()
    })
    slider(
      body,
      { key: 'def', label: '默认', min: min, max: max, step: (max - min) / 100 },
      def.default != null ? def.default : 0,
      function (v) {
        Edit.setMeta(state, id, { default: v })
        persistSoft()
      },
    )
    var bind = (def.bind && def.bind[0]) || { bone: '', prop: 'rotation.z', scale: 1 }
    body.appendChild(labelEl('绑到骨头'))
    var boneItems = (state.bones || []).map(function (b) {
      return { id: b.id, label: b.id }
    })
    pickRow(body, boneItems, bind.bone || '', function (boneId) {
      Edit.setMeta(state, id, { bind: [{ bone: boneId, prop: bind.prop || 'rotation.z', scale: bind.scale != null ? bind.scale : 1 }] })
      persistSoft()
      refresh()
      renderMake()
    })
    chipRow(
      body,
      [
        { id: 'x', label: '左右' },
        { id: 'y', label: '上下' },
        { id: 'rotation.z', label: '旋转' },
      ],
      bind.prop || 'rotation.z',
      function (prop) {
        if (!bind.bone) return
        Edit.setMeta(state, id, { bind: [{ bone: bind.bone, prop: prop, scale: bind.scale != null ? bind.scale : 1 }] })
        persistSoft()
        refresh()
        renderMake()
      },
    )
    if (bind.bone) {
      slider(body, { key: 'scale', label: '幅度', min: -2, max: 2, step: 0.05 }, bind.scale != null ? bind.scale : 1, function (v) {
        Edit.setMeta(state, id, { bind: [{ bone: bind.bone, prop: bind.prop || 'rotation.z', scale: v }] })
        persistSoft()
      })
    }
    var kfs = def.keyforms || []
    var kfVals = kfs.map(function (row) {
      return row.value
    })
    if (selectedKeyform == null && kfVals.length) selectedKeyform = kfVals[0]
    if (kfVals.length) {
      body.appendChild(labelEl('记下的形状'))
      chipRow(
        body,
        kfVals.map(function (v) {
          return { id: String(v), label: String(v) }
        }),
        selectedKeyform != null ? String(selectedKeyform) : '',
        function (raw) {
          selectedKeyform = Number(raw)
          applyParamKeyformEdit(state, id, selectedKeyform)
          renderMake()
        },
      )
    }
    actionsRow(body, [
      textButton('记下当前形状', function () {
        var snap = snapshot()
        var now = paramValue(actorOf(), def, id)
        var Deform = window.PocketActor2DDeformEdit
        var did = Deform && Deform.list(state).indexOf('face') >= 0 ? 'face' : Deform && Deform.list(state)[0]
        if (did && (!snap.deformers || !snap.deformers[did])) {
          snap.deformers = snap.deformers || {}
          snap.deformers[did] = { points: currentFacePoints(state, id, now, did) }
        }
        Edit.captureKeyform(state, id, now, snap)
        selectedKeyform = now
        persistSoft()
        applyParamKeyformEdit(state, id, now)
        renderMake()
      }),
      kfVals.length
        ? textButton('删掉这端', function () {
            if (selectedKeyform == null) return
            Edit.removeKeyform(state, id, selectedKeyform)
            selectedKeyform = null
            persistSoft()
            renderMake()
          })
        : null,
      textButton('删除参数', function () {
        Edit.remove(state, id)
        selectedParam = ''
        selectedKeyform = null
        refresh()
        renderMake()
      }),
    ])
  }

  function renderExpression(body, state) {
    var Edit = window.PocketActor2DExpressionEdit
    if (!Edit) return
    var names = Edit.list(state)
    selectedExpr = pickId(names, selectedExpr)
    idButtons(body, names, selectedExpr, function (id) {
      selectedExpr = id
      var actor = actorOf()
      if (actor && actor.setExpression) actor.setExpression(id)
      renderMake()
    })
    var idIn = textInput('grin')
    body.appendChild(field('表情名', idIn))
    actionsRow(body, [
      textButton('添加表情', function () {
        var params = snapshot().params || {}
        selectedExpr = Edit.add(state, { id: idIn.value || 'grin', params: params })
        refresh()
        var actor = actorOf()
        if (actor && actor.setExpression) actor.setExpression(selectedExpr)
        renderMake()
      }),
    ])
    if (!selectedExpr) return
    var ex = Edit.get(state, selectedExpr)
    if (!ex) return
    var actor = actorOf()
    if (actor && actor.setExpression) actor.setExpression(selectedExpr)
    slider(body, { key: 'fade', label: '淡入', min: 0, max: 1, step: 0.05 }, ex.fade != null ? ex.fade : 0.15, function (v) {
      Edit.setFade(state, selectedExpr, v)
      persistSoft()
    })
    var paramIds = window.PocketActor2DParamEdit ? window.PocketActor2DParamEdit.list(state) : Object.keys(state.params || {})
    if (paramIds.length) {
      body.appendChild(labelEl('各参数目标'))
      paramIds.forEach(function (pid) {
        var pdef = state.params[pid]
        var pmin = pdef && pdef.min != null ? pdef.min : 0
        var pmax = pdef && pdef.max != null ? pdef.max : 1
        var cur = ex.params && ex.params[pid] != null ? ex.params[pid] : pdef && pdef.default != null ? pdef.default : 0
        slider(body, { key: 'ex-' + pid, label: pid + (roleLabel(pdef && pdef.role) ? ' · ' + roleLabel(pdef.role) : ''), min: pmin, max: pmax, step: (pmax - pmin) / 100 || 0.01 }, cur, function (v) {
          var next = Object.assign({}, ex.params)
          next[pid] = v
          Edit.setParams(state, selectedExpr, next)
          persistSoft()
          var live = actorOf()
          if (live && live.setExpression) live.setExpression(selectedExpr)
        })
      })
    }
    actionsRow(body, [
      textButton('记下当前参数', function () {
        Edit.capture(state, selectedExpr, snapshot().params || {})
        persistSoft()
        renderMake()
      }),
      textButton('删除表情', function () {
        Edit.remove(state, selectedExpr)
        selectedExpr = ''
        refresh()
        renderMake()
      }),
    ])
  }

  function renderPhysics(body, state) {
    var Edit = window.PocketActor2DPhysicsEdit
    if (!Edit) return
    var names = Edit.list(state)
    selectedPhys = pickId(names, selectedPhys)
    idButtons(body, names, selectedPhys, function (id) {
      selectedPhys = id
      renderMake()
    })
    actionsRow(body, [
      textButton('添加物理组', function () {
        selectedPhys = Edit.addGroup(state, { id: 'chain' })
        persistSoft()
        renderMake()
      }),
    ])
    if (!selectedPhys) return
    var group = Edit.get(state, selectedPhys)
    if (!group) return
    var paramIds = window.PocketActor2DParamEdit ? window.PocketActor2DParamEdit.list(state) : Object.keys(state.params || {})
    var boneIds = (state.bones || []).map(function (b) {
      return b.id
    })
    var input = group.input || {}
    if (input.bone) physInputKind = 'bone'
    else if (input.param) physInputKind = 'param'
    body.appendChild(labelEl('输入'))
    chipRow(
      body,
      [
        { id: 'param', label: '参数' },
        { id: 'bone', label: '骨头' },
      ],
      physInputKind,
      function (kindId) {
        physInputKind = kindId
        renderMake()
      },
    )
    if (physInputKind === 'param') {
      pickRow(
        body,
        paramIds.map(function (id) {
          return { id: id, label: id }
        }),
        input.param || '',
        function (pid) {
          Edit.setGroup(state, selectedPhys, { input: { param: pid } })
          persistSoft()
          refresh()
          renderMake()
        },
      )
    } else {
      pickRow(
        body,
        boneIds.map(function (id) {
          return { id: id, label: id }
        }),
        input.bone || '',
        function (bid) {
          Edit.setGroup(state, selectedPhys, { input: { bone: bid, prop: input.prop || 'rotation' } })
          persistSoft()
          refresh()
          renderMake()
        },
      )
      if (input.bone) {
        chipRow(
          body,
          [
            { id: 'x', label: '左右' },
            { id: 'y', label: '上下' },
            { id: 'rotation', label: '旋转' },
          ],
          input.prop || 'rotation',
          function (prop) {
            Edit.setGroup(state, selectedPhys, { input: { bone: input.bone, prop: prop } })
            persistSoft()
            refresh()
            renderMake()
          },
        )
      }
    }
    var output = group.output || {}
    if (output.param) physOutputKind = 'param'
    else physOutputKind = 'bone'
    body.appendChild(labelEl('输出'))
    chipRow(
      body,
      [
        { id: 'bone', label: '骨头' },
        { id: 'param', label: '参数' },
      ],
      physOutputKind,
      function (kindId) {
        physOutputKind = kindId
        renderMake()
      },
    )
    if (physOutputKind === 'bone') {
      pickRow(
        body,
        boneIds.map(function (id) {
          return { id: id, label: id }
        }),
        output.bone || '',
        function (bid) {
          Edit.setGroup(state, selectedPhys, { output: { bone: bid, prop: output.prop || 'rotation' } })
          persistSoft()
          refresh()
          renderMake()
        },
      )
      if (output.bone) {
        chipRow(
          body,
          [
            { id: 'x', label: '左右' },
            { id: 'y', label: '上下' },
            { id: 'rotation', label: '旋转' },
          ],
          output.prop || 'rotation',
          function (prop) {
            Edit.setGroup(state, selectedPhys, { output: { bone: output.bone, prop: prop } })
            persistSoft()
            refresh()
            renderMake()
          },
        )
      }
    } else {
      pickRow(
        body,
        paramIds.map(function (id) {
          return { id: id, label: id }
        }),
        output.param || '',
        function (pid) {
          Edit.setGroup(state, selectedPhys, { output: { param: pid } })
          persistSoft()
          refresh()
          renderMake()
        },
      )
    }
    var nodes = group.nodes || []
    nodes.forEach(function (node, index) {
      body.appendChild(labelEl('第' + (index + 1) + '节'))
      slider(body, { key: 'stiff' + index, label: '刚度', min: 0, max: 24, step: 0.5 }, node.stiffness != null ? node.stiffness : 8, function (v) {
        Edit.setNode(state, selectedPhys, index, { stiffness: v })
        persistSoft()
      })
      slider(body, { key: 'len' + index, label: '长度', min: 0, max: 40, step: 1 }, node.length != null ? node.length : 0, function (v) {
        Edit.setNode(state, selectedPhys, index, { length: v })
        persistSoft()
      })
      slider(body, { key: 'damp' + index, label: '阻尼', min: 0, max: 2, step: 0.05 }, node.damping != null ? node.damping : 0.4, function (v) {
        Edit.setNode(state, selectedPhys, index, { damping: v })
        persistSoft()
      })
      slider(body, { key: 'mass' + index, label: '质量', min: 0.2, max: 8, step: 0.1 }, node.mass != null ? node.mass : 1, function (v) {
        Edit.setNode(state, selectedPhys, index, { mass: v })
        persistSoft()
      })
    })
    actionsRow(body, [
      textButton('加一节', function () {
        Edit.addNode(state, selectedPhys, {})
        persistSoft()
        renderMake()
      }),
      input.param
        ? textButton('晃一下', function () {
            var pdef = state.params && state.params[input.param]
            var hi = pdef && pdef.max != null ? pdef.max : 1
            applyParam(input.param, hi)
          })
        : null,
      textButton('删除这组', function () {
        Edit.removeGroup(state, selectedPhys)
        selectedPhys = ''
        refresh()
        renderMake()
      }),
    ])
  }

  function renderLip(body, state) {
    var Edit = window.PocketActor2DLipEdit
    var Param = window.PocketActor2DParamEdit
    if (!Edit) return
    var mouthId = Param ? Param.paramByRole(state, 'mouth') : ''
    if (!mouthId) {
      var setup = document.createElement('div')
      setup.className = 'make-setup'
      setup.appendChild(
        addCapabilityRow('btn-lip-mouth', '口型', function () {
          if (Param && Param.ensureMouth) Param.ensureMouth(state)
          refresh()
          renderMake()
        }),
      )
      body.appendChild(setup)
    }
    var names = Edit.list(state)
    selectedLip = pickId(names, selectedLip)
    idButtons(body, names, selectedLip, function (id) {
      selectedLip = id
      var actor = actorOf()
      if (actor && actor.setViseme) actor.setViseme(id)
      renderMake()
    })
    var idIn = textInput('phonemeAh')
    body.appendChild(field('口型名', idIn))
    actionsRow(body, [
      textButton('添加口型', function () {
        var params = snapshot().params || {}
        if (mouthId && (params[mouthId] == null || params[mouthId] === 0)) {
          var pdef = state.params[mouthId]
          var open = pdef && pdef.max != null ? pdef.max * 0.8 : 0.8
          params[mouthId] = open
        }
        selectedLip = Edit.setViseme(state, idIn.value || 'phonemeAh', params)
        persistSoft()
        var actor = actorOf()
        if (actor && actor.setViseme) actor.setViseme(selectedLip)
        renderMake()
      }),
    ])
    if (!selectedLip) return
    var row = Edit.get(state, selectedLip) || {}
    var actor = actorOf()
    if (actor && actor.setViseme) actor.setViseme(selectedLip)
    var paramIds = Param ? Param.list(state) : Object.keys(state.params || {})
    if (paramIds.length) {
      body.appendChild(labelEl('各参数目标'))
      paramIds.forEach(function (pid) {
        var pdef = state.params[pid]
        var pmin = pdef && pdef.min != null ? pdef.min : 0
        var pmax = pdef && pdef.max != null ? pdef.max : 1
        var cur = row[pid] != null ? row[pid] : 0
        slider(body, { key: 'lip-' + pid, label: pid + (roleLabel(pdef && pdef.role) ? ' · ' + roleLabel(pdef.role) : ''), min: pmin, max: pmax, step: (pmax - pmin) / 100 || 0.01 }, cur, function (v) {
          Edit.setVisemeParam(state, selectedLip, pid, v)
          persistSoft()
          var live = actorOf()
          if (live && live.setViseme) live.setViseme(selectedLip)
        })
      })
    }
    actionsRow(body, [
      textButton('记下当前', function () {
        Edit.setViseme(state, selectedLip, snapshot().params || {})
        persistSoft()
        renderMake()
      }),
      textButton('删除口型', function () {
        Edit.removeViseme(state, selectedLip)
        selectedLip = ''
        persistSoft()
        renderMake()
      }),
    ])
  }

  function applyDeformEdit(state, id) {
    var Edit = window.PocketActor2DDeformEdit
    var api = host()
    var d = Edit && Edit.get(state, id)
    if (!d || !api || !api.setFaceEdit) return
    var targets = d.targets || []
    var partId = targets[0] || (Edit.facePart(state) && Edit.facePart(state).id)
    if (!partId) return
    api.setFaceEdit({
      active: true,
      partId: partId,
      deformerId: id,
      writes: [],
      persistDeformer: true,
      points: Edit.copyPoints(d.points || Edit.identityPoints()),
    })
  }

  function renderDeform(body, state) {
    var Edit = window.PocketActor2DDeformEdit
    if (!Edit) return
    var names = Edit.list(state)
    selectedDeform = pickId(names, selectedDeform)
    idButtons(body, names, selectedDeform, function (id) {
      selectedDeform = id
      applyDeformEdit(state, id)
      renderMake()
    })
    actionsRow(body, [
      textButton('添加变形器', function () {
        var existing = Edit.list(state)
        if (!existing.length) {
          selectedDeform = Edit.ensureFaceWarp(state)
        } else {
          var part = Edit.facePart(state)
          var partId = part && part.id
          selectedDeform = Edit.addDeformer(state, {
            id: 'warp',
            type: 'warp',
            cols: 1,
            rows: 1,
            points: Edit.identityPoints(),
            targets: partId ? [partId] : [],
          })
        }
        refresh()
        applyDeformEdit(state, selectedDeform)
        renderMake()
      }),
    ])
    if (!selectedDeform) return
    var d = Edit.get(state, selectedDeform)
    if (!d) return
    applyDeformEdit(state, selectedDeform)
    body.appendChild(labelEl('类型'))
    chipRow(
      body,
      [
        { id: 'warp', label: '网格' },
        { id: 'rotate', label: '旋转' },
      ],
      d.type || 'warp',
      function (type) {
        Edit.setType(state, selectedDeform, type)
        persistSoft()
        refresh()
        renderMake()
      },
    )
    body.appendChild(labelEl('作用图层'))
    var parts = state.parts || []
    pickRow(
      body,
      parts.map(function (p) {
        return { id: p.id, label: p.id }
      }),
      (d.targets && d.targets[0]) || '',
      function (partId) {
        Edit.setTargets(state, selectedDeform, [partId])
        persistSoft()
        refresh()
        applyDeformEdit(state, selectedDeform)
        renderMake()
      },
    )
    var clipPartId = (d.targets && d.targets[0]) || (Edit.facePart(state) && Edit.facePart(state).id) || ''
    var currentPart = null
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].id === clipPartId) currentPart = parts[i]
    }
    if (currentPart) {
      body.appendChild(labelEl('这层遮罩'))
      var maskItems = [{ id: '', label: '不指定' }].concat(
        parts
          .filter(function (p) {
            return p.id !== currentPart.id
          })
          .map(function (p) {
            return { id: p.id, label: p.id }
          }),
      )
      pickRow(body, maskItems, (currentPart.clip && currentPart.clip.mask) || '', function (maskId) {
        Edit.setClip(state, currentPart.id, maskId)
        persistSoft()
        refresh()
        renderMake()
      })
    }
    actionsRow(body, [
      textButton('删除变形器', function () {
        Edit.removeDeformer(state, selectedDeform)
        selectedDeform = ''
        clearFaceEdit()
        refresh()
        renderMake()
      }),
    ])
  }

  function renderMake() {
    ensureChrome()
    renderKinds()
    var body = document.getElementById('make-body')
    var api = host()
    if (!body || !api) return
    var state = api.getState()
    body.innerHTML = ''
    if (kind === 'face') renderFace(body, state)
    else if (kind === 'motion') renderMotion(body, state)
    else if (kind === 'param') renderParam(body, state)
    else if (kind === 'expression') renderExpression(body, state)
    else if (kind === 'physics') renderPhysics(body, state)
    else if (kind === 'lip') renderLip(body, state)
    else renderDeform(body, state)
    if (kind === 'deform') return
    if (kind === 'param' && selectedParam && selectedKeyform != null) {
      applyParamKeyformEdit(state, selectedParam, selectedKeyform)
      return
    }
    if (kind !== 'face') clearFaceEdit()
  }

  function boot() {
    ensureChrome()
    var api = host()
    if (api) api.renderMake = renderMake
    var nav = document.querySelector('.steps')
    if (nav) {
      nav.addEventListener('click', function (ev) {
        var btn = ev.target.closest('[data-step="make"]')
        if (btn) setTimeout(renderMake, 0)
      })
    }
    if (api && api.layoutTip) api.layoutTip()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
