import"./schema-qR0VQSEz.js";import{r as e}from"./officialConnectionIds-CB1aBB7U.js";import{c as t,s as n}from"./engIdLeftovers-uzNxbd88.js";import{i as r}from"./planFiles-CYtDS0hp.js";var i=s(!1),a=s(!0),o=s(!0,!0);function s(e,t=!1){return`;(function installAppRecordsV2() {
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
})()`}var ee=`sepzok.voxel.world:`,c=`world.pvox`,l=`voxel.json`,u=`__settings-voxel__`,d=[t,...n];function f(e,t=``){let n=e.trim().toLowerCase(),r=t.trim().toLowerCase().split(`;`,1)[0];return n.endsWith(`.pvox`)||d.includes(r)}function te(t){return!!t?.requestedCapabilities?.some(t=>e(t.connectionId)===`sepzok-voxel`&&Array.isArray(t.capabilities)&&t.capabilities.includes(`world`))}function ne(e){return!!(e?.files?.[`voxel.json`]||e?.files?.[`world.pvox`])}function re(e){let t=e?.files;return t?Object.keys(t).some(e=>e!==`voxel.json`&&e!==`world.pvox`&&/\.(html|css|js)$/i.test(e)):!1}function p(e){return!!(e?.packageKey?.startsWith(`sepzok.voxel.world:`)||e?.files?.[`voxel.json`]||e?.files?.[`world.pvox`]||te(e))}function m(e,t){return`${ee}${(e.trim()||`world`).replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]+/g,`-`).replace(/^-+|-+$/g,``).slice(0,48)||`world`}:${t}`}var h={coding:`official.coding`,app:`official.app`,standalone:`official.standalone`,suite:`official.suite`,skin:`official.skin`,scene:`official.scene`,play:`official.play`,p3d:`official.p3d`,draw:`official.draw`,voxel:`official.voxel`},g=`official.minicpm`,_=`official.minicpm2b`;function v(e){return e===`official.minicpm`?h.standalone:e===`official.minicpm2b`?h.suite:e===`official.page`?h.app:e}var y=new Map;function b(e,t){let n=v(e),r=y.get(n);if(r&&r!==t)throw Error(`harness pack host plugin conflict for ${n}`);y.set(n,t)}function ie(e){return y.get(v(e))}var ae=[`coding`,`app`,`skin`,`scene`,`play`,`p3d`,`draw`,`voxel`],x=[h.coding,h.app],S=[`coding`,`app`];function C(e){let t=v(e);return x.includes(t)}var w={coding:h.coding,app:h.app,skin:h.skin,scene:h.scene,play:h.play,p3d:h.p3d,draw:h.draw,voxel:h.voxel},T=new Set([`light-app`,`project`]),E=8e3,D=[`list_files`,`read_file`,`write_file`,`edit_file`,`set_meta`,`check_preview`,`ask_user`,`finish`],O=[`list_files`,`read_file`,`grep_file`,`write_file`,`edit_file`,`delete_file`,`rename_file`,`run_command`,`show_diff`,`fetch_web_page`,`search_harness_rules`,`read_harness_rule`,`ask_user`,`finish`];function k(e){return e===h.standalone||e===`official.minicpm`}function A(e){return e===h.suite||e===`official.minicpm2b`}function j(e){return k(e)||A(e)}function M(e){return j(e)}function N(e){return A(e)}function P(e){let t=v(e);return t===h.coding||t===h.app||t===h.standalone||t===h.suite||t===h.skin||t===h.scene||t===h.play||t===h.p3d||t===h.draw||t===h.voxel}function F(e){return e.workspace===`skin`||e.domain===`skin`?`skin`:e.workspace===`scene`||e.domain===`scene`?`scene`:`app`}function I(e){return e.systemPrompt.length>1800||e.tools.includes(`run_tests`)||e.tools.includes(`search_harness_rules`)?!1:e.tools.every(e=>D.includes(e))}function L(e){let t=Object.entries(h).find(([,t])=>t===e);if(!t)return;let[n]=t;return`harness-pack-${n}`}function R(e){let t=v(e);return ie(t)||L(t)||`harness-pack:${t}`}var z=`还是空白起始世界。overlay 须 current() 后 setRegion/placeStamp/fill 自己改地形，再 lookAt 对准；或写入 world.pvox。不要只留 HUD 盖在空白世界上。`,B=`This is still the empty starter world. Overlay must current() then setRegion/placeStamp/fill the terrain and lookAt it, or write world.pvox. Do not ship a HUD on the empty starter world.`;function V(e){return e.replace(/\/\*[\s\S]*?\*\//g,` `).replace(/(^|[^:'"])\/\/[^\n]*/g,`$1`)}function H(e){let t=V(e);return/sepzok\.voxel\.(?:current|open)\s*\(/.test(t)&&/\.(?:setRegion|placeStamp|fill|carve|generateRegion)\s*\(/.test(t)&&/\.lookAt\s*\(/.test(t)}function U(e){if(!e)return!1;let t=[];for(let[n,r]of Object.entries(e))/\.(html|js)$/i.test(n)&&typeof r==`string`&&(oe(n,r)||t.push(r));return H(t.join(`
`))}function oe(e,t){let n=t||``;return e===`index.html`?!n.trim()||n.includes(`data-pocket-empty-starter`)||/<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i.test(n):e===`main.js`?!n.trim()||n.includes(`console.log('Sepzok app ready'`)||n.includes(`console.log('Sepzok app ready'`):!1}function W(e){return e.harnessPackId===h.voxel||p({files:e.files||void 0,requestedCapabilities:e.requestedCapabilities})}function G(e,t,n,r=`zh-CN`){let i=e||{};return!W({files:i,harnessPackId:t,requestedCapabilities:n})||typeof i[`world.pvox`]==`string`||U(i)?null:r===`en`?B:z}var K=/href\s*=\s*["']?(?:\.\.\/|\.\/)?styles\.css\b/i,q=/src\s*=\s*["']?(?:\.\.\/|\.\/)?main\.js\b/i;function se(e){return K.test(e)}function ce(e){return q.test(e)}var le=`data-pocket-empty-starter`,ue=`:root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}`,de=new Set([`index.html`,`styles.css`,`main.js`]),fe=new Set([`index.html`,`index.md`,`page.data.json`,`page.theme.json`]),pe=/<main\b[^>]*\bid=["']app["'][^>]*>\s*<h1>[^<]*<\/h1>\s*<p>[^<]*<\/p>\s*<\/main>/i;function me(e){return de.has(e)||e.startsWith(`shared/`)||r(e)}function J(e){return pe.test(e)}function Y(e,t){let n=t||``;return e===`index.html`?!n.trim()||n.includes(`data-pocket-empty-starter`)||J(n):e===`main.js`?!n.trim()||n.includes(`console.log('Sepzok app ready'`)||n.includes(`console.log('Sepzok app ready'`):e===`styles.css`?!n.trim()||n.trim()===`:root{--vvh:100dvh;--vv-offset-top:0px}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1412;color:#e8f0eb;min-height:var(--vvh,100dvh)}main{padding:24px 24px calc(24px + env(safe-area-inset-bottom,0px));max-width:40rem}h1{font-size:1.4rem;margin:0 0 8px}p{opacity:.8;line-height:1.5}`:!1}function he(e,t=`zh-CN`){return t===`en`?`${e} is still the blank starter. Use write_file to write the full file (unread overwrite is allowed on starter). Do not edit_file the stub.`:`${e} 仍是空白起始文件。请用 write_file 写出完整内容（起始文件可不经 read 覆盖）。不要用 edit_file 改桩代码。`}function X(e,t,n){return Y(t,n)}function Z(e,t,n){if(!e)return null;let r=e[`index.html`];if(typeof r!=`string`)return null;let i=typeof e[`styles.css`]==`string`?e[`styles.css`]:``,a=typeof e[`main.js`]==`string`?e[`main.js`]:``,o=se(r)&&Y(`styles.css`,i),s=ce(r)&&Y(`main.js`,a);return!o&&!s?null:n===`finish`?t===`en`?`The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview → finish.`:`页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview → finish。`:t===`en`?`The page links ./styles.css / ./main.js. write_file those files first (not the blank starter), then check_preview.`:`页面已引用 ./styles.css / ./main.js。请先 write_file 写出这两份（不要仍是空白起始样式/脚本），再 check_preview。`}function ge(e,t=`zh-CN`,n){return G(e,n?.harnessPackId,n?.requestedCapabilities,t)||(n?.harnessPackId===h.voxel||p({files:e||void 0,requestedCapabilities:n?.requestedCapabilities})?null:$(e)?t===`en`?`This is still the blank starter page. write_file index.html / styles.css / main.js with a usable page first, then check_preview.`:`还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js，做成能用的页面后再 check_preview。`:Z(e,t,`preview`))}function _e(e,t,n=`zh-CN`,r){let i=$(e),a=M(t);return i&&(a||r)?N(t)?n===`en`?`This is still the blank starter page. Write a usable page first (write_file or paste complete fenced index.html / styles.css / main.js), then check_preview → finish.`:`还是空白起始页。请先写出能用的页面（write_file 或围栏贴齐 index.html / styles.css / main.js）再 check_preview → finish。`:n===`en`?`This is still the blank starter page. write_file index.html / styles.css / main.js, then check_preview → finish.`:`还是空白起始页。请先 write_file 写出 index.html / styles.css / main.js 再 check_preview → finish。`:a?Z(e,n,`finish`):null}function ve(e,t,n,r=`zh-CN`){return G(e,t,n,r)}function Q(e){let t=[];[`;(function installAppRecordsV1() {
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
})()`,i,a,o].includes(e[`shared/records.js`]??``)&&(delete e[`shared/records.js`],t.push(`shared/records.js`));for(let n of[`index.html`,`styles.css`,`main.js`]){let r=e[n];typeof r==`string`&&Y(n,r)&&(delete e[n],t.push(n))}return t}function ye(e){let t={...e};return Q(t),t}function $(e){if(!e)return!1;let t=Object.keys(e);if(t.length===0)return!1;let n=e[`index.html`];if(typeof n!=`string`)return t.every(e=>r(e)||e.startsWith(`shared/`));if(n.includes(`data-pocket-empty-starter`)&&typeof e[`page.theme.json`]==`string`&&(typeof e[`index.md`]==`string`||typeof e[`page.data.json`]==`string`))return t.every(e=>fe.has(e)||e.startsWith(`shared/`)||r(e));if(!J(n))return!1;if(n.includes(`data-pocket-empty-starter`))return!0;let i=e[`main.js`];return typeof i!=`string`||!(i.includes(`console.log('Sepzok app ready'`)||i.includes(`console.log('Sepzok app ready'`))?!1:t.every(me)}function be(e,t){return Object.keys(e||{}).length===0?!0:!t||Object.keys(t).length===0?!1:$(e)&&!$(t)}function xe(e){return e.nativeIsolatePreview?e.appFiles:e.previewMap}function Se(e){return e.skinMode?!1:$(e.files)?!0:!!e.holdCreateCover}function Ce(e){return e.busy?e.filesAreStarter||e.coverAlreadyShowing:!1}export{j as A,c as B,S as C,P as D,M as E,b as F,p as G,l as H,g as I,a as J,re as K,_ as L,A as M,R as N,C as O,F as P,h as R,w as S,N as T,ne as U,u as V,f as W,o as X,i as Y,U as _,he as a,O as b,xe as c,Y as d,Ce as f,z as g,ve as h,Q as i,k as j,I as k,ye as l,Se as m,ue as n,_e as o,be as p,m as q,X as r,ge as s,le as t,$ as u,G as v,ae as w,T as x,E as y,v as z};