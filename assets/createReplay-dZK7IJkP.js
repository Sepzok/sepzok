const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/promo-s1-rest-CX-Br48V.js","assets/rolldown-runtime-BWaJ3C7D.js","assets/promo-s2-whack-BklZQLi0.js","assets/promo-s3-ledger-uf0jGqza.js","assets/promo-s4-list-cbMvuroO.js","assets/promo-s1-rest-BdejWyo7.js","assets/promo-s2-whack-BO79Vs78.js","assets/promo-s3-ledger-DSQziPLv.js","assets/promo-s4-list-yWrHBG1Y.js","assets/app-BF897Qqj.js","assets/index-B44wo-Jm.js","assets/index-CnHwoYFE.js","assets/index-8XBdCgCd.js","assets/index-BqXeU1Z_.js","assets/index-DTE8Vpeo.js","assets/index-BXBVXpSa.css","assets/index-ByvanTkx.js","assets/index-BqpQpHN5.js","assets/index-D8NpXCuK.css","assets/index-CAysx8i1.css","assets/index-vFhCsAC2.css"])))=>i.map(i=>d[i]);
import{n as e,r as t}from"./rolldown-runtime-BWaJ3C7D.js";import{_s as n,vs as r,xa as i}from"./index-B44wo-Jm.js";import{Fv as a,Lv as o,Ug as s,Vv as c,Wg as l}from"./index-CnHwoYFE.js";import{A_ as u,Ep as d,FS as f,F_ as p,Fm as m,Gv as h,IC as ee,Im as te,LC as ne,L_ as re,Lm as ie,Mm as ae,NS as oe,Nh as se,Nm as ce,P_ as le,Ph as ue,Pm as de,RC as fe,Rm as pe,Tp as me,VS as he,Y as ge,bs as _e,dC as g,fC as _,fh as ve,hg as ye,it as be,jm as xe,vs as Se,xg as Ce,ys as v,zC as we,zm as Te}from"./index-8XBdCgCd.js";import{Cx as Ee,GS as De,cS as Oe,fS as ke,r as Ae,xx as je,yS as Me}from"./index-BqXeU1Z_.js";import{Ax as Ne,Gx as Pe,Ix as Fe,KC as Ie,Kx as Le,Nx as Re,Rx as ze,Xa as Be,Ya as Ve,Yg as He,_d as Ue,fd as We,gi as Ge,gm as y,hi as Ke,i_ as qe,jx as Je,o_ as Ye,pd as Xe,pm as Ze,qC as Qe,ud as $e}from"./index-DTE8Vpeo.js";import{t as et}from"./createImTurns-jl8VNJil.js";import{i as b,n as tt}from"./previewCheck-D-Boo6Av.js";function nt(e,t){let n=e.trim();return n?`${t===`en`?`${lt}, not as a brand-new request. `:`${x}，不要当作全新需求。`}${n}`:e}function rt(e){if(e.skipUserMessage||e.attachGuide||!e.createPlanConfirmed||!e.hasShippedFiles)return!1;let t=e.agentUserPrompt.trim();return!(!t||t.includes(`请据此继续修改应用`)||t.includes(`Continue modifying the app based on what you have`)||t.includes(ft)||t.includes(dt)||t.includes(ut))}function it(e,t){let n=t.trim();return n?[...e,{text:n,at:Date.now()}]:e}function at(e){let t=e.map(e=>e.text.trim()).filter(Boolean);return t.length?`请按这些意见改：\n${t.join(`
`)}`:null}function ot(e){return{followUp:at(e),remaining:[]}}function st(e){return e.busy||e.awaitingUser}function ct(e){return!e.hasQueuedRedirect&&!e.pausedForAsk&&!e.userStopped}var x,lt,ut,dt,ft;function S(){return(S=e((()=>{x=`请据此继续修改应用`,lt=`Continue modifying the app based on what you have`,ut=`用户改了这版要有的清单`,dt=`按这份计划开始做`,ft=`请按这些意见改`})))()}function C(e,t){let n=e[`index.html`]||``,r=e[`main.js`]||``;if(!n.includes(`记花销`))throw Error(`build missing title 记花销`);if(!n.includes(`还没有记录`))throw Error(`build missing empty state`);if(!/localStorage/.test(r))throw Error(`build main.js missing localStorage`);if(!/pocket\.expense/.test(r))throw Error(`build main.js missing storage prefix`);if(!/unshift|push/.test(r))throw Error(`build main.js missing add-row`);if(t.endReason===`awaiting_user`)throw Error(`build must finish without pausing for feedback`)}function pt(e,t){C(e,t)}function mt(e,t){if(C(e,t),!(e[`styles.css`]||``).includes(`1.75rem`))throw Error(`plan iterate missing larger title size`)}function ht(e,t){C(e,t)}function gt(e,t){if(C(e,t),!(e[`styles.css`]||``).includes(`1.65rem`))throw Error(`fill iterate missing larger sum size`)}function _t(e){return typeof e==`string`?e:JSON.stringify(e??null)}function vt(e){return Nt.some(t=>e.includes(t))}function yt(e){let t=(e??[]).filter(e=>e.role===`user`).map(e=>_t(e.content));for(let e=t.length-1;e>=0;--e)if(vt(t[e]))return t[e];return t[t.length-1]??`null`}function bt(e){return e?.at(-1)?.role===`user`}function xt(e){return yt(e)}function St(e){let t=Be(e);for(let e of Nt){let n=t.indexOf(e);n>=0&&(t=t.slice(0,n))}return t.trim()}function Ct(e){let t=St(e);return t.includes(`预览运行出错`)||t.includes(`Preview crashed`)||/edit_file\s*\/\s*write_file/.test(t)}function w(e){let t=St(e);return t.includes(`任务计划还不能勾`)||t.includes(`先写 plans/1.md`)?`plan`:t.includes(`按这份计划开始做`)||t.includes(`按改过的清单继续做`)||t.includes(`Start from this plan`)||t.includes(`Apply this plan`)?`layout`:t.includes(Mt)||t.includes(`Continue modifying the app based on what you have`)||/合计大一点|Larger total/i.test(t)?`fillIterate`:t.includes(`请按这些意见改`)||t.includes(`先不要`)||t.includes(`先做`)||t.includes(`标题大一点`)||t.includes(`用户改了这版要有的清单`)?`layoutIterate`:`plan`}function wt(e,t,n){return!_(e)||!f(t)||oe({files:e,plan:t})!==`ready`?!1:w(n)!==`plan`}function Tt(e,t){if(!_(t))return e;let n=!1,r=e.completions.map(e=>{let r=e.tools.filter(e=>{if(e.name!==`read_file`)return!0;let r=e.arguments?.path;return typeof r!=`string`||!r.trim()||Object.prototype.hasOwnProperty.call(t,r)?!0:(n=!0,!1)});return r.length!==e.tools.length&&(n=!0),{...e,tools:r}}).filter(e=>e.tools.length?!0:(n=!0,!1));return n?{completions:r}:e}function Et(e,t){return e[t].completions}function Dt(e){let t=e.noTools.brainstorm;if(!t?.parts?.length||!t.mixes?.length)throw Error(`create-replay: fixture missing noTools.brainstorm`);return JSON.stringify({parts:t.parts,mixes:t.mixes})}function Ot(e){let t=e.noTools.brainstorm;if(!t?.mixes?.length)throw Error(`create-replay: fixture missing noTools.brainstorm mixes`);return JSON.stringify({ideas:t.mixes.map(e=>({mix:e.mix,idea:e.idea}))})}function kt(e,t,n){if(t===`intent`)return JSON.stringify(e.noTools.intent);if(t===`idea`){let t=e.noTools.ideas,r=t[Math.min(n,Math.max(0,t.length-1))];if(!r)throw Error(`create-replay: no idea in fixture`);return JSON.stringify(r)}return t===`brainstorm`?Dt(e):t===`brainstorm_mix`||t===`brainstorm_rewrite`?Ot(e):JSON.stringify(e.noTools.brief)}function At(e,t,n){let r=n?.find(e=>e.role===`user`),i=typeof r?.content==`string`?r.content:``;if(!i)return null;let a=i.match(/候选方向词（只能从这里选，不要编新词）：([^\n]+)/),o=i.match(/Candidate direction words \(pick only from this list; do not invent words\): ([^\n]+)/),s=(a?.[1]||o?.[1]||``).trim();if(!s)return null;let c=!!a,l=s.split(c?`、`:`,`).map(e=>e.trim()).filter(Boolean);if(!l.length)return null;let u=i.match(/固定方向词（必须出现在 mix 里）：([^\n]+)/),d=i.match(/Fixed direction words \(must appear in mix\): ([^\n]+)/),f=(u?.[1]||d?.[1]||``).trim(),p=f?f.split(u?`、`:`,`).map(e=>e.trim()).filter(e=>l.includes(e)):[],m=e.noTools.ideas,h=m[Math.min(t,Math.max(0,m.length-1))];if(!h)return null;let ee=p.length?p:l.slice(0,Math.min(2,l.length));return ee.length?JSON.stringify({title:h.title,goal:h.goal,mix:ee.join(`+`)}):null}function jt(e){return!Array.isArray(e)}var Mt,Nt;function T(){return(T=e((()=>{ve(),g(),S(),Ve(),Mt=x,Nt=[`【工作区提示】`,`[Workspace]`,`【独立网页】`,`[Skin workspace]`,`【皮肤工作区】`,`【场景工作区】`,`[Scene workspace]`]})))()}function Pt(e){return Kt[e||``]??`editing`}function Ft(e){return`studio.hud.plain.${e}`}function It(e,t){return e===`editing`&&t===`style`?`studio.hud.plain.editingStyle`:e===`editing`&&t===`content`?`studio.hud.plain.editingContent`:Ft(e)}function Lt(e){return e===`ondevice`?`studio.hud.worker.ondevice`:e===`byok`?`studio.hud.worker.byok`:`studio.hud.worker.cloud`}function Rt(e){return(e||``).trim().replace(/^\.\//,``).replace(/\\/g,`/`)}function zt(e){let t=Rt(e).toLowerCase();if(!t)return null;let n=t.split(`/`).pop()||t;return qt.has(n)||n.endsWith(`.css`)?`style`:Jt.has(n)?`content`:null}function Bt(e){return e.phase===`editing`?zt(e.path):null}function Vt(e){return e.aiTransport===`ondevice`||e.providerId===`ondevice_local`?`ondevice`:e.aiTransport===`byok`?`byok`:`cloud`}function Ht(e){let t=Ee(e.settings,e.writeTier);return Vt({aiTransport:t.aiTransport,providerId:t.effortBindings?.[e.writeTier]?.providerId})}function E(e){let t=(e||``).trim();if(t)return t.match(Yt)?.[1]}function Ut(e){let t=(e||``).trim();if(t)return t.match(Xt)?.[1]}function Wt(e){for(let t=e.length-1;t>=0;t--){let n=e[t];if(n.role===`user`)break;if(n.kind!==`tool`)continue;let r=E(n.detail);if(!r||!Zt.has(r))continue;let i=Ut(n.detail);if(i)return i}}function Gt(e,t,n){if(!e)return`idle`;if(n)return n;for(let e=t.length-1;e>=0;e--){let n=t[e];if(n.role===`user`)break;if(n.kind===`thinking`)return`thinking`;if(n.kind===`tool`){let e=E(n.detail);if(e)return Pt(e)}}return`thinking`}var Kt,qt,Jt,Yt,Xt,Zt;function Qt(){return(Qt=e((()=>{De(),je(),Kt={list_files:`looking`,read_file:`looking`,grep_file:`looking`,list_platform_examples:`looking`,read_platform_example:`looking`,list_installed_apps:`looking`,summarize_installed_app:`looking`,list_capabilities:`looking`,read_provider_docs:`looking`,write_file:`editing`,edit_file:`editing`,delete_file:`editing`,call_capability:`editing`,register_http_routes:`editing`,request_http_gateway:`editing`,set_meta:`card`,set_icon:`card`,list_icons:`card`,search_icons:`card`,check_preview:`checking`,run_tests:`checking`,ask_user:`almostDone`,suggest_idea:`card`,update_idea:`card`,adopt_idea:`card`,update_create_plan:`card`,finish:`almostDone`},qt=new Set([`page.theme.json`,`styles.css`]),Jt=new Set([`page.data.json`,`index.md`]),Yt=/^(?:工具|Tool)\s+(\w+)/m,Xt=/"path"\s*:\s*"([^"]+)"/,Zt=new Set([`write_file`,`edit_file`,`delete_file`])})))()}function D(e){if(e.kind!==`tool`)return;let t=e.detail?.trim();if(t&&t!==e.content.trim()&&nn.test(`\n${t}`))return t}function $t(e){let t=e.trim();if(!t)return null;let n=t.search(nn);if(n<0)return null;let r=t.slice(0,n),i=t.slice(n).replace(/^\n(?:Error|错误)\s*\n/,``).trim();if(!i)return null;let a=tn.exec(r)?.[1]||``,o=r.search(rn);return{tool:a,args:o>=0?r.slice(o).replace(rn,``).trim():``,error:i}}function en(e,t=20){let n=[];for(let r=e.length-1;r>=0&&n.length<t;--r){let t=e[r],i=D(t);if(!i)continue;let a=$t(i);a&&n.push({...a,narrative:t.content.trim()})}return n.reverse()}var tn,nn,rn;function an(){return(an=e((()=>{tn=/^(?:Tool|工具)\s+(\S+)/,nn=/\n(?:Error|错误)\s*\n/,rn=/(?:Args|参数)\s+/})))()}function on(e){return e.agentBusy||e.ideaBusy||!!e.briefLoading||!!e.sendPending}function O(e){let t=String(e||``).split(`
`).map(e=>e.trim()).filter(Boolean);return t[t.length-1]??``}function sn(e){let t=e.type===`process`?e.messages:e.process?.messages;if(t)for(let e=t.length-1;e>=0;e--){let n=t[e];if(n.kind!==`tool`)continue;let r=E(n.detail?.trim()??``);if(r&&y(r)&&!D(n))return n.id}}function cn(e){let t=!1,n=!1;for(let r of e){if(r.kind!==`tool`)continue;let e=E(r.detail?.trim()??``);e===`update_create_plan`?t=!0:e&&y(e)&&(n=!0)}let r=[];return t&&r.push(`plan`),n&&r.push(`preview`),r}function ln(e){let t=!1,n=!1;for(let r of e){if(r.kind!==`tool`)continue;let e=E(r.detail?.trim()??``);e&&y(e)?t=!0:e===`finish`&&(n=!0)}return t&&n}function un(e,t){let n=new Map,r=typeof t?.currentEdition==`number`&&Number.isFinite(t.currentEdition)&&t.currentEdition>=1?Math.floor(t.currentEdition):null,i=1,a=!1;for(let t of e){let e=t.type===`process`&&t.status===`done`?t.messages:t.type===`expand`&&t.process?.status===`done`?t.process.messages:null;if(!e)continue;let o=cn(e);if(o.length===0)continue;a&&=(i+=1,!1);let s=e.find(e=>e.studioDelivery)?.studioDelivery;s&&(i=s.edition);let c=s?s.edition:r==null?i:Math.min(i,r),l=o.map(e=>({action:e,edition:c,...s?{versionId:s.versionId}:{}}));n.set(t.id,l),ln(e)&&(a=!0)}return n}function dn(e){if(e.kind!==`tool`)return;let t=e.detail?.trim();if(t&&E(t)===`update_create_plan`)return t}function fn(e){return e.role===`assistant`&&e.kind===`idea`&&re(e.content)}function pn(e){if(!e)return``;let t=e.type===`process`?O(e.lastLine):O(e.message.content);return!t||re(t)?``:t}function k(e){if(e.role!==`assistant`)return!1;let t=e.kind;return t&&t!==`chat`?!1:!!String(e.content||``).trim()}function mn(e){for(let t=e.length-1;t>=0;t--){let n=e[t];if(n&&k(n))return n.id}return null}function hn(e){return!(e.last||e.runFailed||e.errorDetail||!e.next||!k(e.next))}function gn(e,t){if(t)for(let n of e){if(n.type===`process`&&n.id===t)return n;if(n.type===`expand`&&n.process?.id===t){let e=n.process;return{type:`process`,side:`assistant`,id:e.id,messages:e.messages,status:e.status,lastLine:e.lastLine,...e.errorDetail?{errorDetail:e.errorDetail}:{}}}}}function A(e){if(e.role===`user`||k({...e,content:e.content??``}))return!0;let t=e.kind;return!t||t===`chat`?!1:v(t)?!0:t===`ask`||t===`hint`||t===`prompt`}function j(e,t){if(e.kind===`hint`&&ee(e))return t?.messages&&t.index!=null?fe(t.messages,t.index):!1;if(A(e)||e.role===`user`)return!1;let n=e.kind||`chat`;return In.has(n)}function _n(e){return e.role===`user`?`user`:`assistant`}function vn(e){if(e.kind!==`tool`)return null;let t=D(e);if(t){let e=$t(t);if(e&&y(e.tool))return e.tool}let n=Ln.exec((e.detail||``).trim())?.[1];return n&&y(n)?n:null}function yn(e){for(let t=e.length-1;t>=0;--t){let n=e[t];if(!vn(n))continue;let r=D(n);if(!r)return null;let i=$t(r);return!i||!y(i.tool)?null:{detail:r,line:O(n.content)}}return null}function bn(e){return e===`tool`||e===`usage`||e===`status`||e===`thinking`||e===`hint`}function xn(e,t){for(let n=e.length-1;n>=0;--n){if(!t(e[n].kind||`chat`))continue;let r=O(e[n].content);if(r)return r}return``}function Sn(e){return xn(e,e=>!bn(e))}function M(e){return Qe(e)}function Cn(e,t){if(!t.lastProcess)return null;let n=yn(e);return n?t.runFailed?n:t.laterExpand||Sn(e)?null:n:null}function wn(e){return String(e||``).replace(/\s+/g,` `).trim().toLowerCase()}function N(e,t){let n=O(e).replace(/\s+/g,` `).toLowerCase();if(n.length<8)return!1;let r=wn(t);return!!r&&r.includes(n)}function Tn(e,t){let n=Cn(e,t);if(n?.line)return n.line;let r=Sn(e);if(r&&!M(r)&&!N(r,t.expandBlob))return r;let i=xn(e,e=>e===`status`);if(i&&!M(i)&&!N(i,t.expandBlob))return i;let a=xn(e,e=>e===`thinking`);if(a&&!M(a)&&!N(a,t.expandBlob))return a;for(let n=e.length-1;n>=0;--n){let r=e[n];if(r.kind===`hint`||vn(r)&&D(r))continue;let i=O(r.content);if(i&&!M(i)&&!N(i,t.expandBlob))return i}return``}function En(e,t){return Cn(e,t)?.detail}function Dn(e){return e.length>0&&e.every(e=>e.kind===`status`||e.kind===`usage`)}function On(e,t){for(let n=t+1;n<e.length;n+=1)if(j(e[n],{messages:e,index:n}))return!0;return!1}function kn(e,t){for(let n=t;n<e.length;n+=1)if(k(e[n]))return!0;return!1}function An(e,t){for(let n=t;n<e.length;n+=1)if(A(e[n]))return!0;return!1}function jn(e,t){let n=[];for(let r=t;r<e.length;r+=1)A(e[r])&&n.push(String(e[r].content||``));return n.join(`
`)}function Mn(e){return e.filter(e=>e.type===`expand`).map(e=>String(e.message.content||``)).join(`
`)}function Nn(e){return e.failed?`failed`:e.busy?`running`:e.awaitingUser?`waiting`:e.stopped?`stopped`:`done`}function Pn(e,t){let n=[],r=[],i,a=(e,a,o,s)=>{if(!r.length)return;let c=r;r=[];let l=n.some(e=>e.type===`expand`&&k(e.message));if(Dn(c)&&(l||s)||!e&&c.every(e=>e.kind===`hint`))return;let u=e?Nn(t):`done`,d=Tn(c,a),f=En(c,a),p=c.some(e=>e.kind===`tool`||e.kind===`thinking`||e.kind===`assistant`);if(!e&&!d&&!f&&!p)return;let m={id:`process:${c[0].id}`,messages:c,status:u,lastLine:d,...f?{errorDetail:f}:{}};hn({last:e,next:o,runFailed:a.runFailed,errorDetail:f})?i=m:n.push({type:`process`,side:`assistant`,...m})};for(let o=0;o<e.length;o+=1){let s=e[o];if(j(s,{messages:e,index:o})){r.push(s);continue}if(a(!1,{lastProcess:!On(e,o),runFailed:!!(t.failed||t.stopped),laterExpand:An(e,o),expandBlob:`${Mn(n)}\n${jn(e,o)}`},s,kn(e,o)),!A(s))continue;let c=i;i=void 0,n.push({type:`expand`,id:s.id,side:_n(s),message:s,selectable:s.role===`assistant`&&v(s.kind),status:s.kind===`ask`&&t.awaitingUser?`waiting`:void 0,errorDetail:we(s),...c?{process:c}:{}})}if(a(!0,{lastProcess:!0,runFailed:!!(t.failed||t.stopped),laterExpand:!1,expandBlob:Mn(n)},void 0,!1),t.busy){let e=n[n.length-1],t=e?.type===`process`&&e.status===`running`,r=e?.type===`expand`&&fn(e.message);!t&&!r&&n.push({type:`process`,id:Fn,side:`assistant`,messages:[],status:`running`,lastLine:pn(e)})}return n}var Fn,In,Ln;function Rn(){return(Rn=e((()=>{Ze(),Qt(),Se(),p(),ne(),Ie(),an(),Fn=`process:pending`,In=new Set([`thinking`,`assistant`,`tool`,`usage`,`status`]),Ln=/^(?:Tool|工具)\s+(\S+)/m})))()}function zn(e){return e?e.kind===`category`?_e(e.detail).ask===`topic`?`topic`:`category`:e.kind===`prefs`||e.kind===`idea`||e.kind===`brief`?e.kind:`empty`:`empty`}function Bn(e){return e.kind===`idea`&&re(e.content)}function Vn(e){return e.role!==`assistant`||e.kind!==`ask`?!1:e.askPurpose===`choice`||e.askPurpose==null}function Hn(e,t){for(let n=t-1;n>=0;--n){let t=e[n];if(!j(t)&&!Vn(t))return t.role===`assistant`&&t.kind===`idea`}return!1}function Un(e){let t=I(e);return t?$n.some(e=>er.has(e.intent)&&e.texts.some(e=>I(e)===t)):!1}function Wn(e){return e.role===`user`?e.kind===`choice`&&e.choiceSource===`idea`||!e.kind||e.kind===`chat`||Un(e.content):!1}function Gn(e,t){let n=e.findIndex(e=>e.id===t);if(n<0)return!1;for(let t=n+1;t<e.length;t+=1)if(Wn(e[t]))return!0;return!1}function Kn(e,t){let n=t?e.find(e=>e.id===t):void 0;if(n&&n.role===`assistant`&&n.kind===`idea`&&!Bn(n)&&!u(e,n.id))return{kind:`idea`,messageId:n.id};if(n&&n.role===`assistant`&&v(n.kind)&&!Bn(n)&&!Gn(e,n.id))return{kind:zn(n),messageId:n.id};for(let t=e.length-1;t>=0;--t){let n=e[t];if(!j(n)&&!(Vn(n)&&Hn(e,t))){if(n.role===`assistant`&&v(n.kind)&&!Bn(n))return{kind:zn(n),messageId:n.id};if(Wn(n)||n.role===`assistant`&&!v(n.kind))return{kind:`empty`,messageId:null}}}return{kind:`empty`,messageId:null}}function qn(e,t){if(e===`category`){let e=t.topics??[];return[...(t.categories??[]).map(e=>P(e.id,e.label)),...e.map(e=>P(e.id,e.label)),e.length?P(`topic:custom`,t.other):P(`other`,t.other),P(`lucky`,t.lucky)]}return e===`topic`?[...(t.topics??[]).map(e=>P(e.id,e.label)),P(`topic:custom`,t.other),P(`lucky`,t.lucky)]:e===`prefs`?[...(t.prefs??[]).map(e=>P(e.id,e.label)),P(`other`,t.other),P(`lucky`,t.lucky),P(`reselect_prefs`,t.reselectPrefs)]:e===`idea`?[P(`use_idea`,t.startMaking),P(`fork_idea`,t.forkIdea),P(`idea_scope`,t.scopeTabs),P(`lucky`,t.luckyAgain)]:e===`brief`?[...(t.prefs??[]).map(e=>P(e.id,e.label))]:[P(`reselect_prefs`,t.pickPrefs),P(`lucky`,t.lucky)]}function Jn(e){let t=e.trim();if(t.startsWith(`example:`)||t===`select_all_cats`||t===`select_all_topics`||t===`extra_notes`||t===`open_input`||t===`cancel_input`||t===`idea_scope`||t===`supplement_scope`||t===`close_inspire`||t===`open_kit`||t===`open_keeps`||t===`reshuffle_cloud`)return`form`;if(t===`iterate_confirm`||t===`start_create`)return`command`;if(t===`push_ideas`||t===`diverge_ideas`)return`form`;let n=Xn(t);return n===`lucky`||n===`start_making`||n===`use_idea`?`command`:`form`}function Yn(e){let t=e.trim();return t.startsWith(`cat:`)||t.startsWith(`topic:`)||t.startsWith(`cap:`)||t.startsWith(`combo:`)||t.startsWith(`capgroup:`)||t.startsWith(`pref:`)||t.startsWith(`prefdim:`)||t.startsWith(`example:`)||t.startsWith(`action:`)?!0:t===`other`||t===`select_all_cats`||t===`select_all_topics`}function P(e,t){return{id:e,label:t,kind:Jn(e)}}function Xn(e){let t=e.trim();return t===`lucky`||t===`lucky-again`||t===`push_ideas`||t===`diverge_ideas`?`lucky`:t===`other`||t===`cat:custom`||t===`topic:custom`?`other`:t===`use_idea`?`use_idea`:t===`use_direction`?`use_direction`:t===`fork_idea`?`fork_idea`:t===`reselect_prefs`?`reselect_prefs`:t===`idea_scope`||t===`reselect_scope`||t===`supplement_scope`?`reselect_scope`:t===`start_making`||t===`start_create`?`start_making`:t===`brief`?`brief`:t.startsWith(`cat:`)?`pick_category`:t.startsWith(`topic:`)?`pick_topic`:t.startsWith(`cap:`)||t.startsWith(`combo:`)?`pick_capability`:t.startsWith(`capgroup:`)?`pick_cap_group`:t.startsWith(`pref:`)?`pick_pref`:t.startsWith(`prefdim:`)?`pick_pref_dim`:t.startsWith(`action:`)?`pick_action`:`brief`}function F(e){let t=e.trim(),n=Xn(t),r=t.startsWith(`cat:`)?t.slice(4):void 0,i=t.startsWith(`topic:`)?t.slice(6):void 0,a=t.startsWith(`cap:`)?t.slice(4):void 0,o=t.startsWith(`combo:`)?t.slice(6):void 0,s,c;if(t.startsWith(`pref:`)){let e=t.slice(5),n=e.indexOf(`:`);n>0&&(s=e.slice(0,n),c=e.slice(n+1))}return t===`other`?{intent:n,actionId:t,label:t,categoryId:`custom`}:{intent:n,actionId:t,label:t,categoryId:r===`custom`?`custom`:r,topicId:i===`custom`?`custom`:i,capabilityId:a,comboId:o,prefId:s,prefValue:c}}function I(e){return e.replace(/\s+/g,` `).trim().toLowerCase()}function Zn(e,t){let n=e.trim();if(!n)return null;let r=I(n);for(let e of t)if(e.id===n||I(e.label)===r)return{...F(e.id),label:e.label};for(let e of $n)if(e.texts.some(e=>I(e)===r)){let r=t.find(t=>Xn(t.id)===e.intent);return r?{...F(r.id),label:r.label}:{...F(e.intent),label:n}}return null}function Qn(e){let t=e?.find(e=>e.role===`system`),n=typeof t?.content==`string`?t.content:``;return n.includes(`对应到当前选项`)?`intent`:n.includes(`想一条可立刻动手做的`)||n.includes(`Invent one Sepzok light-app idea`)||n.includes(`Invent one Sepzok standalone webpage idea`)?`idea`:n.includes(`改写一批随造轻应用点子`)||n.includes(`Rewrite a batch of Sepzok light-app ideas`)?`brainstorm_rewrite`:n.includes(`为随造轻应用搭配写点子`)||n.includes(`Write ideas for Sepzok light-app mixes`)?`brainstorm_mix`:n.includes(`选题拆一批可组合的要素`)||n.includes(`Break a Sepzok light-app brief into combinable parts`)||n.includes(`方向词种子改由固定目录抽样`)||n.includes(`Direction seeds come from the fixed app|game taxonomy`)?`brainstorm`:`brief`}var $n,er;function tr(){return(tr=e((()=>{Ae(),p(),Se(),Rn(),$n=[{intent:`lucky`,texts:`丢弃.出一个.再出一个.出多个.再出一批.出个点子.再出个点子.帮我想一个.再想一个.换个角度.再大胆一点.推出点子.推出几个点子.再推一批.发散成点子.找灵感.discard.one idea.suggest an idea.get an idea.another idea.another angle.something bolder.suggest ideas.find ideas.expand into ideas`.split(`.`)},{intent:`start_making`,texts:[`开始制作`,`开始做`,`按这个做`,`start making`,`use this`]},{intent:`use_direction`,texts:[`用这个方向`,`use this direction`]},{intent:`use_idea`,texts:[`就用这个`,`用这个点子做应用`,`用第一张`,`用第一张做`,`就用第一张`,`用最新这个`,`就用最新这个`,`执行`,`make this app`,`use this idea`,`use the first`,`use the latest`]},{intent:`fork_idea`,texts:[`去新对话里创建`,`去新的对话里创建`,`用这个点子另做一款`,`另做一款`,`create in a new chat`,`make another from this`]},{intent:`other`,texts:[`其他`,`other`]},{intent:`reselect_prefs`,texts:[`选偏好`,`重新选择偏好`,`preferences`]},{intent:`reselect_scope`,texts:[`选题`,`scope`]}],er=new Set([`use_idea`,`start_making`])})))()}function nr(e){let t=e??(typeof location<`u`?location.search:``);return new URLSearchParams(t)}function rr(e){let t=Number.parseInt(nr(e).get(`pocket-create-idea-hold`)||``,10);return!Number.isFinite(t)||t<=0?0:Math.min(t,3e4)}function ir(e){return nr(e).has(cr)}function ar(){return new Promise(e=>{if(typeof requestAnimationFrame!=`function`||globalThis.document?.hidden){setTimeout(e,0);return}let t=setTimeout(()=>{cancelAnimationFrame(n),e()},100),n=requestAnimationFrame(()=>{clearTimeout(t),setTimeout(e,0)})})}function or(e,t){if(!ir())return;let n={t:typeof performance<`u`?performance.now():Date.now(),event:e,...t||{}};if(console.info(`[idea-freeze]`,e,t??``),typeof window<`u`)try{let e=window,t=e.__ideaFreezeLog??[];t.push(n),e.__ideaFreezeLog=t.slice(-80)}catch{}}function sr(e){if(ir()&&typeof window<`u`)try{let t=window;t.__ideaFreezeApply=(t.__ideaFreezeApply??0)+1,e.overflow!==e.nextOverflow&&(t.__ideaFreezeOverflowFlips=(t.__ideaFreezeOverflowFlips??0)+1,or(`live-overflow`,{apply:t.__ideaFreezeApply,flips:t.__ideaFreezeOverflowFlips,...e}))}catch{}}var cr;function lr(){return(lr=e((()=>{cr=`pocket-debug-idea`})))()}function ur(e){let t=[...e.messages??[]].reverse().find(e=>e.role===`assistant`&&e.kind===`idea`);return[e.name,le(t?.content||``),pr(e.files)]}function dr(e,t,n){return{accept:e(`studio.ask.accept`),continueEdit:e(`studio.ask.continueEdit`),appName:t,tr:e,names:n?.names}}function fr(e,t){let n=e?.trim()||``;if(!n)return!0;let r=n.toLowerCase();return Sr.has(r)?!0:t?[`library.apps.defaultName`,`errors.db.unnamedApp`].some(e=>t(e).trim().toLowerCase()===r):!1}function pr(e){let t=e?.[`index.html`]||``,n=t.match(/<h1\b[^>]*>([^<]+)<\/h1>/i);return n?.[1]?n[1].replace(/\s+/g,` `).trim():t.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/\s+/g,` `).trim()||``}function mr(e){let t=e.tr??c;for(let n of e.names??[]){let e=n?.trim()||``;if(e&&!fr(e,t))return e}return t(`studio.ask.appFallback`)}function hr(e){let t=(e.agentQuestion||``).trim();if(t)return t;if(e.purpose&&e.purpose!==`feedback`)return``;let n=e.tr??c;return n(`studio.ask.previewQuestion`,{name:mr({names:[...e.names??[],e.appName],tr:n})})}function gr(e){return!e||Object.keys(e).length===0?!1:!_(e)}function _r(e,t){let n=hr({purpose:e.purpose,agentQuestion:e.question,appName:t.appName,tr:t.tr,names:[...t.names??[],t.appName]});return{...e,question:n,acceptLabel:t.accept,continueEditLabel:t.continueEdit}}function vr(e,t){let n=t.agentQuestion.trim(),r=t.displayQuestion.trim();if(!r)return e;let i=[...e].reverse().findIndex(e=>e.kind===`ask`),a=i>=0?e.length-1-i:-1,o=a>=0?e[a]:void 0;return o?.content===r?e:o&&n&&o.content===n&&n!==r?e.map((e,t)=>t===a?{...e,content:r}:e):e.some(e=>e.kind===`ask`&&e.content.trim()===r)?e:[...e,t.append(r)]}function yr(e){return!1}function br(e){if(e.asIdea)return{skipBrief:!0,skipCustomWrap:!0,attachGuide:!1,skipGuide:!0,stampLayout:!1,injectEmptyPrefs:!1};let t=!!e.skipBrief;return{skipBrief:!0,skipCustomWrap:!0,attachGuide:t&&e.emptyFirstCreate,skipGuide:!1,stampLayout:!1,injectEmptyPrefs:t&&e.emptyFirstCreate}}function xr(e){return yr(e)?(e.onBrief(),`brief`):(e.onAgent(),`agent`)}var Sr;function Cr(){return(Cr=e((()=>{et(),g(),o(),Sr=new Set([`未命名应用`,`untitled app`,`untitled`,`新应用`])})))()}function wr(){return{...l(`新应用`).files}}function Tr(e){if(e.raw!==void 0)return e.raw;if(e.name===`write_file`){let t=e.arguments&&typeof e.arguments==`object`?{...e.arguments}:{};return e.path!==void 0&&!(`path`in t)&&(t.path=e.path),!(`contents`in t)&&!(`content`in t)&&(t.contents=e.contents??e.content??``),JSON.stringify(t)}return JSON.stringify(e.arguments??{})}function Er(e,t){return{id:`create-replay-${t}`,choices:[{finish_reason:e.finishReason??`tool_calls`,message:{role:`assistant`,content:e.content??``,tool_calls:e.tools.map((e,n)=>({id:`call_${t}_${n}`,type:`function`,function:{name:e.name,arguments:Tr(e)}}))}}],usage:{prompt_tokens:8,completion_tokens:8,total_tokens:16}}}function L(e){return e.completions.map((e,t)=>{let n=Er(e,t+1).choices[0],r=n?.message;return{content:r?.content??``,tool_calls:r?.tool_calls??[],finish_reason:n?.finish_reason??`tool_calls`}})}function Dr(e,t){let n=String(t||``).trim();if(!n)throw Error(`create-replay: loop document requires appId`);return{format:`sepzap-studio-loop-fixture`,version:1,appId:n,systemPrompt:`You are a Studio helper. Use tools when editing files.`,tools:[`read_file`,`write_file`,`edit_file`,`list_files`,`grep_file`,`update_create_plan`,`set_meta`,`set_icon`,`check_preview`,`run_tests`,`ask_user`,`finish`],starterFiles:wr(),phases:{plan:{llm:L(Tt(e.plan,wr()))},layout:{llm:L(e.layout)},layoutIterate:{llm:L(e.layoutIterate)},fill:{llm:L(e.fill)},fillIterate:{llm:L(e.fillIterate)}},noTools:e.noTools}}function Or(){return(Or=e((()=>{s(),T()})))()}function kr(e,t,n,r,i,a,o){return{id:e,entry:`empty-brief`,brief:{prompt:n,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:t,goal:r.join(`；`)}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{plan:r,name:t,icon:{id:`note`,color:`#f0f5f2`,background:`#0f766e`}}}]}]},layout:{completions:[{tools:[{name:`read_file`,arguments:{path:`index.html`}},{name:`read_file`,arguments:{path:`styles.css`}},{name:`read_file`,arguments:{path:`main.js`}},{name:`write_file`,path:`index.html`,contents:i},{name:`write_file`,path:`styles.css`,contents:Ar},{name:`write_file`,path:`main.js`,contents:a},{name:`set_meta`,arguments:o},{name:`update_create_plan`,arguments:{name:t,icon:{id:`note`,color:`#f0f5f2`,background:`#0f766e`},items:r.map((e,t)=>({id:`i${t+1}`,label:e,status:`done`}))}},{name:`check_preview`},{name:`finish`}]}]},layoutIterate:z,fill:z,fillIterate:z}}var R,z,Ar,jr,Mr,Nr,Pr,Fr,Ir;function Lr(){return(Lr=e((()=>{R=`light:e2e-action-provide`,z={completions:[]},Ar=`html, body {
  margin: 0;
  min-height: 100%;
  color: #1a2230;
  font-family: system-ui, "PingFang SC", sans-serif;
  background: #f3f6fb;
}
*, *::before, *::after { box-sizing: border-box; }
button, textarea {
  font: inherit;
  color: inherit;
  appearance: none;
  -webkit-appearance: none;
}
button { border: 0; background: none; cursor: pointer; padding: 0; }
textarea {
  width: 100%;
  min-height: 44px;
  border: 1px solid #c9d3e0;
  border-radius: 8px;
  padding: 10px 12px;
  background: #fff;
  resize: vertical;
}
.app {
  max-width: 440px;
  margin: 0 auto;
  padding: 20px 16px 32px;
}
.brand { margin: 0; font-size: 0.85rem; letter-spacing: 0.04em; }
.tagline, .pad-lead, .route-lead, .empty, .colophon, .result {
  margin: 8px 0 0;
  color: #5a6574;
  font-size: 0.92rem;
}
.pad-title, .route-title { margin: 8px 0 0; font-size: 1.35rem; }
.field-label { display: block; margin: 16px 0 6px; font-size: 0.85rem; }
.btn {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 12px;
  border-radius: 8px;
  background: #1f4ea3;
  color: #fff;
}
.slip-list { margin: 12px 0 0; padding: 0; list-style: none; }
.slip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0 0 8px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #d7e0eb;
}
.pill { display: inline-block; margin-top: 8px; font-size: 0.8rem; }
.pill.is-ok { color: #1b6b45; }
.pill.is-err { color: #a12626; }
.banner, .toast { margin-top: 8px; }
`,jr=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <p class="brand">记一条</p>
    <p class="tagline">写下这一句，或等其它应用送来</p>
    <span class="pill" id="cap-pill" hidden>检测中</span>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <h1 class="pad-title">写下这一句</h1>
    <p class="pad-lead">写好后点记下。其它应用送来时会出现在下面。</p>
    <label class="field-label" for="note">这一句</label>
    <textarea id="note" rows="4" maxlength="400" autocomplete="off"></textarea>
    <button type="button" class="btn" id="btn-save">记下</button>
    <p class="result" id="out" hidden></p>
    <p class="pad-lead">已记下</p>
    <ul class="slip-list" id="log"></ul>
    <p class="empty" id="log-empty">还没有记下的句子。</p>
    <p class="colophon">记一条 · 数据只在本机</p>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,Mr=`var PREFIX = 'sepzap-replay-action-provide-'
var KEYS = { note: PREFIX + 'note', log: PREFIX + 'log' }
function byId(id) { return document.getElementById(id) }
function loadJSON(key, fallback) {
  try {
    var raw = localStorage.getItem(key)
    if (raw == null) return fallback
    return JSON.parse(raw)
  } catch (e) { return fallback }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch (e) { return false }
}
function hasQuick() {
  return typeof sepzok !== 'undefined' && sepzok.quickAction && typeof sepzok.quickAction.consume === 'function'
}
function renderLog(list) {
  var ul = byId('log')
  var empty = byId('log-empty')
  if (!ul) return
  ul.textContent = ''
  if (!list || !list.length) {
    ul.hidden = true
    if (empty) empty.hidden = false
    return
  }
  ul.hidden = false
  if (empty) empty.hidden = true
  list.slice().reverse().forEach(function (item) {
    var li = document.createElement('li')
    li.className = 'slip'
    var strong = document.createElement('strong')
    strong.textContent = item.text || '（空）'
    var span = document.createElement('span')
    span.textContent = item.from === 'invoke' ? '其它应用送来' : '本页记下'
    li.appendChild(strong)
    li.appendChild(span)
    ul.appendChild(li)
  })
}
function pushLog(text, from) {
  var list = loadJSON(KEYS.log, [])
  if (!Array.isArray(list)) list = []
  list.push({ text: text, from: from, at: Date.now() })
  saveJSON(KEYS.log, list)
  renderLog(list)
}
function saveNote(from) {
  var text = String(byId('note').value || '').trim()
  saveJSON(KEYS.note, byId('note').value)
  if (!text) return false
  pushLog(text, from)
  return true
}
var note = byId('note')
note.value = loadJSON(KEYS.note, '') || ''
byId('btn-save').addEventListener('click', function () { saveNote('local') })
renderLog(loadJSON(KEYS.log, []))
if (!hasQuick()) {
  byId('api-banner').hidden = false
  byId('api-banner').textContent = '当前环境无法读取发来的句子。'
} else {
  sepzok.quickAction.consume().then(function (pending) {
    if (!pending || pending.id !== 'write') return
    var text = pending.arguments && typeof pending.arguments.text === 'string'
      ? pending.arguments.text.trim()
      : ''
    if (text) note.value = text
    saveJSON(KEYS.note, note.value)
    byId('out').hidden = false
    byId('out').textContent = text ? ('其它应用送来：' + text) : '其它应用打开了记一条'
    if (text) saveNote('invoke')
  }).catch(function () {})
}
`,Nr=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>调用记一条</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <div class="app" id="app">
    <p class="brand">调用记一条</p>
    <p class="tagline">把这一句送到记一条</p>
    <span class="pill" id="cap-pill" hidden>检测中</span>
    <div class="banner" id="api-banner" hidden></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <h1 class="route-title">记一条</h1>
    <p class="route-lead" id="route-lead">写好后点送到记一条。</p>
    <label class="field-label" for="text">这一句</label>
    <textarea id="text" rows="4" maxlength="400" autocomplete="off"></textarea>
    <button type="button" class="btn" id="btn-send">送到记一条</button>
    <p class="result" id="out">还没有送出。</p>
    <p class="colophon">调用记一条 · 数据只在本机</p>
  </div>
  <script src="./main.js"><\/script>
</body>
</html>
`,Pr=`var PREFIX = 'sepzap-replay-action-invoke-'
var KEYS = { text: PREFIX + 'text' }
var TARGET = { connectionId: '${R}', capability: 'write' }
function byId(id) { return document.getElementById(id) }
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch (e) { return false }
}
function hasInvoke() {
  return typeof sepzok !== 'undefined' && sepzok.capability && typeof sepzok.capability.invoke === 'function'
}
async function send() {
  var text = String(byId('text').value || '').trim()
  saveJSON(KEYS.text, byId('text').value)
  if (!text) {
    byId('out').textContent = '先写一句'
    return
  }
  if (!hasInvoke()) {
    byId('out').textContent = '当前环境送不到其它应用。'
    return
  }
  byId('btn-send').disabled = true
  byId('out').textContent = '正在送出…'
  try {
    await sepzok.capability.invoke(TARGET.connectionId, TARGET.capability, { text: text })
    byId('out').textContent = '已送到记一条。'
  } catch (err) {
    byId('out').textContent = String((err && (err.message || err.code)) || err || '发送失败。')
  } finally {
    byId('btn-send').disabled = false
  }
}
byId('btn-send').addEventListener('click', send)
`,Fr=kr(`action-provide-v1`,`记一条`,`记一条，能写下并收下其它应用送来的一句`,[`本页能写下并记下句子`,`其它应用送来一句时列入已记下`],jr,Mr,{colorScheme:`light`,themeColor:`#f3f6fb`,quickActions:[{id:`write`,label:`记下`}]}),Ir=kr(`action-invoke-v1`,`调用记一条`,`调用记一条，把这一句送到记一条`,[`输入一句`,`点送到后一次性送到记一条`],Nr,Pr,{colorScheme:`light`,themeColor:`#f3f6fb`,requestedCapabilities:[{connectionId:R,capabilities:[`write`]}]})})))()}function Rr(e,t,n){let r=t=>({name:`update_create_plan`,arguments:{name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`加一笔`,status:`done`},{id:`i2`,label:`看合计`,status:`done`},{id:`i3`,label:e,status:t}]}});return{completions:[{tools:[{name:`read_file`,arguments:{path:t}},r(`doing`),{name:`write_file`,path:t,contents:n},r(`done`),{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]}}var zr,Br,Vr,Hr,Ur,Wr,Gr,Kr;function qr(){return(qr=e((()=>{zr=`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
  <title>记花销</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <main id="app">
    <h1>记花销</h1>
    <p class="sum" id="sum">合计 0</p>
    <form id="add-form">
      <label>金额 <input id="amount" type="text" inputmode="decimal" autocomplete="off" /></label>
      <label>备注 <input id="note" type="text" autocomplete="off" /></label>
      <button type="submit">加上</button>
    </form>
    <ul id="list"></ul>
    <p id="empty" class="empty">还没有记录</p>
  </main>
  <script src="./main.js"><\/script>
</body>
</html>
`,Br=`:root {
  --vvh: 100dvh;
  --paper: #f4f6fa;
  --ink: #14201a;
  --muted: #5c6b63;
  --line: #d8dee6;
  --accent: #0f8f5c;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: var(--vvh, 100dvh);
  background: var(--paper);
  color: var(--ink);
  font-family: system-ui, "PingFang SC", sans-serif;
}
#app {
  padding: calc(20px + var(--safe-t, env(safe-area-inset-top, 0px))) 20px calc(24px + env(safe-area-inset-bottom));
  max-width: 28rem;
  margin: 0 auto;
}
h1 { font-size: 1.35rem; margin: 0 0 8px; }
.sum { margin: 0 0 16px; color: var(--muted); font-size: 1rem; }
form { display: grid; gap: 10px; margin-bottom: 16px; }
label { display: grid; gap: 4px; font-size: 0.9rem; }
input, button {
  appearance: none;
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
  padding: 10px 12px;
  background: #fff;
  color: inherit;
}
button {
  background: var(--accent);
  color: #fff;
  border-color: transparent;
  min-height: 44px;
}
.empty { color: var(--muted); }
#list { list-style: none; padding: 0; margin: 0; }
`,Vr=`function byId(id) {
  return document.getElementById(id)
}
var KEY = 'pocket.expense.v1'
function loadRows() {
  try {
    var raw = localStorage.getItem(KEY)
    var rows = raw ? JSON.parse(raw) : []
    return Array.isArray(rows) ? rows : []
  } catch (err) {
    return []
  }
}
function saveRows(rows) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rows))
  } catch (err) {}
}
function render(rows) {
  rows = Array.isArray(rows) ? rows : loadRows()
  var list = byId('list')
  var empty = byId('empty')
  var sumEl = byId('sum')
  if (!list || !empty || !sumEl) return
  list.innerHTML = ''
  var total = 0
  rows.forEach(function (row) {
    total += Number(row.amount) || 0
    var li = document.createElement('li')
    li.textContent = row.amount + (row.note ? ' · ' + row.note : '')
    list.appendChild(li)
  })
  empty.hidden = rows.length > 0
  sumEl.textContent = '合计 ' + total
}
function bind() {
  var form = byId('add-form')
  if (form) {
    form.addEventListener('submit', function (event) {
      event.preventDefault()
      var amountEl = byId('amount')
      var noteEl = byId('note')
      var amount = amountEl && 'value' in amountEl ? String(amountEl.value || '').trim() : ''
      var note = noteEl && 'value' in noteEl ? String(noteEl.value || '').trim() : ''
      if (!amount) return
      var rows = loadRows()
      rows.unshift({ amount: amount, note: note })
      saveRows(rows)
      if (amountEl && 'value' in amountEl) amountEl.value = ''
      if (noteEl && 'value' in noteEl) noteEl.value = ''
      render(rows)
    })
  }
  render()
}
bind()
`,Hr=Br.replace(`h1 { font-size: 1.35rem; margin: 0 0 8px; }`,`h1 { font-size: 1.75rem; margin: 0 0 8px; }`),Ur=Hr.replace(`.sum { margin: 0 0 16px; color: var(--muted); font-size: 1rem; }`,`.sum { margin: 0 0 16px; color: var(--muted); font-size: 1.65rem; }`),Wr=`pocketTest.run(function () {
  var total = Number(document.getElementById('sum').textContent.replace('合计 ', ''))
  pocketTest.fill('#amount', '12')
  pocketTest.fill('#note', '午餐')
  pocketTest.click('#add-form button')
  pocketTest.expectText('#list li:first-child', '12 · 午餐')
  pocketTest.expectText('#sum', '合计 ' + (total + 12))
})
`,Gr={id:`expense-v1`,entry:`empty-brief`,brief:{prompt:`记花销，能加一笔和看合计`,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:`记花销`,goal:`能加一笔和看合计`},{title:`喝水记录`,goal:`按杯记下今天喝了几杯`}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3},brainstorm:{parts:[`地铁`,`单手`,`嘈杂`,`摸鱼`,`便签`,`排队`,`雨天`,`夜班`,`锁屏`,`倒计时`,`拍照`,`通勤`,`耳机`,`电梯`,`阳台`,`厨房`,`走路`,`会议`,`等车`,`便利店`],mixes:[{mix:`地铁+单手`,idea:`通勤挤车时单手点一下记下要买的东西`},{mix:`嘈杂+便签`,idea:`吵闹场合用便签条记下待会儿要回的话`},{mix:`雨天+倒计时`,idea:`等雨停时开个倒计时提醒出门`},{mix:`夜班+锁屏`,idea:`夜班间隙在锁屏看还差几分钟休息`},{mix:`排队+拍照`,idea:`排队时拍货架照，回家再对照补货`},{mix:`厨房+会议`,idea:`开会前在厨房备料清单勾完再出门`},{mix:`电梯+走路`,idea:`下电梯后按步数记今天走动了多少`},{mix:`等车+耳机`,idea:`等车时用耳机听一段今日待办摘要`}]}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{plan:[`加一笔`,`看合计`],name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`}}}]}]},layout:{completions:[{tools:[{name:`list_files`,arguments:{}},{name:`write_file`,path:`index.html`,contents:zr},{name:`write_file`,path:`styles.css`,contents:Br},{name:`write_file`,path:`main.js`,contents:Vr},{name:`write_file`,path:`tests/ui.js`,contents:Wr},{name:`set_meta`,arguments:{colorScheme:`light`,themeColor:`#f4f6fa`}},{name:`update_create_plan`,arguments:{name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`加一笔`,status:`done`},{id:`i2`,label:`看合计`,status:`done`}]}},{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]},layoutIterate:Rr(`放大标题`,`styles.css`,Hr),fill:Rr(`保存每笔花销`,`main.js`,Vr),fillIterate:Rr(`放大合计金额`,`styles.css`,Ur)},Kr={...Gr,id:`remix-v1`,entry:`remix`,remix:{exampleId:`sepzok-ledger`}}})))()}var B,Jr;function Yr(){return(Yr=e((()=>{B=[{name:`read_file`,arguments:{path:`index.html`}},{name:`read_file`,arguments:{path:`styles.css`}},{name:`read_file`,arguments:{path:`main.js`}},{name:`set_meta`,arguments:{requestedCapabilities:[{connectionId:`sepzok-voxel`,capabilities:[`world`],description:`方块世界`}]}},{name:`write_file`,path:`index.html`,contents:`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>宫殿小岛</title>
  <link rel="stylesheet" href="./styles.css" />
</head>
<body>
  <p id="island-hud">宫殿小岛</p>
  <script src="./main.js"><\/script>
</body>
</html>
`},{name:`write_file`,path:`styles.css`,contents:`html, body {
  margin: 0;
  background: transparent;
  color: #1a2230;
  font-family: system-ui, "PingFang SC", sans-serif;
  pointer-events: none;
}
#island-hud {
  position: absolute;
  left: 12px;
  top: 12px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.88);
  font-size: 0.9rem;
}
`},{name:`write_file`,path:`main.js`,contents:`(function () {
  var tries = 0
  function place() {
    if (
      typeof sepzok === 'undefined' ||
      !sepzok.voxel ||
      typeof sepzok.voxel.current !== 'function'
    ) {
      tries += 1
      if (tries < 20) window.setTimeout(place, 250)
      return
    }
    sepzok.voxel
      .current()
      .then(function (world) {
        return world.placeStamp({
          kind: 'tree',
          style: 'oak',
          origin: { x: 4, z: 4 },
          facing: 'north',
        }).then(function () {
          return world.lookAt({ origin: { x: 4, y: 6, z: 4 } })
        })
      })
      .catch(function () {
        tries += 1
        if (tries < 20) window.setTimeout(place, 250)
      })
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', place)
  } else {
    place()
  }
})()
`},{name:`update_create_plan`,arguments:{name:`宫殿小岛`,icon:{id:`home`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`能走上去看风景`,status:`done`}]}},{name:`check_preview`},{name:`finish`}],Jr={id:`voxel-v1`,entry:`empty-brief`,brief:{prompt:`做一个宫殿小岛的方块世界，能走上去看风景`,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:`宫殿小岛`,goal:`能走上去看风景`}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3}},plan:{completions:[{tools:B}]},layout:{completions:[{tools:B}]},layoutIterate:{completions:[]},fill:{completions:[{tools:B}]},fillIterate:{completions:[]}}})))()}function Xr(e){return JSON.stringify(e).includes(R)}function Zr(e,t){let n=String(t||``).trim();if(!ri.test(n))throw Error(`create-replay: provideConnectionId must be light:<id>`);let r=JSON.stringify(e);if(!r.includes(`light:e2e-action-provide`))throw Error(`create-replay: ${e.id} has no provide connection placeholder`);return JSON.parse(r.split(R).join(n))}function Qr(e){let t=H[e];if(!t)throw Error(`unknown create replay: ${e}`);return t}function $r(){return Object.keys(H)}async function ei(e){let t=a()===`en`?`en`:`zh-CN`;if(e.startsWith(`studio-`)&&Ge)return Ge(e,t);let n=ii[t][e];if(!n)throw Error(c(`chrome.remix.missingId`,{id:e}));let r;try{r=JSON.parse(JSON.stringify((await n()).default))}catch(t){let n=t instanceof Error?t.message:``;throw Error(n?c(`chrome.remix.missingDetail`,{id:e,message:n}):c(`chrome.remix.missingId`,{id:e}))}if(!r?.promo)throw Error(c(`chrome.remix.missingId`,{id:e}));return me({turns:r.promo.turns,totals:r.promo.totals,upstream:r.promo.upstream}),r}function ti(e=typeof location<`u`?location.search:``){let t=new URLSearchParams(e.startsWith(`?`)?e:`?${e}`).get(`pocket-create-replay`)?.trim()??``;return t&&H[t]?t:null}var ni,V,H,ri,ii;function ai(){return(ai=e((()=>{Ke(),o(),Lr(),qr(),Yr(),d(),r(),ni=`pocket-create-replay`,V=`create-replay-llm`,H={"expense-v1":Gr,"remix-v1":Kr,"voxel-v1":Jr,"action-provide-v1":Fr,"action-invoke-v1":Ir},ri=/^light:[A-Za-z0-9._-]+$/,ii={"zh-CN":{"promo-s1-rest":()=>n(()=>import(`./promo-s1-rest-CX-Br48V.js`),__vite__mapDeps([0,1])),"promo-s2-whack":()=>n(()=>import(`./promo-s2-whack-BklZQLi0.js`),__vite__mapDeps([2,1])),"promo-s3-ledger":()=>n(()=>import(`./promo-s3-ledger-uf0jGqza.js`),__vite__mapDeps([3,1])),"promo-s4-list":()=>n(()=>import(`./promo-s4-list-cbMvuroO.js`),__vite__mapDeps([4,1]))},en:{"promo-s1-rest":()=>n(()=>import(`./promo-s1-rest-BdejWyo7.js`),__vite__mapDeps([5,1])),"promo-s2-whack":()=>n(()=>import(`./promo-s2-whack-BO79Vs78.js`),__vite__mapDeps([6,1])),"promo-s3-ledger":()=>n(()=>import(`./promo-s3-ledger-DSQziPLv.js`),__vite__mapDeps([7,1])),"promo-s4-list":()=>n(()=>import(`./promo-s4-list-yWrHBG1Y.js`),__vite__mapDeps([8,1]))}}})))()}function U(e){Te(J,K,e)}function oi(){if(typeof window>`u`)return!1;let e=window.SepzokAndroid;if(!e||typeof e.createReplayLabAllowed!=`function`)return!1;try{return e.createReplayLabAllowed()===!0}catch{return!1}}function si(e){return!!(e?.dev??!1)||oi()}function ci(e,t){Y&&Y.appId===t&&(Y.promoContinue={edits:[...e.promo?.edits??[]],index:0})}function li(e){let t=e.productRemixReplayId?.trim(),n=String(e.id||``).trim();return!t||!n||!Y||Y.appId!==n||!Y.promoContinue||_(e.files)?!1:gr(e.files)}function ui(e){let t=String(e||``).trim();if(!t||!Y||Y.appId!==t)return null;let n=Y.promoContinue;if(!n)return null;if(n.index<n.edits.length){let e=n.edits[n.index];return n.index+=1,{kind:`edit`,text:e}}return Y.promoContinue=null,null}function di(e){let t={...l(`新应用`).files},n=Tt(e.plan,t);return n===e.plan?e:{...e,plan:n}}function fi(){if(!K||!J)throw Error(c(`chrome.remix.replayRequired`))}function pi(e){Q?.(),Q=null;let t=e.promo?.hostEnvironment;t&&(Ye(async()=>t.lightApps.map(e=>({...e,updatedAt:Date.now()}))),Fe({id:Z,kind:`capability`,space:Pe.http,provides:[Pe.http],requires:[],layer:`L1`,titleKey:`settings.hostPlugin.http.title`,summaryKey:`settings.hostPlugin.http.summary`,resolveState:()=>`active`}),Ne(Z),Q=()=>{qe(),Je(Z),ze(Z)})}function mi(e,t,n){let r=String(t||``).trim(),a=String(n||``).trim();if(!r)throw Error(`create-replay: product remix requires appId`);if(!a)throw Error(`create-replay: product remix requires remixId`);let o=di(e);W(o),pi(e),Y={remixId:a,appId:r,promoContinue:null},U({kind:`app`,appId:r}),b(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),We(async()=>({ok:!0,logs:[]})),Ue(X),i(!0),ci(o,r);let s={...Dr(o,r),id:o.id};return yi(JSON.stringify(s)),fi(),o}function hi(){return Y!=null}function gi(e){if(!ie())return;let t=String(e.id||``).trim();if(t){if(Y){let n=e.productRemixReplayId?.trim();if(n&&n===Y.remixId&&t===Y.appId)return;G()}else xe(t)}}function _i(e){if(!Y)return;let t=String(e||``).trim();t&&Y.appId===t||G()}async function vi(e){let t=e.productRemixReplayId?.trim();if(!t)return;let n=m();if(Y&&Y.remixId===t&&Y.appId===e.id&&ie()&&n?.kind===`app`&&n.appId===e.id)return;let r=`${e.id}:${t}`;if($?.key===r)return $.run;let i=(async()=>{try{mi(di(await ei(t)),e.id,t)}catch(e){throw G(),e}})(),a={key:r,run:i};$=a;try{await i}finally{$===a&&($=null)}}function yi(e){if(typeof window>`u`)return;let t=String(e??``),n=!!t.trim()&&oi(),r=window.SepzokAndroid;if(!r||typeof r.setProductRemixDocument!=`function`){if(n)throw Error(c(`chrome.remix.nativeBridgeRequired`));return}let i=window.__sepzokHostBridgeToken?.trim()||``,a=r.setProductRemixDocument(i,t);if(typeof a!=`string`||!a.trim()){if(n)throw Error(c(`chrome.remix.nativeBridgeRequired`))}else try{let e=JSON.parse(a);if(e.ok===!1)throw Error(e.error||c(`chrome.remix.nativeBridgeRequired`))}catch(e){if(e instanceof SyntaxError){if(n)throw Error(c(`chrome.remix.nativeBridgeRequired`));return}throw e}}function bi(e){if(typeof window>`u`)return;let t=window.SepzokAndroid;if(!t||typeof t.setCreateReplayLab!=`function`)return;let n=window.__sepzokHostBridgeToken?.trim()||``,r=t.setCreateReplayLab(n,e??``);if(typeof r==`string`&&r.trim())try{let t=JSON.parse(r);if(t.ok===!1){if(!e)return;throw Error(t.error||`setCreateReplayLab failed`)}}catch(e){if(e instanceof SyntaxError)return;throw e}}function xi(e,t){if(!si(t))throw Error(`create-replay lab is not allowed`);let n=Qr(e);if(Xr(n)){if(!t?.provideConnectionId)throw Error(`create-replay: ${e} needs provideConnectionId`);n=Zr(n,t.provideConnectionId)}i(!0),W(n),U({kind:`lab`}),b(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),Ue(X);try{bi(e)}catch(e){throw G(),e}return n}function Si(){let e=[Me({id:`create-replay`,name:`Create replay`,apiKey:`sk-create-replay`,baseUrl:`https://create-replay.local/v1`,models:[`create-replay`]})];return{apiKey:`sk-create-replay`,baseUrl:`https://create-replay.local/v1`,model:`create-replay`,providers:e,effortBindings:ke(null,e),aiTransport:`byok`}}function Ci(){U({kind:`lab`})}function W(e,t){ae(),Y=null;let n=jt(e)?e:null,r=n?null:e,i={plan:0,layout:0,layoutIterate:0,fill:0,fillIterate:0},a=0,o=0;q=()=>{let e={};for(let t of Object.keys(i))e[t]=n?Math.max(0,Et(n,t).length-i[t]):0;return e};let s=``,c=!1,l=++Ei,u=()=>{if(l!==Ei)throw Error(`create-replay: superseded by a newer install`)};return Je(V),ze(V),J={chatCompletions:async e=>{if(u(),!e.body?.tools?.length){let t=Qn(e.body?.messages),r;if(!n)throw Error(`create-replay: no-tools rounds need a fixture`);let i=t===`idea`?o:0;if(r=t===`idea`?At(n,i,e.body?.messages)??kt(n,t,i):kt(n,t,i),t===`idea`){let e=rr();e>0&&(or(`idea-hold`,{hold:e,usedIdea:i}),await new Promise(t=>{setTimeout(t,e)}),u()),o+=1}return e.onContent?.(r),{status:200,text:JSON.stringify({id:`create-replay-${t}`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:r}}],usage:{prompt_tokens:4,completion_tokens:4,total_tokens:8}})}}let l=xt(e.body?.messages);if((l!==s||bt(e.body?.messages))&&(s=l,c=!1),c)return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-stop`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};if(!t?.forcePhase&&Ct(l))return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-skip-autofix`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};let d;if(n){let r=t?.forcePhase??w(l),a=Et(n,r);if(d=a[i[r]],!d&&!t?.forcePhase&&r===`plan`&&(r=`layout`,a=Et(n,r),d=a[i[r]]),!d)return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-stop-${r}`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};i[r]+=1}else{if(d=r?.[a],!d)throw Error(`create-replay: no more completions`);a+=1}u(),t?.forcePhase&&(c=!0);let f=Er(d,a+Object.values(i).reduce((e,t)=>e+t,0));return e.onContent?.(d.content??``),{status:200,text:JSON.stringify(f)}}},K=!0,U({kind:`lab`}),G}function wi(){return q?q():null}function G(){q=null,Ei+=1,Q?.(),Q=null,Je(V),ze(V),K=!1,J=null,Y=null,U(null),b(null),We(null),Ue(null),i(!1),bi(null),yi(``)}function Ti(e){if(!(e?.dev??!1))return null;let t=ti(e?.search);return!t||Xr(Qr(t))?null:xi(t,{dev:!0})}var Ei,K,q,J,Y,X,Z,Q,$;function Di(){return(Di=e((()=>{te(),o(),tt(),$e(),Xe(),Re(),He(),Le(),s(),g(),tr(),lr(),Oe(),h(),Cr(),Or(),T(),ai(),Ei=0,K=!1,q=null,J=null,Y=null,X=async({waitMs:e,suite:t})=>({ok:!0,waitMs:e,suite:t,capabilityMode:`stub`,empty:!1,results:[],screenshots:[],runtimeErrors:[]}),Z=`promo-record-gateway`,Q=null,$=null})))()}var Oi=t({ACTION_PROVIDE_CONNECTION_PLACEHOLDER:()=>R,CREATE_REPLAY_PLUGIN_ID:()=>V,CREATE_REPLAY_QUERY:()=>ni,agentPromptForReplay:()=>ki,applyNativeProductRemix:()=>yi,armCreateReplayLabScopeForTests:()=>Ci,assertBuildPhase:()=>C,assertEmptyStarter:()=>Fi,assertFillIteratePhase:()=>gt,assertFillPhase:()=>ht,assertLayoutIteratePhase:()=>mt,assertLayoutPhase:()=>pt,assertProductRemixReplayReady:()=>fi,bindCreateReplayApp:()=>xe,buildCreateReplayLoopDocument:()=>Dr,clearCreateReplayBind:()=>ae,completionToOpenAi:()=>Er,createReplayBoundAppId:()=>ce,createReplayChatFacade:()=>de,createReplayLabAllowed:()=>si,createReplayRemainingTurns:()=>wi,createReplaySettings:()=>Si,ensureProductRemixReplayForApp:()=>vi,fixtureNeedsProvideConnection:()=>Xr,fixturePlanToolArgs:()=>Mi,installCreateReplayLab:()=>xi,installCreateReplayLlm:()=>W,installProductRemixReplayForApp:()=>mi,isCreateReplayActive:()=>ie,isCreateReplayAutofixUserPrompt:()=>Ct,isCreateReplayBoundTo:()=>pe,isProductRemixReplayInstalled:()=>hi,isPromoRemixEligibleForContinue:()=>li,listCreateReplayIds:()=>$r,loadCreateReplayFixture:()=>Qr,loadPromoReplayFixture:()=>ei,nativeCreateReplayLabAllowed:()=>oi,phaseToLoopLlmTurns:()=>L,pickCreateReplayToolPhase:()=>w,promoEditPromptForReplay:()=>Ai,readCreateReplayQuery:()=>ti,reconcileCreateReplayForStudioOpen:()=>gi,replayCreatePlanForPhase:()=>Ni,replayUserIntent:()=>St,runCreateReplayPhase:()=>Pi,startCreateReplayFromQuery:()=>Ti,starterFilesForReplay:()=>wr,takePromoRemixContinue:()=>ui,toolPhaseUserPrompt:()=>ji,uninstallCreateReplay:()=>G,uninstallLingeringProductCassetteUnlessApp:()=>_i,withActionInvokeProvideConnection:()=>Zr});function ki(e){return be(e.brief.prompt,`utility`,{form:e.brief.form,surface:e.brief.surface})}function Ai(e,t){return w(e)===`plan`?nt(e,t):e}function ji(e,t){return t===`plan`?ki(e):t===`layout`?`按这份计划开始做`:t===`layoutIterate`?at([{text:`标题大一点`,at:0}])||`请按这些意见改：
标题大一点`:t===`fill`?ki(e):`${Ii}，不要当作全新需求。合计大一点。`}function Mi(e){let t=(e.plan?.completions.flatMap(e=>e.tools)??[]).find(e=>e.name===`update_create_plan`)?.arguments;return!t||typeof t!=`object`?null:t}function Ni(e,t,n){let r=se(n);if(t===`plan`)return r;let i=r;if(!f(i)){let t=Mi(e);t&&(i=ye(i??null,Ce(t)))}return!f(i)||!i?i:he(i)}async function Pi(e){let t=W(e.fixture,{forcePhase:e.phase});b(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),Ue(X);let r=Ni(e.fixture,e.phase,e.files);try{let{runAppAgent:t}=await n(async()=>{let{runAppAgent:e}=await import(`./app-BF897Qqj.js`).then(e=>(e.n(),e.t));return{runAppAgent:e}},__vite__mapDeps([9,1,10,11,12,13,14,15,16,17,18,19,20]));return await t({settings:Si(),userPrompt:e.userPrompt??ji(e.fixture,e.phase),history:[],files:e.files,meta:{name:r?.name||`新应用`,description:r?.description||``,entry:`index.html`,createPlan:r,icon:r?.icon??void 0},harnessPack:e.harnessPack})}finally{b(null),t()}}function Fi(e){if(!_(e))throw Error(`replay must start from an empty starter`)}var Ii;function Li(){return(Li=e((()=>{tt(),Xe(),ve(),g(),ue(),S(),ge(),T(),Di(),Or(),ai(),te(),r(),Ii=x})))()}export{it as $,dn as A,D as B,tr as C,Kn as D,F as E,O as F,Wt as G,Lt as H,sn as I,E as J,Bt as K,mn as L,un as M,Rn as N,Pn as O,k as P,wt as Q,en as R,Jn as S,Zn as T,Ht as U,It as V,Qt as W,T as X,Pt as Y,w as Z,or as _,Di as a,nt as at,ar as b,G as c,gr as d,S as et,ur as f,vr as g,br as h,vi as i,ot as it,gn as j,on as k,_r as l,Cr as m,Li as n,st as nt,li as o,dr as p,Gt as q,Si as r,rt,ui as s,Oi as t,ct as tt,xr as u,sr as v,Yn as w,qn as x,lr as y,an as z};