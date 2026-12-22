const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/app-BTMi5Bt3.js","assets/runtime-y32wPTMz.js","assets/interpolate-C14bzfHQ.js","assets/backupAvailability-Dng7mNhr.js","assets/hostStorage-B4VB8ZDi.js","assets/attach-BPjc298S.js","assets/officialConnectionIds-CB1aBB7U.js","assets/rolldown-runtime-BWaJ3C7D.js","assets/appRestorePoint-HKbmFon1.js","assets/db-BOMerBMD.js","assets/preload-helper-7y9sWmk5.js","assets/build-hTByFGMt.js","assets/emptyStarter-DjkUSQ7p.js","assets/planFiles-CYtDS0hp.js","assets/id-CuCXEX_F.js","assets/issueJournal-Ct5D76k4.js","assets/sessionKeys-BG1D2lau.js","assets/hostLoadTrace-Ck2rgDgn.js","assets/stub-oTBDbs-9.js","assets/pocketPackHost-DH6WRLZf.js","assets/officialNetwork-CzNnuito.js","assets/store-Cr6dlkp4.js","assets/resolve-BoUz1tAk.js","assets/catalog-BF_9huku.js","assets/officialAppIds-FWrfc6Bc.js","assets/nativeHostBridge-CTC4WZ7-.js","assets/a2hs-CoWfFvqX.js","assets/parse-DfEE8sGO.js","assets/protocolWireRegistry-B7JvgTX4.js","assets/aiProviders-BluKHr_P.js","assets/slots-BBn7oHbd.js","assets/resolveEffortModel-DI__xLhi.js","assets/officialCatalog-Byb3hC_C.js","assets/serviceProfile-BjWybrMl.js","assets/prefs-CoO5uPeF.js","assets/storageKeys-BAajjC4D.js","assets/mode-Bw265dU9.js","assets/catalogPresence-CRASjSXu.js","assets/byokUi-DfUD26sc.js","assets/cloud-CF3JR3RP.js","assets/reconsent-y6_mAFOE.js","assets/react-DiG9puNi.js","assets/bridgeChannel-8Qi_HMmH.js","assets/cloudUploadLedger-DyoeEHXX.js","assets/client-neBPM9CC.js","assets/hostPermissions-_i2sL2ie.js","assets/browserHost-DYVqqz5q.js","assets/bytes-CsFAy553.js","assets/mandarin-Cd5CVdlK.js","assets/syncSpeech-5Wuj2fG_.js","assets/lucideLocal-spMksoxz.js","assets/hostWallpaperTone-nu80O8OG.js","assets/homeSnapshot-BhFCGrI_.js","assets/recentApps-0BF_v3eg.js","assets/toOpenApp-2mXYhFv8.js","assets/edition-BMdQfNz_.js","assets/persistChat-BCD4pGL5.js","assets/vfs-CdyWevLo.js","assets/paths-C69USh7o.js","assets/agentLocale-C1LAtkR2.js","assets/prefs-6ba_fQP8.js","assets/paths-IHCD2snH.js","assets/messageContent-CWVxMBJw.js","assets/finishNextSteps-B1dBQ-HT.js","assets/sync-DiwzuXrJ.js","assets/extraExamples-AsJrx-r1.js","assets/catalog-BiKe4lCJ.js","assets/shipped-BBu5mVtk.js","assets/catalog-KY-9fW71.js","assets/userVisibleLang-dHI9p2Me.js","assets/guideConstraints-CZJX6tri.js","assets/harnessPacks-GC0pPqYw.js","assets/taxonomyCore-CwBdgFBR.js","assets/createSessionCompletions-BidCLZ9G.js","assets/chatClient-Da2WFl94.js","assets/sessionAuth-BdBGRZIZ.js","assets/syncLlm-B-xlez1-.js","assets/downscaleImageDataUrl--Ks3eQLu.js"])))=>i.map(i=>d[i]);
import{r as e}from"./rolldown-runtime-BWaJ3C7D.js";import{r as t}from"./previewCheck-CCY_Dnk4.js";import{i as n,p as r}from"./previewInteract-CBPdpflD.js";import{$o as i,El as a,Ja as o,Ua as s,Zo as c,bl as l,fa as u,wl as d,yd as f}from"./appRestorePoint-HKbmFon1.js";import{u as p}from"./emptyStarter-DjkUSQ7p.js";import{Ft as m}from"./index-CJcyBwBc.js";import{i as h}from"./userVisibleLang-dHI9p2Me.js";import{_ as g,d as ee,f as te,g as ne,h as re,m as ie,p as ae,v as oe}from"./reconsent-y6_mAFOE.js";import{i as se,l as _}from"./runtime-y32wPTMz.js";import{Ot as ce,Rt as le,Vt as ue,a as de,kt as v,m as fe}from"./aiProviders-BluKHr_P.js";import{s as pe}from"./slots-BBn7oHbd.js";import{a as me,at as he,cn as ge,ht as _e,ln as ve,lt as ye,sn as be,un as xe}from"./db-BOMerBMD.js";import{d as y,f as Se}from"./createImIdeaHistory-BItxSqjz.js";import{E as b,m as Ce}from"./chatClient-Da2WFl94.js";import{i as we}from"./resolveEffortModel-DI__xLhi.js";import"./createImTurns-Celmz7fp.js";import{t as x}from"./preload-helper-7y9sWmk5.js";var S=`请据此继续修改应用`,Te=`Continue modifying the app based on what you have`,Ee=`用户改了这版要有的清单`,De=`按这份计划开始做`,Oe=`请按这些意见改`;function ke(e,t){let n=e.trim();return n?`${t===`en`?`${Te}, not as a brand-new request. `:`${S}，不要当作全新需求。`}${n}`:e}function Ae(e){if(e.skipUserMessage||e.attachGuide||!e.createPlanConfirmed||!e.hasShippedFiles)return!1;let t=e.agentUserPrompt.trim();return!(!t||t.includes(`请据此继续修改应用`)||t.includes(`Continue modifying the app based on what you have`)||t.includes(Oe)||t.includes(De)||t.includes(Ee))}function je(e,t){let n=t.trim();return n?[...e,{text:n,at:Date.now()}]:e}function Me(e){let t=e.map(e=>e.text.trim()).filter(Boolean);return t.length?`请按这些意见改：\n${t.join(`
`)}`:null}function Ne(e){return{followUp:Me(e),remaining:[]}}function Pe(e){return e.busy||e.awaitingUser}function Fe(e){return!e.hasQueuedRedirect&&!e.pausedForAsk&&!e.userStopped}var Ie=S;function C(e,t){let n=e[`index.html`]||``,r=e[`main.js`]||``;if(!n.includes(`记花销`))throw Error(`build missing title 记花销`);if(!n.includes(`还没有记录`))throw Error(`build missing empty state`);if(!/localStorage/.test(r))throw Error(`build main.js missing localStorage`);if(!/pocket\.expense/.test(r))throw Error(`build main.js missing storage prefix`);if(!/unshift|push/.test(r))throw Error(`build main.js missing add-row`);if(t.endReason===`awaiting_user`)throw Error(`build must finish without pausing for feedback`)}function Le(e,t){C(e,t)}function Re(e,t){if(C(e,t),!(e[`styles.css`]||``).includes(`1.75rem`))throw Error(`plan iterate missing larger title size`)}function ze(e,t){C(e,t)}function Be(e,t){if(C(e,t),!(e[`styles.css`]||``).includes(`1.65rem`))throw Error(`fill iterate missing larger sum size`)}function Ve(e){return typeof e==`string`?e:JSON.stringify(e??null)}function He(e){return Ke.some(t=>e.includes(t))}function Ue(e){let t=(e??[]).filter(e=>e.role===`user`).map(e=>Ve(e.content));for(let e=t.length-1;e>=0;--e)if(He(t[e]))return t[e];return t[t.length-1]??`null`}function We(e){return e?.at(-1)?.role===`user`}function Ge(e){return Ue(e)}var Ke=[`【工作区提示】`,`[Workspace]`,`【独立网页】`,`[Skin workspace]`,`【皮肤工作区】`,`【场景工作区】`,`[Scene workspace]`];function qe(e){let t=h(e);for(let e of Ke){let n=t.indexOf(e);n>=0&&(t=t.slice(0,n))}return t.trim()}function Je(e){let t=qe(e);return t.includes(`预览运行出错`)||t.includes(`Preview crashed`)||/edit_file\s*\/\s*write_file/.test(t)}function w(e){let t=qe(e);return t.includes(`任务计划还不能勾`)||t.includes(`先写 plans/1.md`)?`plan`:t.includes(`按这份计划开始做`)||t.includes(`按改过的清单继续做`)||t.includes(`Start from this plan`)||t.includes(`Apply this plan`)?`layout`:t.includes(Ie)||t.includes(`Continue modifying the app based on what you have`)||/合计大一点|Larger total/i.test(t)?`fillIterate`:t.includes(`请按这些意见改`)||t.includes(`先不要`)||t.includes(`先做`)||t.includes(`标题大一点`)||t.includes(`用户改了这版要有的清单`)?`layoutIterate`:`plan`}function Ye(e,t,n){return!p(e)||!ye(t)||he({files:e,plan:t})!==`ready`?!1:w(n)!==`plan`}function Xe(e,t){if(!p(t))return e;let n=!1,r=e.completions.map(e=>{let r=e.tools.filter(e=>{if(e.name!==`read_file`)return!0;let r=e.arguments?.path;return typeof r!=`string`||!r.trim()||Object.prototype.hasOwnProperty.call(t,r)?!0:(n=!0,!1)});return r.length!==e.tools.length&&(n=!0),{...e,tools:r}}).filter(e=>e.tools.length?!0:(n=!0,!1));return n?{completions:r}:e}function Ze(e,t){return e[t].completions}function Qe(e){let t=e.noTools.brainstorm;if(!t?.parts?.length||!t.mixes?.length)throw Error(`create-replay: fixture missing noTools.brainstorm`);return JSON.stringify({parts:t.parts,mixes:t.mixes})}function $e(e){let t=e.noTools.brainstorm;if(!t?.mixes?.length)throw Error(`create-replay: fixture missing noTools.brainstorm mixes`);return JSON.stringify({ideas:t.mixes.map(e=>({mix:e.mix,idea:e.idea}))})}function et(e,t,n){if(t===`intent`)return JSON.stringify(e.noTools.intent);if(t===`idea`){let t=e.noTools.ideas,r=t[Math.min(n,Math.max(0,t.length-1))];if(!r)throw Error(`create-replay: no idea in fixture`);return JSON.stringify(r)}return t===`brainstorm`?Qe(e):t===`brainstorm_mix`||t===`brainstorm_rewrite`?$e(e):JSON.stringify(e.noTools.brief)}function tt(e,t,n){let r=n?.find(e=>e.role===`user`),i=typeof r?.content==`string`?r.content:``;if(!i)return null;let a=i.match(/候选方向词（只能从这里选，不要编新词）：([^\n]+)/),o=i.match(/Candidate direction words \(pick only from this list; do not invent words\): ([^\n]+)/),s=(a?.[1]||o?.[1]||``).trim();if(!s)return null;let c=!!a,l=s.split(c?`、`:`,`).map(e=>e.trim()).filter(Boolean);if(!l.length)return null;let u=i.match(/固定方向词（必须出现在 mix 里）：([^\n]+)/),d=i.match(/Fixed direction words \(must appear in mix\): ([^\n]+)/),f=(u?.[1]||d?.[1]||``).trim(),p=f?f.split(u?`、`:`,`).map(e=>e.trim()).filter(e=>l.includes(e)):[],m=e.noTools.ideas,h=m[Math.min(t,Math.max(0,m.length-1))];if(!h)return null;let g=p.length?p:l.slice(0,Math.min(2,l.length));return g.length?JSON.stringify({title:h.title,goal:h.goal,mix:g.join(`+`)}):null}function nt(e){return!Array.isArray(e)}var rt={list_files:`looking`,read_file:`looking`,grep_file:`looking`,list_platform_examples:`looking`,read_platform_example:`looking`,list_installed_apps:`looking`,summarize_installed_app:`looking`,list_capabilities:`looking`,read_provider_docs:`looking`,write_file:`editing`,edit_file:`editing`,delete_file:`editing`,call_capability:`editing`,register_http_routes:`editing`,request_http_gateway:`editing`,set_meta:`card`,set_icon:`card`,list_icons:`card`,search_icons:`card`,check_preview:`checking`,run_tests:`checking`,ask_user:`almostDone`,suggest_idea:`card`,update_idea:`card`,adopt_idea:`card`,update_create_plan:`card`,finish:`almostDone`};function it(e){return rt[e||``]??`editing`}function at(e){return`studio.hud.plain.${e}`}function ot(e,t){return e===`editing`&&t===`style`?`studio.hud.plain.editingStyle`:e===`editing`&&t===`content`?`studio.hud.plain.editingContent`:at(e)}function st(e){return e===`ondevice`?`studio.hud.worker.ondevice`:e===`byok`?`studio.hud.worker.byok`:`studio.hud.worker.cloud`}var ct=new Set([`page.theme.json`,`styles.css`]),lt=new Set([`page.data.json`,`index.md`]);function ut(e){return(e||``).trim().replace(/^\.\//,``).replace(/\\/g,`/`)}function dt(e){let t=ut(e).toLowerCase();if(!t)return null;let n=t.split(`/`).pop()||t;return ct.has(n)||n.endsWith(`.css`)?`style`:lt.has(n)?`content`:null}function ft(e){return e.phase===`editing`?dt(e.path):null}function pt(e){return e.aiTransport===`ondevice`||e.providerId===`ondevice_local`?`ondevice`:e.aiTransport===`byok`?`byok`:`cloud`}function mt(e){let t=we(e.settings,e.writeTier);return pt({aiTransport:t.aiTransport,providerId:t.effortBindings?.[e.writeTier]?.providerId})}var ht=/^(?:工具|Tool)\s+(\w+)/m,gt=/"path"\s*:\s*"([^"]+)"/;function T(e){let t=(e||``).trim();if(t)return t.match(ht)?.[1]}function _t(e){let t=(e||``).trim();if(t)return t.match(gt)?.[1]}var vt=new Set([`write_file`,`edit_file`,`delete_file`]);function yt(e){for(let t=e.length-1;t>=0;t--){let n=e[t];if(n.role===`user`)break;if(n.kind!==`tool`)continue;let r=T(n.detail);if(!r||!vt.has(r))continue;let i=_t(n.detail);if(i)return i}}function bt(e,t,n){if(!e)return`idle`;if(n)return n;for(let e=t.length-1;e>=0;e--){let n=t[e];if(n.role===`user`)break;if(n.kind===`thinking`)return`thinking`;if(n.kind===`tool`){let e=T(n.detail);if(e)return it(e)}}return`thinking`}var xt=/^(?:Tool|工具)\s+(\S+)/,St=/\n(?:Error|错误)\s*\n/,Ct=/(?:Args|参数)\s+/;function E(e){if(e.kind!==`tool`)return;let t=e.detail?.trim();if(t&&t!==e.content.trim()&&St.test(`\n${t}`))return t}function D(e){let t=e.trim();if(!t)return null;let n=t.search(St);if(n<0)return null;let r=t.slice(0,n),i=t.slice(n).replace(/^\n(?:Error|错误)\s*\n/,``).trim();if(!i)return null;let a=xt.exec(r)?.[1]||``,o=r.search(Ct);return{tool:a,args:o>=0?r.slice(o).replace(Ct,``).trim():``,error:i}}function wt(e,t=20){let n=[];for(let r=e.length-1;r>=0&&n.length<t;--r){let t=e[r],i=E(t);if(!i)continue;let a=D(i);a&&n.push({...a,narrative:t.content.trim()})}return n.reverse()}var Tt=`process:pending`;function Et(e){return e.agentBusy||e.ideaBusy||!!e.briefLoading||!!e.sendPending}var Dt=new Set([`thinking`,`assistant`,`tool`,`usage`,`status`]);function O(e){let t=String(e||``).split(`
`).map(e=>e.trim()).filter(Boolean);return t[t.length-1]??``}function Ot(e){let t=!1,n=!1;for(let r of e){if(r.kind!==`tool`)continue;let e=T(r.detail?.trim()??``);e===`update_create_plan`?t=!0:e&&b(e)&&(n=!0)}let r=[];return t&&r.push(`plan`),n&&r.push(`preview`),r}function kt(e){let t=!1,n=!1;for(let r of e){if(r.kind!==`tool`)continue;let e=T(r.detail?.trim()??``);e&&b(e)?t=!0:e===`finish`&&(n=!0)}return t&&n}function At(e,t){let n=new Map,r=typeof t?.currentEdition==`number`&&Number.isFinite(t.currentEdition)&&t.currentEdition>=1?Math.floor(t.currentEdition):null,i=1,a=!1;for(let t of e){let e=t.type===`process`&&t.status===`done`?t.messages:t.type===`expand`&&t.process?.status===`done`?t.process.messages:null;if(!e)continue;let o=Ot(e);if(o.length===0)continue;a&&=(i+=1,!1);let s=r==null?i:Math.min(i,r),c=o.map(e=>({action:e,edition:s}));n.set(t.id,c),kt(e)&&(a=!0)}return n}function jt(e){if(e.kind!==`tool`)return;let t=e.detail?.trim();if(t&&T(t)===`update_create_plan`)return t}function Mt(e){return e.role===`assistant`&&e.kind===`idea`&&a(e.content)}function Nt(e){if(!e)return``;let t=e.type===`process`?O(e.lastLine):O(e.message.content);return!t||a(t)?``:t}function k(e){if(e.role!==`assistant`)return!1;let t=e.kind;return t&&t!==`chat`?!1:!!String(e.content||``).trim()}function Pt(e){for(let t=e.length-1;t>=0;t--){let n=e[t];if(n&&k(n))return n.id}return null}function Ft(e){return!(e.last||e.runFailed||e.errorDetail||!e.next||!k(e.next))}function It(e,t){if(t)for(let n of e){if(n.type===`process`&&n.id===t)return n;if(n.type===`expand`&&n.process?.id===t){let e=n.process;return{type:`process`,side:`assistant`,id:e.id,messages:e.messages,status:e.status,lastLine:e.lastLine,...e.errorDetail?{errorDetail:e.errorDetail}:{}}}}}function A(e){if(e.role===`user`||k({...e,content:e.content??``}))return!0;let t=e.kind;return!t||t===`chat`?!1:y(t)?!0:t===`ask`||t===`hint`||t===`prompt`}function j(e,t){if(e.kind===`hint`&&be(e))return t?.messages&&t.index!=null?ge(t.messages,t.index):!1;if(A(e)||e.role===`user`)return!1;let n=e.kind||`chat`;return Dt.has(n)}function Lt(e){return e.role===`user`?`user`:`assistant`}var Rt=/^(?:Tool|工具)\s+(\S+)/m;function zt(e){if(e.kind!==`tool`)return null;let t=E(e);if(t){let e=D(t);if(e&&b(e.tool))return e.tool}let n=Rt.exec((e.detail||``).trim())?.[1];return n&&b(n)?n:null}function Bt(e){for(let t=e.length-1;t>=0;--t){let n=e[t];if(!zt(n))continue;let r=E(n);if(!r)return null;let i=D(r);return!i||!b(i.tool)?null:{detail:r,line:O(n.content)}}return null}function Vt(e){return e===`tool`||e===`usage`||e===`status`||e===`thinking`||e===`hint`}function Ht(e,t){for(let n=e.length-1;n>=0;--n){if(!t(e[n].kind||`chat`))continue;let r=O(e[n].content);if(r)return r}return``}function Ut(e){return Ht(e,e=>!Vt(e))}function M(e){return xe(e)}function Wt(e,t){if(!t.lastProcess)return null;let n=Bt(e);return n?t.runFailed?n:t.laterExpand||Ut(e)?null:n:null}function Gt(e){return String(e||``).replace(/\s+/g,` `).trim().toLowerCase()}function N(e,t){let n=O(e).replace(/\s+/g,` `).toLowerCase();if(n.length<8)return!1;let r=Gt(t);return!!r&&r.includes(n)}function Kt(e,t){let n=Wt(e,t);if(n?.line)return n.line;let r=Ut(e);if(r&&!M(r)&&!N(r,t.expandBlob))return r;let i=Ht(e,e=>e===`status`);if(i&&!M(i)&&!N(i,t.expandBlob))return i;let a=Ht(e,e=>e===`thinking`);if(a&&!M(a)&&!N(a,t.expandBlob))return a;for(let n=e.length-1;n>=0;--n){let r=e[n];if(r.kind===`hint`||zt(r)&&E(r))continue;let i=O(r.content);if(i&&!M(i)&&!N(i,t.expandBlob))return i}return``}function qt(e,t){return Wt(e,t)?.detail}function Jt(e){return e.length>0&&e.every(e=>e.kind===`status`||e.kind===`usage`)}function Yt(e,t){for(let n=t+1;n<e.length;n+=1)if(j(e[n],{messages:e,index:n}))return!0;return!1}function Xt(e,t){for(let n=t;n<e.length;n+=1)if(k(e[n]))return!0;return!1}function Zt(e,t){for(let n=t;n<e.length;n+=1)if(A(e[n]))return!0;return!1}function Qt(e,t){let n=[];for(let r=t;r<e.length;r+=1)A(e[r])&&n.push(String(e[r].content||``));return n.join(`
`)}function $t(e){return e.filter(e=>e.type===`expand`).map(e=>String(e.message.content||``)).join(`
`)}function en(e){return e.failed?`failed`:e.busy?`running`:e.awaitingUser?`waiting`:e.stopped?`stopped`:`done`}function tn(e,t){let n=[],r=[],i,a=(e,a,o,s)=>{if(!r.length)return;let c=r;r=[];let l=n.some(e=>e.type===`expand`&&k(e.message));if(Jt(c)&&(l||s)||!e&&c.every(e=>e.kind===`hint`))return;let u=e?en(t):`done`,d=Kt(c,a),f=qt(c,a),p=c.some(e=>e.kind===`tool`||e.kind===`thinking`||e.kind===`assistant`);if(!e&&!d&&!f&&!p)return;let m={id:`process:${c[0].id}`,messages:c,status:u,lastLine:d,...f?{errorDetail:f}:{}};Ft({last:e,next:o,runFailed:a.runFailed,errorDetail:f})?i=m:n.push({type:`process`,side:`assistant`,...m})};for(let o=0;o<e.length;o+=1){let s=e[o];if(j(s,{messages:e,index:o})){r.push(s);continue}if(a(!1,{lastProcess:!Yt(e,o),runFailed:!!(t.failed||t.stopped),laterExpand:Zt(e,o),expandBlob:`${$t(n)}\n${Qt(e,o)}`},s,Xt(e,o)),!A(s))continue;let c=i;i=void 0,n.push({type:`expand`,id:s.id,side:Lt(s),message:s,selectable:s.role===`assistant`&&y(s.kind),status:s.kind===`ask`&&t.awaitingUser?`waiting`:void 0,errorDetail:ve(s),...c?{process:c}:{}})}if(a(!0,{lastProcess:!0,runFailed:!!(t.failed||t.stopped),laterExpand:!1,expandBlob:$t(n)},void 0,!1),t.busy){let e=n[n.length-1],t=e?.type===`process`&&e.status===`running`,r=e?.type===`expand`&&Mt(e.message);!t&&!r&&n.push({type:`process`,id:Tt,side:`assistant`,messages:[],status:`running`,lastLine:Nt(e)})}return n}var nn=[{intent:`lucky`,texts:`丢弃.出一个.再出一个.出多个.再出一批.出个点子.再出个点子.帮我想一个.再想一个.换个角度.再大胆一点.推出点子.推出几个点子.再推一批.发散成点子.找灵感.discard.one idea.suggest an idea.get an idea.another idea.another angle.something bolder.suggest ideas.find ideas.expand into ideas`.split(`.`)},{intent:`start_making`,texts:[`开始制作`,`开始做`,`按这个做`,`start making`,`use this`]},{intent:`use_direction`,texts:[`用这个方向`,`use this direction`]},{intent:`use_idea`,texts:[`就用这个`,`用这个点子做应用`,`用第一张`,`用第一张做`,`就用第一张`,`用最新这个`,`就用最新这个`,`执行`,`make this app`,`use this idea`,`use the first`,`use the latest`]},{intent:`fork_idea`,texts:[`去新对话里创建`,`去新的对话里创建`,`用这个点子另做一款`,`另做一款`,`create in a new chat`,`make another from this`]},{intent:`other`,texts:[`其他`,`other`]},{intent:`reselect_prefs`,texts:[`选偏好`,`重新选择偏好`,`preferences`]},{intent:`reselect_scope`,texts:[`选题`,`scope`]}];function rn(e){return e?e.kind===`category`?Se(e.detail).ask===`topic`?`topic`:`category`:e.kind===`prefs`||e.kind===`idea`||e.kind===`brief`?e.kind:`empty`:`empty`}function an(e){return e.kind===`idea`&&a(e.content)}function on(e){return e.role!==`assistant`||e.kind!==`ask`?!1:e.askPurpose===`choice`||e.askPurpose==null}function sn(e,t){for(let n=t-1;n>=0;--n){let t=e[n];if(!j(t)&&!on(t))return t.role===`assistant`&&t.kind===`idea`}return!1}var cn=new Set([`use_idea`,`start_making`]);function ln(e){let t=I(e);return t?nn.some(e=>cn.has(e.intent)&&e.texts.some(e=>I(e)===t)):!1}function un(e){return e.role===`user`?e.kind===`choice`&&e.choiceSource===`idea`||!e.kind||e.kind===`chat`||ln(e.content):!1}function dn(e,t){let n=e.findIndex(e=>e.id===t);if(n<0)return!1;for(let t=n+1;t<e.length;t+=1)if(un(e[t]))return!0;return!1}function fn(e,t){let n=t?e.find(e=>e.id===t):void 0;if(n&&n.role===`assistant`&&n.kind===`idea`&&!an(n)&&!l(e,n.id))return{kind:`idea`,messageId:n.id};if(n&&n.role===`assistant`&&y(n.kind)&&!an(n)&&!dn(e,n.id))return{kind:rn(n),messageId:n.id};for(let t=e.length-1;t>=0;--t){let n=e[t];if(!j(n)&&!(on(n)&&sn(e,t))){if(n.role===`assistant`&&y(n.kind)&&!an(n))return{kind:rn(n),messageId:n.id};if(un(n)||n.role===`assistant`&&!y(n.kind))return{kind:`empty`,messageId:null}}}return{kind:`empty`,messageId:null}}function pn(e,t){if(e===`category`){let e=t.topics??[];return[...(t.categories??[]).map(e=>P(e.id,e.label)),...e.map(e=>P(e.id,e.label)),e.length?P(`topic:custom`,t.other):P(`other`,t.other),P(`lucky`,t.lucky)]}return e===`topic`?[...(t.topics??[]).map(e=>P(e.id,e.label)),P(`topic:custom`,t.other),P(`lucky`,t.lucky)]:e===`prefs`?[...(t.prefs??[]).map(e=>P(e.id,e.label)),P(`other`,t.other),P(`lucky`,t.lucky),P(`reselect_prefs`,t.reselectPrefs)]:e===`idea`?[P(`use_idea`,t.startMaking),P(`fork_idea`,t.forkIdea),P(`idea_scope`,t.scopeTabs),P(`lucky`,t.luckyAgain)]:e===`brief`?[...(t.prefs??[]).map(e=>P(e.id,e.label))]:[P(`reselect_prefs`,t.pickPrefs),P(`lucky`,t.lucky)]}function mn(e){let t=e.trim();if(t.startsWith(`example:`)||t===`select_all_cats`||t===`select_all_topics`||t===`extra_notes`||t===`open_input`||t===`cancel_input`||t===`idea_scope`||t===`supplement_scope`||t===`close_inspire`||t===`open_kit`||t===`open_keeps`||t===`reshuffle_cloud`)return`form`;if(t===`iterate_confirm`||t===`start_create`)return`command`;if(t===`push_ideas`||t===`diverge_ideas`)return`form`;let n=gn(t);return n===`lucky`||n===`start_making`||n===`use_idea`?`command`:`form`}function hn(e){let t=e.trim();return t.startsWith(`cat:`)||t.startsWith(`topic:`)||t.startsWith(`cap:`)||t.startsWith(`combo:`)||t.startsWith(`capgroup:`)||t.startsWith(`pref:`)||t.startsWith(`prefdim:`)||t.startsWith(`example:`)||t.startsWith(`action:`)?!0:t===`other`||t===`select_all_cats`||t===`select_all_topics`}function P(e,t){return{id:e,label:t,kind:mn(e)}}function gn(e){let t=e.trim();return t===`lucky`||t===`lucky-again`||t===`push_ideas`||t===`diverge_ideas`?`lucky`:t===`other`||t===`cat:custom`||t===`topic:custom`?`other`:t===`use_idea`?`use_idea`:t===`use_direction`?`use_direction`:t===`fork_idea`?`fork_idea`:t===`reselect_prefs`?`reselect_prefs`:t===`idea_scope`||t===`reselect_scope`||t===`supplement_scope`?`reselect_scope`:t===`start_making`||t===`start_create`?`start_making`:t===`brief`?`brief`:t.startsWith(`cat:`)?`pick_category`:t.startsWith(`topic:`)?`pick_topic`:t.startsWith(`cap:`)||t.startsWith(`combo:`)?`pick_capability`:t.startsWith(`capgroup:`)?`pick_cap_group`:t.startsWith(`pref:`)?`pick_pref`:t.startsWith(`prefdim:`)?`pick_pref_dim`:t.startsWith(`action:`)?`pick_action`:`brief`}function F(e){let t=e.trim(),n=gn(t),r=t.startsWith(`cat:`)?t.slice(4):void 0,i=t.startsWith(`topic:`)?t.slice(6):void 0,a=t.startsWith(`cap:`)?t.slice(4):void 0,o=t.startsWith(`combo:`)?t.slice(6):void 0,s,c;if(t.startsWith(`pref:`)){let e=t.slice(5),n=e.indexOf(`:`);n>0&&(s=e.slice(0,n),c=e.slice(n+1))}return t===`other`?{intent:n,actionId:t,label:t,categoryId:`custom`}:{intent:n,actionId:t,label:t,categoryId:r===`custom`?`custom`:r,topicId:i===`custom`?`custom`:i,capabilityId:a,comboId:o,prefId:s,prefValue:c}}function I(e){return e.replace(/\s+/g,` `).trim().toLowerCase()}function _n(e,t){let n=e.trim();if(!n)return null;let r=I(n);for(let e of t)if(e.id===n||I(e.label)===r)return{...F(e.id),label:e.label};for(let e of nn)if(e.texts.some(e=>I(e)===r)){let r=t.find(t=>gn(t.id)===e.intent);return r?{...F(r.id),label:r.label}:{...F(e.intent),label:n}}return null}function vn(e){let t=e?.find(e=>e.role===`system`),n=typeof t?.content==`string`?t.content:``;return n.includes(`对应到当前选项`)?`intent`:n.includes(`想一条可立刻动手做的`)||n.includes(`Invent one Sepzok light-app idea`)||n.includes(`Invent one Sepzok standalone webpage idea`)?`idea`:n.includes(`改写一批随造轻应用点子`)||n.includes(`Rewrite a batch of Sepzok light-app ideas`)?`brainstorm_rewrite`:n.includes(`为随造轻应用搭配写点子`)||n.includes(`Write ideas for Sepzok light-app mixes`)?`brainstorm_mix`:n.includes(`选题拆一批可组合的要素`)||n.includes(`Break a Sepzok light-app brief into combinable parts`)||n.includes(`方向词种子改由固定目录抽样`)||n.includes(`Direction seeds come from the fixed app|game taxonomy`)?`brainstorm`:`brief`}var yn=`pocket-debug-idea`;function bn(e){let t=e??(typeof location<`u`?location.search:``);return new URLSearchParams(t)}function xn(e){let t=Number.parseInt(bn(e).get(`pocket-create-idea-hold`)||``,10);return!Number.isFinite(t)||t<=0?0:Math.min(t,3e4)}function Sn(e){return bn(e).has(yn)}function Cn(){return new Promise(e=>{if(typeof requestAnimationFrame!=`function`||globalThis.document?.hidden){setTimeout(e,0);return}let t=setTimeout(()=>{cancelAnimationFrame(n),e()},100),n=requestAnimationFrame(()=>{clearTimeout(t),setTimeout(e,0)})})}function wn(e,t){if(!Sn())return;let n={t:typeof performance<`u`?performance.now():Date.now(),event:e,...t||{}};if(console.info(`[idea-freeze]`,e,t??``),typeof window<`u`)try{let e=window,t=e.__ideaFreezeLog??[];t.push(n),e.__ideaFreezeLog=t.slice(-80)}catch{}}function Tn(e){if(Sn()&&typeof window<`u`)try{let t=window;t.__ideaFreezeApply=(t.__ideaFreezeApply??0)+1,e.overflow!==e.nextOverflow&&(t.__ideaFreezeOverflowFlips=(t.__ideaFreezeOverflowFlips??0)+1,wn(`live-overflow`,{apply:t.__ideaFreezeApply,flips:t.__ideaFreezeOverflowFlips,...e}))}catch{}}function En(e){let t=[...e.messages??[]].reverse().find(e=>e.role===`assistant`&&e.kind===`idea`);return[e.name,d(t?.content||``),An(e.files)]}function Dn(e,t,n){return{accept:e(`studio.ask.accept`),continueEdit:e(`studio.ask.continueEdit`),appName:t,tr:e,names:n?.names}}var On=new Set([`未命名应用`,`untitled app`,`untitled`,`新应用`]);function kn(e,t){let n=e?.trim()||``;if(!n)return!0;let r=n.toLowerCase();return On.has(r)?!0:t?[`library.apps.defaultName`,`errors.db.unnamedApp`].some(e=>t(e).trim().toLowerCase()===r):!1}function An(e){let t=e?.[`index.html`]||``,n=t.match(/<h1\b[^>]*>([^<]+)<\/h1>/i);return n?.[1]?n[1].replace(/\s+/g,` `).trim():t.match(/<title>([^<]+)<\/title>/i)?.[1]?.replace(/\s+/g,` `).trim()||``}function jn(e){let t=e.tr??_;for(let n of e.names??[]){let e=n?.trim()||``;if(e&&!kn(e,t))return e}return t(`studio.ask.appFallback`)}function Mn(e){let t=(e.agentQuestion||``).trim();if(t)return t;if(e.purpose&&e.purpose!==`feedback`)return``;let n=e.tr??_;return n(`studio.ask.previewQuestion`,{name:jn({names:[...e.names??[],e.appName],tr:n})})}function Nn(e){return!e||Object.keys(e).length===0?!1:!p(e)}function Pn(e,t){let n=Mn({purpose:e.purpose,agentQuestion:e.question,appName:t.appName,tr:t.tr,names:[...t.names??[],t.appName]});return{...e,question:n,acceptLabel:t.accept,continueEditLabel:t.continueEdit}}function Fn(e,t){let n=t.agentQuestion.trim(),r=t.displayQuestion.trim();if(!r)return e;let i=[...e].reverse().findIndex(e=>e.kind===`ask`),a=i>=0?e.length-1-i:-1,o=a>=0?e[a]:void 0;return o?.content===r?e:o&&n&&o.content===n&&n!==r?e.map((e,t)=>t===a?{...e,content:r}:e):e.some(e=>e.kind===`ask`&&e.content.trim()===r)?e:[...e,t.append(r)]}function In(e){return!1}function Ln(e){if(e.asIdea)return{skipBrief:!0,skipCustomWrap:!0,attachGuide:!1,skipGuide:!0,stampLayout:!1,injectEmptyPrefs:!1};let t=!!e.skipBrief;return{skipBrief:!0,skipCustomWrap:!0,attachGuide:t&&e.emptyFirstCreate,skipGuide:!1,stampLayout:!1,injectEmptyPrefs:t&&e.emptyFirstCreate}}function Rn(e){return In(e)?(e.onBrief(),`brief`):(e.onAgent(),`agent`)}function zn(){return{...me(`新应用`).files}}function Bn(e){if(e.raw!==void 0)return e.raw;if(e.name===`write_file`){let t=e.arguments&&typeof e.arguments==`object`?{...e.arguments}:{};return e.path!==void 0&&!(`path`in t)&&(t.path=e.path),!(`contents`in t)&&!(`content`in t)&&(t.contents=e.contents??e.content??``),JSON.stringify(t)}return JSON.stringify(e.arguments??{})}function L(e,t){return{id:`create-replay-${t}`,choices:[{finish_reason:e.finishReason??`tool_calls`,message:{role:`assistant`,content:e.content??``,tool_calls:e.tools.map((e,n)=>({id:`call_${t}_${n}`,type:`function`,function:{name:e.name,arguments:Bn(e)}}))}}],usage:{prompt_tokens:8,completion_tokens:8,total_tokens:16}}}function R(e){return e.completions.map((e,t)=>{let n=L(e,t+1).choices[0],r=n?.message;return{content:r?.content??``,tool_calls:r?.tool_calls??[],finish_reason:n?.finish_reason??`tool_calls`}})}function Vn(e,t){let n=String(t||``).trim();if(!n)throw Error(`create-replay: loop document requires appId`);return{format:`sepzap-studio-loop-fixture`,version:1,appId:n,systemPrompt:`You are a Studio helper. Use tools when editing files.`,tools:[`read_file`,`write_file`,`edit_file`,`list_files`,`grep_file`,`update_create_plan`,`set_meta`,`set_icon`,`check_preview`,`run_tests`,`ask_user`,`finish`],starterFiles:zn(),phases:{plan:{llm:R(Xe(e.plan,zn()))},layout:{llm:R(e.layout)},layoutIterate:{llm:R(e.layoutIterate)},fill:{llm:R(e.fill)},fillIterate:{llm:R(e.fillIterate)}},noTools:e.noTools}}var z=`light:e2e-action-provide`,B={completions:[]},Hn=`html, body {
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
`,Un=`<!doctype html>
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
`,Wn=`var PREFIX = 'sepzap-replay-action-provide-'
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
`,Gn=`<!doctype html>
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
`,Kn=`var PREFIX = 'sepzap-replay-action-invoke-'
var KEYS = { text: PREFIX + 'text' }
var TARGET = { connectionId: '${z}', capability: 'write' }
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
`;function qn(e,t,n,r,i,a,o){return{id:e,entry:`empty-brief`,brief:{prompt:n,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:t,goal:r.join(`；`)}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{plan:r,name:t,icon:{id:`note`,color:`#f0f5f2`,background:`#0f766e`}}}]}]},layout:{completions:[{tools:[{name:`read_file`,arguments:{path:`index.html`}},{name:`read_file`,arguments:{path:`styles.css`}},{name:`read_file`,arguments:{path:`main.js`}},{name:`write_file`,path:`index.html`,contents:i},{name:`write_file`,path:`styles.css`,contents:Hn},{name:`write_file`,path:`main.js`,contents:a},{name:`set_meta`,arguments:o},{name:`update_create_plan`,arguments:{name:t,icon:{id:`note`,color:`#f0f5f2`,background:`#0f766e`},items:r.map((e,t)=>({id:`i${t+1}`,label:e,status:`done`}))}},{name:`check_preview`},{name:`finish`}]}]},layoutIterate:B,fill:B,fillIterate:B}}var Jn=qn(`action-provide-v1`,`记一条`,`记一条，能写下并收下其它应用送来的一句`,[`本页能写下并记下句子`,`其它应用送来一句时列入已记下`],Un,Wn,{colorScheme:`light`,themeColor:`#f3f6fb`,quickActions:[{id:`write`,label:`记下`}]}),Yn=qn(`action-invoke-v1`,`调用记一条`,`调用记一条，把这一句送到记一条`,[`输入一句`,`点送到后一次性送到记一条`],Gn,Kn,{colorScheme:`light`,themeColor:`#f3f6fb`,requestedCapabilities:[{connectionId:z,capabilities:[`write`]}]}),Xn=`<!doctype html>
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
`,Zn=`:root {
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
`,Qn=`function byId(id) {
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
`,$n=Zn.replace(`h1 { font-size: 1.35rem; margin: 0 0 8px; }`,`h1 { font-size: 1.75rem; margin: 0 0 8px; }`),er=$n.replace(`.sum { margin: 0 0 16px; color: var(--muted); font-size: 1rem; }`,`.sum { margin: 0 0 16px; color: var(--muted); font-size: 1.65rem; }`),tr=`pocketTest.run(function () {
  var total = Number(document.getElementById('sum').textContent.replace('合计 ', ''))
  pocketTest.fill('#amount', '12')
  pocketTest.fill('#note', '午餐')
  pocketTest.click('#add-form button')
  pocketTest.expectText('#list li:first-child', '12 · 午餐')
  pocketTest.expectText('#sum', '合计 ' + (total + 12))
})
`;function V(e,t,n){let r=t=>({name:`update_create_plan`,arguments:{name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`加一笔`,status:`done`},{id:`i2`,label:`看合计`,status:`done`},{id:`i3`,label:e,status:t}]}});return{completions:[{tools:[{name:`read_file`,arguments:{path:t}},r(`doing`),{name:`write_file`,path:t,contents:n},r(`done`),{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]}}var nr={id:`expense-v1`,entry:`empty-brief`,brief:{prompt:`记花销，能加一笔和看合计`,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:`记花销`,goal:`能加一笔和看合计`},{title:`喝水记录`,goal:`按杯记下今天喝了几杯`}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3},brainstorm:{parts:[`地铁`,`单手`,`嘈杂`,`摸鱼`,`便签`,`排队`,`雨天`,`夜班`,`锁屏`,`倒计时`,`拍照`,`通勤`,`耳机`,`电梯`,`阳台`,`厨房`,`走路`,`会议`,`等车`,`便利店`],mixes:[{mix:`地铁+单手`,idea:`通勤挤车时单手点一下记下要买的东西`},{mix:`嘈杂+便签`,idea:`吵闹场合用便签条记下待会儿要回的话`},{mix:`雨天+倒计时`,idea:`等雨停时开个倒计时提醒出门`},{mix:`夜班+锁屏`,idea:`夜班间隙在锁屏看还差几分钟休息`},{mix:`排队+拍照`,idea:`排队时拍货架照，回家再对照补货`},{mix:`厨房+会议`,idea:`开会前在厨房备料清单勾完再出门`},{mix:`电梯+走路`,idea:`下电梯后按步数记今天走动了多少`},{mix:`等车+耳机`,idea:`等车时用耳机听一段今日待办摘要`}]}},plan:{completions:[{tools:[{name:`update_create_plan`,arguments:{plan:[`加一笔`,`看合计`],name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`}}}]}]},layout:{completions:[{tools:[{name:`read_file`,arguments:{path:`index.html`}},{name:`read_file`,arguments:{path:`styles.css`}},{name:`read_file`,arguments:{path:`main.js`}},{name:`write_file`,path:`index.html`,contents:Xn},{name:`write_file`,path:`styles.css`,contents:Zn},{name:`write_file`,path:`main.js`,contents:Qn},{name:`write_file`,path:`tests/ui.js`,contents:tr},{name:`set_meta`,arguments:{colorScheme:`light`,themeColor:`#f4f6fa`}},{name:`update_create_plan`,arguments:{name:`记花销`,icon:{id:`wallet`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`加一笔`,status:`done`},{id:`i2`,label:`看合计`,status:`done`}]}},{name:`check_preview`},{name:`run_tests`,arguments:{suite:`ui`}},{name:`finish`}]}]},layoutIterate:V(`放大标题`,`styles.css`,$n),fill:V(`保存每笔花销`,`main.js`,Qn),fillIterate:V(`放大合计金额`,`styles.css`,er)},rr={...nr,id:`remix-v1`,entry:`remix`,remix:{exampleId:`sepzok-ledger`}},H=[{name:`read_file`,arguments:{path:`index.html`}},{name:`read_file`,arguments:{path:`styles.css`}},{name:`read_file`,arguments:{path:`main.js`}},{name:`set_meta`,arguments:{requestedCapabilities:[{connectionId:`sepzok-voxel`,capabilities:[`world`],description:`方块世界`}]}},{name:`write_file`,path:`index.html`,contents:`<!doctype html>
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
`},{name:`update_create_plan`,arguments:{name:`宫殿小岛`,icon:{id:`home`,color:`#f0f5f2`,background:`#0f766e`},items:[{id:`i1`,label:`能走上去看风景`,status:`done`}]}},{name:`check_preview`},{name:`finish`}],ir={id:`voxel-v1`,entry:`empty-brief`,brief:{prompt:`做一个宫殿小岛的方块世界，能走上去看风景`,form:`app`,surface:`light`},noTools:{intent:{id:`brief`},ideas:[{title:`宫殿小岛`,goal:`能走上去看风景`}],brief:{recap:`对照后开始制作`,followUps:[],minutes:3}},plan:{completions:[{tools:H}]},layout:{completions:[{tools:H}]},layoutIterate:{completions:[]},fill:{completions:[{tools:H}]},fillIterate:{completions:[]}},ar=`pocket-create-replay`,U=`create-replay-llm`,or={"expense-v1":nr,"remix-v1":rr,"voxel-v1":ir,"action-provide-v1":Jn,"action-invoke-v1":Yn},sr=/^light:[A-Za-z0-9._-]+$/;function cr(e){return JSON.stringify(e).includes(z)}function lr(e,t){let n=String(t||``).trim();if(!sr.test(n))throw Error(`create-replay: provideConnectionId must be light:<id>`);let r=JSON.stringify(e);if(!r.includes(`light:e2e-action-provide`))throw Error(`create-replay: ${e.id} has no provide connection placeholder`);return JSON.parse(r.split(z).join(n))}function ur(e){let t=or[e];if(!t)throw Error(`unknown create replay: ${e}`);return t}function dr(){return Object.keys(or)}var fr={"zh-CN":{"promo-s1-rest":()=>x(()=>import(`./promo-s1-rest-Ck85mklu.js`),[]),"promo-s2-whack":()=>x(()=>import(`./promo-s2-whack-CC5A8GJB.js`),[]),"promo-s3-ledger":()=>x(()=>import(`./promo-s3-ledger-CQ5L-bOv.js`),[]),"promo-s4-list":()=>x(()=>import(`./promo-s4-list-CRo2gqgK.js`),[])},en:{"promo-s1-rest":()=>x(()=>import(`./promo-s1-rest-DvzpuCcq.js`),[]),"promo-s2-whack":()=>x(()=>import(`./promo-s2-whack-t5HH8_1i.js`),[]),"promo-s3-ledger":()=>x(()=>import(`./promo-s3-ledger-9s3kbGsb.js`),[]),"promo-s4-list":()=>x(()=>import(`./promo-s4-list-t3RatLFD.js`),[])}};async function pr(e){let t=fr[se()===`en`?`en`:`zh-CN`][e];if(!t)throw Error(_(`chrome.remix.missingId`,{id:e}));let n;try{n=JSON.parse(JSON.stringify((await t()).default))}catch(t){let n=t instanceof Error?t.message:``;throw Error(n?_(`chrome.remix.missingDetail`,{id:e,message:n}):_(`chrome.remix.missingId`,{id:e}))}if(!n?.promo)throw Error(_(`chrome.remix.missingId`,{id:e}));return Ce({turns:n.promo.turns,totals:n.promo.totals,upstream:n.promo.upstream}),n}function mr(e=typeof location<`u`?location.search:``){let t=new URLSearchParams(e.startsWith(`?`)?e:`?${e}`).get(`pocket-create-replay`)?.trim()??``;return t&&or[t]?t:null}var hr=0,W=!1,G=null,K=null;function q(e){oe(K,W,e)}function gr(){if(typeof window>`u`)return!1;let e=window.SepzokAndroid;if(!e||typeof e.createReplayLabAllowed!=`function`)return!1;try{return e.createReplayLabAllowed()===!0}catch{return!1}}function _r(e){return!!(e?.dev??!1)||gr()}var J=null,vr=async({waitMs:e,suite:t})=>({ok:!0,waitMs:e,suite:t,capabilityMode:`stub`,empty:!1,results:[],screenshots:[],runtimeErrors:[]});function yr(e,t){J&&J.appId===t&&(J.promoContinue={edits:[...e.promo?.edits??[]],index:0})}function br(e){let t=e.productRemixReplayId?.trim(),n=String(e.id||``).trim();return!t||!n||!J||J.appId!==n||!J.promoContinue||p(e.files)?!1:Nn(e.files)}function xr(e){let t=String(e||``).trim();if(!t||!J||J.appId!==t)return null;let n=J.promoContinue;if(!n)return null;if(n.index<n.edits.length){let e=n.edits[n.index];return n.index+=1,{kind:`edit`,text:e}}return J.promoContinue=null,null}function Sr(e){let t={...me(`新应用`).files},n=Xe(e.plan,t);return n===e.plan?e:{...e,plan:n}}function Cr(){if(!W||!K)throw Error(_(`chrome.remix.replayRequired`))}var Y=`promo-record-gateway`,X=null;function wr(e){X?.(),X=null;let t=e.promo?.hostEnvironment;t&&(i(async()=>t.lightApps.map(e=>({...e,updatedAt:Date.now()}))),le({id:Y,kind:`capability`,space:pe.http,provides:[pe.http],requires:[],layer:`L1`,titleKey:`settings.hostPlugin.http.title`,summaryKey:`settings.hostPlugin.http.summary`,resolveState:()=>`active`}),ce(Y),X=()=>{c(),v(Y),ue(Y)})}function Tr(e,i,a){let o=String(i||``).trim(),s=String(a||``).trim();if(!o)throw Error(`create-replay: product remix requires appId`);if(!s)throw Error(`create-replay: product remix requires remixId`);let c=Sr(e);Q(c),wr(e),J={remixId:s,appId:o,promoContinue:null},q({kind:`app`,appId:o}),t(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),n(async()=>({ok:!0,logs:[]})),r(vr),f(!0),yr(c,o);let l={...Vn(c,o),id:c.id};return Ar(JSON.stringify(l)),Cr(),c}var Z=null;function Er(){return J!=null}function Dr(e){if(!ne())return;let t=String(e.id||``).trim();if(t){if(J){let n=e.productRemixReplayId?.trim();if(n&&n===J.remixId&&t===J.appId)return;$()}else ee(t)}}function Or(e){if(!J)return;let t=String(e||``).trim();t&&J.appId===t||$()}async function kr(e){let t=e.productRemixReplayId?.trim();if(!t)return;let n=re();if(J&&J.remixId===t&&J.appId===e.id&&ne()&&n?.kind===`app`&&n.appId===e.id)return;let r=`${e.id}:${t}`;if(Z?.key===r)return Z.run;let i=(async()=>{try{Tr(Sr(await pr(t)),e.id,t)}catch(e){throw $(),e}})(),a={key:r,run:i};Z=a;try{await i}finally{Z===a&&(Z=null)}}function Ar(e){if(typeof window>`u`)return;let t=String(e??``),n=!!t.trim()&&gr(),r=window.SepzokAndroid;if(!r||typeof r.setProductRemixDocument!=`function`){if(n)throw Error(_(`chrome.remix.nativeBridgeRequired`));return}let i=window.__sepzokHostBridgeToken?.trim()||``,a=r.setProductRemixDocument(i,t);if(typeof a!=`string`||!a.trim()){if(n)throw Error(_(`chrome.remix.nativeBridgeRequired`))}else try{let e=JSON.parse(a);if(e.ok===!1)throw Error(e.error||_(`chrome.remix.nativeBridgeRequired`))}catch(e){if(e instanceof SyntaxError){if(n)throw Error(_(`chrome.remix.nativeBridgeRequired`));return}throw e}}function jr(e){if(typeof window>`u`)return;let t=window.SepzokAndroid;if(!t||typeof t.setCreateReplayLab!=`function`)return;let n=window.__sepzokHostBridgeToken?.trim()||``,r=t.setCreateReplayLab(n,e??``);if(typeof r==`string`&&r.trim())try{let t=JSON.parse(r);if(t.ok===!1){if(!e)return;throw Error(t.error||`setCreateReplayLab failed`)}}catch(e){if(e instanceof SyntaxError)return;throw e}}function Mr(e,n){if(!_r(n))throw Error(`create-replay lab is not allowed`);let i=ur(e);if(cr(i)){if(!n?.provideConnectionId)throw Error(`create-replay: ${e} needs provideConnectionId`);i=lr(i,n.provideConnectionId)}f(!0),Q(i),q({kind:`lab`}),t(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),r(vr);try{jr(e)}catch(e){throw $(),e}return i}function Nr(){let e=[de({id:`create-replay`,name:`Create replay`,apiKey:`sk-create-replay`,baseUrl:`https://create-replay.local/v1`,models:[`create-replay`]})];return{apiKey:`sk-create-replay`,baseUrl:`https://create-replay.local/v1`,model:`create-replay`,providers:e,effortBindings:fe(null,e),aiTransport:`byok`}}function Pr(){q({kind:`lab`})}function Q(e,t){te(),J=null;let n=nt(e)?e:null,r=n?null:e,i={plan:0,layout:0,layoutIterate:0,fill:0,fillIterate:0},a=0,o=0;G=()=>{let e={};for(let t of Object.keys(i))e[t]=n?Math.max(0,Ze(n,t).length-i[t]):0;return e};let s=``,c=!1,l=++hr,u=()=>{if(l!==hr)throw Error(`create-replay: superseded by a newer install`)};return v(U),ue(U),K={chatCompletions:async e=>{if(u(),!e.body?.tools?.length){let t=vn(e.body?.messages),r;if(!n)throw Error(`create-replay: no-tools rounds need a fixture`);let i=t===`idea`?o:0;if(r=t===`idea`?tt(n,i,e.body?.messages)??et(n,t,i):et(n,t,i),t===`idea`){let e=xn();e>0&&(wn(`idea-hold`,{hold:e,usedIdea:i}),await new Promise(t=>{setTimeout(t,e)}),u()),o+=1}return e.onContent?.(r),{status:200,text:JSON.stringify({id:`create-replay-${t}`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:r}}],usage:{prompt_tokens:4,completion_tokens:4,total_tokens:8}})}}let l=Ge(e.body?.messages);if((l!==s||We(e.body?.messages))&&(s=l,c=!1),c)return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-stop`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};if(!t?.forcePhase&&Je(l))return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-skip-autofix`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};let d;if(n){let r=t?.forcePhase??w(l),a=Ze(n,r);if(d=a[i[r]],!d&&!t?.forcePhase&&r===`plan`&&(r=`layout`,a=Ze(n,r),d=a[i[r]]),!d)return e.onContent?.(``),{status:200,text:JSON.stringify({id:`create-replay-stop-${r}`,choices:[{finish_reason:`stop`,message:{role:`assistant`,content:``}}],usage:{prompt_tokens:1,completion_tokens:0,total_tokens:1}})};i[r]+=1}else{if(d=r?.[a],!d)throw Error(`create-replay: no more completions`);a+=1}u(),t?.forcePhase&&(c=!0);let f=L(d,a+Object.values(i).reduce((e,t)=>e+t,0));return e.onContent?.(d.content??``),{status:200,text:JSON.stringify(f)}}},W=!0,q({kind:`lab`}),$}function Fr(){return G?G():null}function $(){G=null,hr+=1,X?.(),X=null,v(U),ue(U),W=!1,K=null,J=null,q(null),t(null),n(null),r(null),f(!1),jr(null),Ar(``)}function Ir(e){if(!(e?.dev??!1))return null;let t=mr(e?.search);return!t||cr(ur(t))?null:Mr(t,{dev:!0})}var Lr=e({ACTION_PROVIDE_CONNECTION_PLACEHOLDER:()=>z,CREATE_REPLAY_PLUGIN_ID:()=>U,CREATE_REPLAY_QUERY:()=>ar,agentPromptForReplay:()=>zr,applyNativeProductRemix:()=>Ar,armCreateReplayLabScopeForTests:()=>Pr,assertBuildPhase:()=>C,assertEmptyStarter:()=>Gr,assertFillIteratePhase:()=>Be,assertFillPhase:()=>ze,assertLayoutIteratePhase:()=>Re,assertLayoutPhase:()=>Le,assertProductRemixReplayReady:()=>Cr,bindCreateReplayApp:()=>ee,buildCreateReplayLoopDocument:()=>Vn,clearCreateReplayBind:()=>te,completionToOpenAi:()=>L,createReplayBoundAppId:()=>ae,createReplayChatFacade:()=>ie,createReplayLabAllowed:()=>_r,createReplayRemainingTurns:()=>Fr,createReplaySettings:()=>Nr,ensureProductRemixReplayForApp:()=>kr,fixtureNeedsProvideConnection:()=>cr,fixturePlanToolArgs:()=>Hr,installCreateReplayLab:()=>Mr,installCreateReplayLlm:()=>Q,installProductRemixReplayForApp:()=>Tr,isCreateReplayActive:()=>ne,isCreateReplayAutofixUserPrompt:()=>Je,isCreateReplayBoundTo:()=>g,isProductRemixReplayInstalled:()=>Er,isPromoRemixEligibleForContinue:()=>br,listCreateReplayIds:()=>dr,loadCreateReplayFixture:()=>ur,loadPromoReplayFixture:()=>pr,nativeCreateReplayLabAllowed:()=>gr,phaseToLoopLlmTurns:()=>R,pickCreateReplayToolPhase:()=>w,promoEditPromptForReplay:()=>Br,readCreateReplayQuery:()=>mr,reconcileCreateReplayForStudioOpen:()=>Dr,replayCreatePlanForPhase:()=>Ur,replayUserIntent:()=>qe,runCreateReplayPhase:()=>Wr,startCreateReplayFromQuery:()=>Ir,starterFilesForReplay:()=>zn,takePromoRemixContinue:()=>xr,toolPhaseUserPrompt:()=>Vr,uninstallCreateReplay:()=>$,uninstallLingeringProductCassetteUnlessApp:()=>Or,withActionInvokeProvideConnection:()=>lr}),Rr=S;function zr(e){return m(e.brief.prompt,`utility`,{form:e.brief.form,surface:e.brief.surface})}function Br(e,t){return w(e)===`plan`?ke(e,t):e}function Vr(e,t){return t===`plan`?zr(e):t===`layout`?`按这份计划开始做`:t===`layoutIterate`?Me([{text:`标题大一点`,at:0}])||`请按这些意见改：
标题大一点`:t===`fill`?zr(e):`${Rr}，不要当作全新需求。合计大一点。`}function Hr(e){let t=(e.plan?.completions.flatMap(e=>e.tools)??[]).find(e=>e.name===`update_create_plan`)?.arguments;return!t||typeof t!=`object`?null:t}function Ur(e,t,n){let r=u(n);if(t===`plan`)return r;let i=r;if(!ye(i)){let t=Hr(e);t&&(i=s(i??null,o(t)))}return!ye(i)||!i?i:_e(i)}async function Wr(e){let n=Q(e.fixture,{forcePhase:e.phase});t(async({waitMs:e})=>({ok:!0,waitMs:e,errors:[],consoles:[]})),r(vr);let i=Ur(e.fixture,e.phase,e.files);try{let{runAppAgent:t}=await x(async()=>{let{runAppAgent:e}=await import(`./app-BTMi5Bt3.js`);return{runAppAgent:e}},__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77]));return await t({settings:Nr(),userPrompt:e.userPrompt??Vr(e.fixture,e.phase),history:[],files:e.files,meta:{name:i?.name||`新应用`,description:i?.description||``,entry:`index.html`,createPlan:i,icon:i?.icon??void 0},harnessPack:e.harnessPack})}finally{t(null),n()}}function Gr(e){if(!p(e))throw Error(`replay must start from an empty starter`)}export{Pt as A,w as B,tn as C,At as D,It as E,mt as F,Ae as G,je as H,yt as I,Ne as K,ft as L,E as M,ot as N,k as O,st as P,bt as R,fn as S,jt as T,Fe as U,Ye as V,Pe as W,pn as _,xr as a,_n as b,Rn as c,Dn as d,Ln as f,Cn as g,Tn as h,br as i,wt as j,O as k,Nn as l,wn as m,Nr as n,$ as o,Fn as p,ke as q,kr as r,Pn as s,Lr as t,En as u,mn as v,Et as w,F as x,hn as y,it as z};