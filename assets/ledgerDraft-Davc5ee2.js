import{t as e}from"./react-DiG9puNi.js";import{n as t}from"./browserSession-DQ4rxUIe.js";import{t as n}from"./preload-helper-7y9sWmk5.js";var r=e(),i;function a(e,t,n){let r=new URLSearchParams(t).get(`ledgerDemo`);i=r===`corrected`||r===`original`?{id:e,check:n,fare:r===`corrected`?16:18}:void 0}function o(e,t){return t?`Breakfast 8 yuan, lunch 23 yuan, taxi `+e+` yuan, groceries 46 yuan`:`早饭八块，午饭二十三，打车`+(e===16?`十六`:`十八`)+`，晚上买菜四十六`}function s(e,t){return JSON.stringify([e,Object.keys(t).sort().map(e=>[e,t[e]])])}function c(e,n,a,o){let c=(0,r.useMemo)(()=>n&&o[`main.js`]?.includes(`voice-ledger-v2:`)?s(a,o):``,[n,a,o]),l=(0,r.useMemo)(()=>c?crypto.getRandomValues(new Uint32Array(4)).join(`-`):``,[n,c]);return(0,r.useLayoutEffect)(()=>{if(!n||!l)return;let r=t();if(!r)return;let a=null,o,s=()=>{window.removeEventListener(`message`,c),window.removeEventListener(`browser-workspace-close`,s),o?.close(),o=void 0,a=null,i?.id===n&&(i=void 0)},c=t=>{if(t.source!==e.current?.contentWindow||t.data!==l||!t.ports[0])return;r(),o?.close();let s=t.ports[0];o=s;let c=i?.id===n?i:void 0;c&&(i=void 0),c?.check(),s.postMessage({draft:a,fare:c?.fare}),s.onmessage=({data:e})=>{o===s&&(a=typeof e==`string`&&e.length<=32768?e:null)}};return window.addEventListener(`message`,c),window.addEventListener(`browser-workspace-close`,s),s},[e,n,l]),l}async function l(e,t){let r=e[`main.js`];return!t||!r?.includes(`voice-ledger-v2:`)||r!==(await n(async()=>{let{default:e}=await import(`./main-qNV6Q3ml.js`);return{default:e}},[])).default&&!await u(r)?``:d(t)}async function u(e){if(e.length!==29499||!globalThis.crypto?.subtle)return!1;let t=await crypto.subtle.digest(`SHA-256`,new TextEncoder().encode(e));return Array.from(new Uint8Array(t),e=>e.toString(16).padStart(2,`0`)).join(``)===`63995bdf07e0eab48059d9943cf7c2c73b279c418588f8462664361469ec4d20`}function d(e){return`<script>
  window.addEventListener('DOMContentLoaded', function () {
    if (typeof byId !== 'function' || !byId('draft') || typeof review !== 'function') return
    // Only the exact shipped ledger gets this adapter. Keep saved source intact.
    window.addEventListener('sepzok-voice-preparing', function (event) {
      if (event.detail === 'dictate' && typeof cancelVoice === 'function') cancelVoice('manual')
      if (event.detail === 'read' && typeof resetReadout === 'function') resetReadout()
    })
    const channel = new MessageChannel(), port = channel.port1
    const fields = () => Array.from(byId('draft').querySelectorAll('.amount input'))
    const capture = () => {
      port.postMessage(line.value || draft.length ? JSON.stringify({
        line: line.value, rows: draft, pending, amounts: fields().map(e=>e.value)
      }) : null)
    }
    port.onmessage = ({data}) => {
      if (line.value || draft.length || busy) return
      if (data.draft) {
        const saved = JSON.parse(data.draft)
        if (saved.pending) {
          const stored = localStorage.getItem(saved.pending.key)
          if (stored === saved.pending.value) {
            port.postMessage(null)
            return
          }
          if (stored !== null) {
            invalidate('changed')
            return
          }
          pending = saved.pending
        }
        line.value = saved.line
        draft = saved.rows
        review()
        fields().forEach((field, i) => {
          field.value = saved.amounts[i]
          field.dispatchEvent(new Event('input'))
        })
      } else if (data.fare) {
        line.value = zh ? (data.fare===16 ? ${JSON.stringify(o(16,!1))} : ${JSON.stringify(o(18,!1))})
          : (data.fare===16 ? ${JSON.stringify(o(16,!0))} : ${JSON.stringify(o(18,!0))})
        parseLine()
      }
    }
    // The preset's click handler sets pending synchronously before awaiting
    // the write receipt. A retry must keep that key even after a remount.
    save.addEventListener('click', capture)
    line.addEventListener('input', capture)
    const editor = byId('draft')
    editor.addEventListener('input', capture)
    editor.addEventListener('change', capture)
    new MutationObserver(capture).observe(editor, { childList: true })
    parent.postMessage(${JSON.stringify(e)}, '*', [channel.port2])
  }, {once:true})
  <\/script>`}export{a as n,c as r,l as t};