/**
 * Hidden agent frames (preview check, interact, run_tests) run the real app
 * off screen. Anything they play would sound from nowhere, so the frame is
 * silent: audio never reaches the output, media elements stay muted, and
 * speech synthesis finishes at once without speaking.
 */
export const HIDDEN_FRAME_SILENCE_SCRIPT = `<script>(function(){
if(window.__sepzokSilenced)return;window.__sepzokSilenced=true;
if(typeof AudioNode!=='undefined'&&typeof AudioDestinationNode!=='undefined'){
var connect=AudioNode.prototype.connect;
AudioNode.prototype.connect=function(dest){
if(dest instanceof AudioDestinationNode)return dest;
return connect.apply(this,arguments);};}
if(typeof HTMLMediaElement!=='undefined'){
Object.defineProperty(HTMLMediaElement.prototype,'muted',{configurable:true,get:function(){return true},set:function(){}});
Object.defineProperty(HTMLMediaElement.prototype,'volume',{configurable:true,get:function(){return 0},set:function(){}});}
if(window.speechSynthesis){
window.speechSynthesis.speak=function(u){
setTimeout(function(){if(u&&typeof u.onend==='function')u.onend(new Event('end'));},0);};}
})();</script>`
