/**
 * 投到大屏 guest document: shared workspace assemble + display-only stub.
 * Do not inject phone host bridges here.
 * Computer-side speech stub is optional via opts.speech (guest page switch).
 */

import {
  assembleAppHtml,
  getAssembleWorkspaceJs,
} from '../../../../src/lib/runtime/assembleWorkspace.mjs'
import { getInjectGuestSpeechStubJs, injectGuestSpeechStub } from './guestSpeechBridge.mjs'

function injectDisplayStub(html, seedJson, api) {
  var stub =
    '<script>(function(){var store=' +
    seedJson +
    ';function k(x){return String(x||"");}window.sepzok=window.sepzok||{};window.sepzok.cloud={getApiBase:function(){return ' +
    api +
    ';}};window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.source!=="pocket-display-store")return;if(d.type==="snapshot"){store=d.snapshot||{};}});parent.postMessage({source:"pocket-display-app",type:"ready"},"*");var mem={getItem:function(key){return Object.prototype.hasOwnProperty.call(store,k(key))?store[k(key)]:null;},setItem:function(key,val){store[k(key)]=String(val);parent.postMessage({source:"pocket-display-app",type:"set",key:k(key),value:String(val)},"*");},removeItem:function(key){delete store[k(key)];parent.postMessage({source:"pocket-display-app",type:"remove",key:k(key)},"*");},clear:function(){store={};parent.postMessage({source:"pocket-display-app",type:"clear"},"*");},key:function(i){return Object.keys(store)[i]||null;}};Object.defineProperty(mem,"length",{get:function(){return Object.keys(store).length;}});try{Object.defineProperty(window,"localStorage",{value:mem});}catch(e){window.localStorage=mem;}})();</' +
    'script>'
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, function (open) {
      return open + stub
    })
  }
  return stub + html
}

export function buildGuestSrcdoc(pkg, cloudApiBase, opts) {
  var app = pkg && pkg.app ? pkg.app : null
  if (!app || !app.files) throw new Error('包不完整')
  var files = app.files
  var entry = app.entry || 'index.html'
  if (!files[entry] && !files['index.html']) throw new Error('缺少 index.html')
  var api = cloudApiBase == null ? 'null' : JSON.stringify(String(cloudApiBase))
  var seed = {}
  if (pkg && pkg.displayStorage && typeof pkg.displayStorage === 'object' && !Array.isArray(pkg.displayStorage)) {
    Object.keys(pkg.displayStorage).forEach(function (key) {
      if (typeof pkg.displayStorage[key] === 'string') seed[key] = pkg.displayStorage[key]
    })
  }
  var seedJson = JSON.stringify(seed).replace(/</g, '\\u003c')
  var html = injectDisplayStub(assembleAppHtml(files, entry), seedJson, api)
  if (opts && opts.speech) html = injectGuestSpeechStub(html)
  return html
}

export function getBuildGuestSrcdocJs() {
  return (
    getAssembleWorkspaceJs() +
    '\n' +
    getInjectGuestSpeechStubJs() +
    injectDisplayStub.toString() +
    '\n' +
    buildGuestSrcdoc.toString()
  ).replace(/<\/script/gi, '<\\/script')
}

export const BUILD_GUEST_SRCDOC_JS = getBuildGuestSrcdocJs()
