import{r as e}from"./officialConnectionIds-CB1aBB7U.js";import{i as t}from"./planFiles-CYtDS0hp.js";var n=`{"version":1,"collections":{"records":{"fields":{"title":{"type":"string"},"detail":{"type":"string"},"amount":{"type":"number"},"done":{"type":"boolean"},"createdAt":{"type":"number"}}}}}`,r=JSON.stringify({version:1,collections:{records:{fields:{...JSON.parse(n).collections.records.fields,extra:{type:`json`},attachments:{type:`json`}}},sz_tables:{fields:{table:{type:`string`,required:!0},extra:{type:`json`},createdAt:{type:`number`},attachments:{type:`json`}}},sz_state:{fields:{value:{type:`json`}}},sz_files:{fields:{name:{type:`string`},mime:{type:`string`},size:{type:`number`},createdAt:{type:`number`},pinned:{type:`boolean`},chunks:{type:`json`}}},sz_parts:{fields:{blob:{type:`blobRef`,required:!0},hash:{type:`string`}}}}}),i=s(!1),a=s(!0),o=s(!0,!0);function s(e,t=!1){return`;(function installAppRecordsV2() {
  const id = () => crypto.getRandomValues(new Uint32Array(4)).join('-')
  const call = (op, params) => window.sepzok.store.recordsV2({ ...params, op })
  function snapshot(value) {
    if (typeof structuredClone === 'function') return structuredClone(value)
    if (value instanceof Blob || !value || typeof value !== 'object') return value
    if (Array.isArray(value)) return value.map(snapshot)
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, snapshot(v)]))
  }
  ${e?`// Queue relative edits across all handles of the same table. A failed write
  // rejects its own caller. The next edit reads the actual stored revision.
  const mutations = new Map()
  function enqueue(table, key, run) {
    const token = JSON.stringify([table, key])
    const previous = mutations.get(token)
    const task = previous ? previous.then(run, run) : run()
    mutations.set(token, task)
    return task.finally(() => {
      if (mutations.get(token) === task) mutations.delete(token)
    })
  }
  `:``}${t?`// One observer per control, even across retries. Identical retyping is a new draft.
  const edits = new WeakMap()
  function capture(input) {
    if (!edits.has(input)) {
      edits.set(input, 0)
      input.addEventListener('input', () => edits.set(input, edits.get(input) + 1))
    }
    return { input, value: input.value, edit: edits.get(input) }
  }
  `:``}function table(name) {
    const page = (options = {}) => call('page', { table: name, options })
    async function list(options = {}) {
      if (options.limit != null) return (await page(options)).records
      const result = []
      const offset = options.offset ?? 0
      for (;;) {
        const next = await page({ ...options, offset: offset + result.length, limit: 100 })
        result.push(...next.records)
        if (!next.records.length || offset + result.length >= next.total) return result
      }
    }
    function prepareAdd(fields${t?`, inputs`:``}) {
      const params = { table: name, values: snapshot({ createdAt: Date.now(), ...fields }), operationId: id() }
      let pending
      ${t?`// Optional text/number fields belong to one draft. Clear all or none.
      const draft = Array.isArray(inputs) ? inputs.map(capture) : []
      const unchanged = () => draft.every(({ input, value, edit }) =>
        input.value === value && edits.get(input) === edit)
      const save = () => pending ??= call('add', params).then(row => {
        if (unchanged()) for (const { input } of draft) input.value = ''
        return row
      }, error => { pending = undefined; throw error })
      save.unchanged = unchanged
      return save`:`return () => pending ??= call('add', params).catch(error => { pending = undefined; throw error })`}
    }
    const identity = item => ({ table: name, id: item.id, revision: item.revision })
    return Object.freeze({
      list, page, prepareAdd, add: ${t?`(fields, inputs) => prepareAdd(fields, inputs)()`:`fields => prepareAdd(fields)()`},
      ${e?`mutate: async (key, change) => {
        if (typeof key !== 'string' || !key || typeof change !== 'function') throw new TypeError('Use mutate(id, row => patch)')
        return enqueue(name, key, async () => {
          const current = await call('get', { table: name, id: key })
          if (!current) throw new Error('Record no longer exists')
          const target = identity(current)
          const patch = change(current)
          if (patch === null) return current
          if (patch && typeof patch.then === 'function') {
            // Observe a rejected async callback too, without holding the queue on it.
            void Promise.resolve(patch).catch(() => {})
            throw new TypeError('Return a synchronous field patch or null to skip')
          }
          if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
            throw new TypeError('Return a synchronous field patch or null to skip')
          }
          return call('update', { ...target, values: patch })
        })
      },
      `:``}get: id => call('get', { table: name, id }),
      update: (item, values) => call('update', { ...identity(item), values }),
      remove: item => call('remove', identity(item)),
      sum: (field, options = {}) => call('sum', { table: name, field, options }),
      count: (options = {}) => call('count', { table: name, options })
    })
  }
  function state(space) {
    return Object.freeze({
      get: (key, fallback) => call('value', { space, key }).then(r => r.found ? r.value : fallback),
      ${e?`...(space === 'drafts' ? {
        // Send immediately, including the last keystroke. The host can combine
        // adjacent pending text snapshots. Only the newest one reports true.
        save: (key, value) => call('set', { space, key, value, coalesce: true })
      } : {}),
      `:``}set: (key, value) => call('set', { space, key, value }),
      remove: key => call('forget', { space, key })
    })
  }
  function pick(options = {}) {
    return new Promise(resolve => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = options.accept || ({ image:'image/*', audio:'audio/*', video:'video/*' })[options.type] || ''
      input.multiple = !!options.multiple
      function finish() {
        window.removeEventListener('focus', focused)
        const files = Array.from(input.files || [])
        resolve(input.multiple ? files : files[0] || null)
      }
      function focused() { setTimeout(finish, 350) }
      input.onchange = input.oncancel = finish
      window.addEventListener('focus', focused)
      input.click()
    })
  }
  const fileId = file => typeof file === 'string' ? file : file.id
  const blob = file => file instanceof Blob ? Promise.resolve(file) : call('fileRead', { id: fileId(file) })
  const urls = new Set()
  const release = url => { if (urls.delete(url)) URL.revokeObjectURL(url) }
  window.addEventListener('pagehide', event => { if (!event.persisted) urls.forEach(release) })
  const files = Object.freeze({
    pick, blob, release,
    list: () => call('fileList'),
    save: (file, name) => call('fileSave', { file, name, operationId: id() }),
    rename: (file, name) => call('fileRename', { id: fileId(file), name, revision: file.revision }),
    remove: file => call('fileRemove', { id: fileId(file), revision: file.revision }),
    async url(file) { const url = URL.createObjectURL(await blob(file)); urls.add(url); return url },
    async export(file) {
      const data = await blob(file)
      return window.sepzok['files'].save({ name: file.name, mimeType: data.type, blob: data })
    }
  })
  const cache = new Map()
  const api = Object.freeze({
    ...table('records'), table, files, version: 2,
    state: state('state'), settings: state('settings'), drafts: state('drafts'),
    cache: Object.freeze({
      get: (key, fallback) => cache.has(key) ? cache.get(key) : fallback,
      set: (key, value) => { cache.set(key, value) },
      remove: key => cache.delete(key), clear: () => cache.clear()
    })
  })
  window.records = window.appRecords = api
})()`}var c=`sepzok-draw.doc:`,ee=[],l=`application/vnd.sepzok-draw+json`,u=[],d=`application/vnd.sepzok-voxel`,te=[],ne=`sepzok.voxel.world:`,re=`world.pvox`,ie=`voxel.json`,f=`__settings-voxel__`,p=[d,...te];function m(e,t=``){let n=e.trim().toLowerCase(),r=t.trim().toLowerCase().split(`;`,1)[0];return n.endsWith(`.pvox`)||p.includes(r)}function h(t){return!!t?.requestedCapabilities?.some(t=>e(t.connectionId)===`sepzok-voxel`&&Array.isArray(t.capabilities)&&t.capabilities.includes(`world`))}function g(e){return!!(e?.files?.[`voxel.json`]||e?.files?.[`world.pvox`])}function _(e){let t=e?.files;return t?Object.keys(t).some(e=>e!==`voxel.json`&&e!==`world.pvox`&&/\.(html|css|js)$/i.test(e)):!1}function v(e){return!!(e?.packageKey?.startsWith(`sepzok.voxel.world:`)||e?.files?.[`voxel.json`]||e?.files?.[`world.pvox`]||h(e))}function ae(e,t){return`${ne}${(e.trim()||`world`).replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g,`-`).replace(/^-+|-+$/g,``).slice(0,48)||`world`}:${t}`}var y={coding:`official.coding`,app:`official.app`,standalone:`official.standalone`,suite:`official.suite`,skin:`official.skin`,scene:`official.scene`,play:`official.play`,p3d:`official.p3d`,draw:`official.draw`,voxel:`official.voxel`},oe=`official.minicpm`,b=`official.minicpm2b`;function x(e){return e===`official.minicpm`?y.standalone:e===`official.minicpm2b`?y.suite:e===`official.page`?y.app:e}var S=new Map;function C(e,t){let n=x(e),r=S.get(n);if(r&&r!==t)throw Error(`harness pack host plugin conflict for ${n}`);S.set(n,t)}function w(e){return S.get(x(e))}var T=[`coding`,`app`,`skin`,`scene`,`play`,`p3d`,`draw`,`voxel`],E=[y.coding,y.app],D=[`coding`,`app`];function O(e){let t=x(e);return E.includes(t)}var k={coding:y.coding,app:y.app,skin:y.skin,scene:y.scene,play:y.play,p3d:y.p3d,draw:y.draw,voxel:y.voxel},A=new Set([`light-app`,`project`]),j=8e3,M=[`list_files`,`read_file`,`write_file`,`edit_file`,`set_meta`,`check_preview`,`ask_user`,`finish`],N=[`list_files`,`read_file`,`grep_file`,`write_file`,`edit_file`,`delete_file`,`rename_file`,`run_command`,`show_diff`,`fetch_web_page`,`search_harness_rules`,`read_harness_rule`,`ask_user`,`finish`];function P(e){return e===y.standalone||e===`official.minicpm`}function F(e){return e===y.suite||e===`official.minicpm2b`}function I(e){return P(e)||F(e)}function L(e){return I(e)}function R(e){return F(e)}function z(e){let t=x(e);return t===y.coding||t===y.app||t===y.standalone||t===y.suite||t===y.skin||t===y.scene||t===y.play||t===y.p3d||t===y.draw||t===y.voxel}function B(e){return e.workspace===`skin`||e.domain===`skin`?`skin`:e.workspace===`scene`||e.domain===`scene`?`scene`:`app`}function V(e){return e.systemPrompt.length>1800||e.tools.includes(`run_tests`)||e.tools.includes(`search_harness_rules`)?!1:e.tools.every(e=>M.includes(e))}function H(e){let t=Object.entries(y).find(([,t])=>t===e);if(!t)return;let[n]=t;return`harness-pack-${n}`}function U(e){let t=x(e);return w(t)||H(t)||`harness-pack:${t}`}var W=`还是空白起始世界。overlay 须 current() 后 setRegion/placeStamp/fill 自己改地形，再 lookAt 对准；或写入 world.pvox。不要只留 HUD 盖在空白世界上。`,G=`This is still the empty starter world. Overlay must current() then setRegion/placeStamp/fill the terrain and lookAt it, or write world.pvox. Do not ship a HUD on the empty starter world.`;function K(e){return e.replace(/\/\*[\s\S]*?\*\//g,` `).replace(/(^|[^:'"])\/\/[^\n]*/g,`$1`)}function se(e){let t=K(e);return/sepzok\.voxel\.(?:current|open)\s*\(/.test(t)&&/\.(?:setRegion|placeStamp|fill|carve|generateRegion)\s*\(/.test(t)&&/\.lookAt\s*\(/.test(t)}function q(e){if(!e)return!1;let t=[];for(let[n,r]of Object.entries(e))/\.(html|js)$/i.test(n)&&typeof r==`string`&&(ce(n,r)||t.push(r));return se(t.join(`
`))}function ce(e,t){let n=t||``;return e===`index.html`?!n.trim()||n.includes(`data-pocket-empty-starter`)||/<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i.test(n):e===`main.js`?!n.trim()||n.includes(`console.log('Sepzok app ready'`)||n.includes(`console.log('Sepzok app ready'`):!1}function le(e){return e.harnessPackId===y.voxel||v({files:e.files||void 0,requestedCapabilities:e.requestedCapabilities})}function J(e,t,n,r=`zh-CN`){let i=e||{};return!le({files:i,harnessPackId:t,requestedCapabilities:n})||typeof i[`world.pvox`]==`string`||q(i)?null:r===`en`?G:W}var ue=/href\s*=\s*["']?(?:\.\.\/|\.\/)?styles\.css\b/i,de=/src\s*=\s*["']?(?:\.\.\/|\.\/)?main\.js\b/i;function fe(e){return ue.test(e)}function pe(e){return de.test(e)}var me=`data-pocket-empty-starter`,he=`:root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}`,ge=new Set([`index.html`,`styles.css`,`main.js`]),_e=new Set([`index.html`,`index.md`,`page.data.json`,`page.theme.json`]),ve=/<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i;function ye(e){return ge.has(e)||e.startsWith(`shared/`)||t(e)}function Y(e){return ve.test(e)}function X(e,t){let n=t||``;return e===`index.html`?!n.trim()||n.includes(`data-pocket-empty-starter`)||Y(n):e===`main.js`?!n.trim()||n.includes(`console.log('Sepzok app ready'`)||n.includes(`console.log('Sepzok app ready'`):e===`styles.css`?!n.trim()||n.trim()===`:root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}`:!1}function be(e,t=`zh-CN`){return t===`en`?`${e} is still the blank starter. Use write_file to write the full file (unread overwrite is allowed on starter). Do not edit_file the stub.`:`${e} 仍是空白起始文件。请用 write_file 写出完整内容（起始文件可不经 read 覆盖）。不要用 edit_file 改桩代码。`}function xe(e,t,n){return X(t,n)}function Z(e,t,n){if(!e)return null;let r=e[`index.html`];if(typeof r!=`string`)return null;let i=typeof e[`styles.css`]==`string`?e[`styles.css`]:``,a=typeof e[`main.js`]==`string`?e[`main.js`]:``,o=fe(r)&&X(`styles.css`,i),s=pe(r)&&X(`main.js`,a);return!o&&!s?null:n===`finish`?t===`en`?`The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview → finish.`:`页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview → finish。`:t===`en`?`The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview.`:`页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview。`}function Se(e,t=`zh-CN`,n){return J(e,n?.harnessPackId,n?.requestedCapabilities,t)||(n?.harnessPackId===y.voxel||v({files:e||void 0,requestedCapabilities:n?.requestedCapabilities})?null:$(e)?t===`en`?`This is still the blank starter page. write_file index.html / styles.css / main.js with a usable page first, then check_preview.`:`还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js，做成能用的页面后再 check_preview。`:Z(e,t,`preview`))}function Ce(e,t,n=`zh-CN`,r){let i=$(e),a=L(t);return i&&(a||r)?R(t)?n===`en`?`This is still the blank starter page. Write a usable page first (write_file or paste complete fenced index.html / styles.css / main.js), then check_preview → finish.`:`还是空白起始页。请先写出能用的页面（write_file 或围栏贴齐 index.html / styles.css / main.js）再 check_preview → finish。`:n===`en`?`This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish.`:`还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。`:a?Z(e,n,`finish`):null}function we(e,t,n,r=`zh-CN`){return J(e,t,n,r)}function Q(e){let t=[];[`;(function installAppRecordsV1() {
  // Rows: title/detail strings, amount number, done boolean, createdAt milliseconds.
  // list() returns newest first. Keep the original row for update/remove.
  function store() { return window.sepzok.store }
  function row(record, revision) { return { ...record, revision } }
  async function list() {
    const rows = []
    for (;;) {
      const page = await store().search({ model: 'records', offset: rows.length, limit: 50 })
      page.records.forEach((record, i) => rows.push(row(record, page.revisions[i])))
      if (rows.length >= page.total || !page.records.length) break
    }
    return rows.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
  }
  // Keep this function for retries of one submission. New input gets a new function.
  function prepareAdd(fields) {
    const operationId = crypto.getRandomValues(new Uint32Array(4)).join('-')
    const values = { createdAt: Date.now(), ...fields }
    let result
    return async function submit() {
      if (!result) result = await store().create({ model: 'records', values, operationId })
      return row(result.record, result.revision)
    }
  }
  async function update(item, values) {
    const result = await store().write({ model: 'records', id: item.id, ifRevision: item.revision, values })
    return row(result.record, result.revision)
  }
  function remove(item) {
    return store().unlink({ model: 'records', id: item.id, ifRevision: item.revision })
  }
  window.appRecords = Object.freeze({ list, prepareAdd, add: fields => prepareAdd(fields)(), update, remove })
})()`,i,a,o].includes(e[`shared/records.js`]??``)&&(delete e[`shared/records.js`],t.push(`shared/records.js`));for(let n of[`index.html`,`styles.css`,`main.js`]){let r=e[n];typeof r==`string`&&X(n,r)&&(delete e[n],t.push(n))}return t}function Te(e){let t={...e};return Q(t),t}function $(e){if(!e)return!1;let n=Object.keys(e);if(n.length===0)return!1;let r=e[`index.html`];if(typeof r!=`string`)return n.every(e=>t(e)||e.startsWith(`shared/`));if(r.includes(`data-pocket-empty-starter`)&&typeof e[`page.theme.json`]==`string`&&(typeof e[`index.md`]==`string`||typeof e[`page.data.json`]==`string`))return n.every(e=>_e.has(e)||e.startsWith(`shared/`)||t(e));if(!Y(r))return!1;if(r.includes(`data-pocket-empty-starter`))return!0;let i=e[`main.js`];return typeof i!=`string`||!(i.includes(`console.log('Sepzok app ready'`)||i.includes(`console.log('Sepzok app ready'`))?!1:n.every(ye)}function Ee(e,t){return Object.keys(e||{}).length===0?!0:!t||Object.keys(t).length===0?!1:$(e)&&!$(t)}function De(e){return e.nativeIsolatePreview?e.appFiles:e.previewMap}function Oe(e){return e.skinMode?!1:$(e.files)?!0:!!e.holdCreateCover}function ke(e){return e.busy?e.filesAreStarter||e.coverAlreadyShowing:!1}export{i as $,I as A,re as B,D as C,z as D,L as E,C as F,v as G,ie as H,oe as I,u as J,_ as K,b as L,F as M,U as N,O,B as P,a as Q,y as R,k as S,R as T,g as U,f as V,m as W,ee as X,l as Y,c as Z,q as _,be as a,N as b,De as c,X as d,o as et,ke as f,W as g,we as h,Q as i,P as j,V as k,Te as l,Oe as m,he as n,n as nt,Ce as o,Ee as p,ae as q,xe as r,Se as s,me as t,r as tt,$ as u,J as v,T as w,A as x,j as y,x as z};