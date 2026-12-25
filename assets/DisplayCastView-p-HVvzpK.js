import{t as e}from"./react-DiG9puNi.js";import{G as t,f as n,p as r}from"./db-CcnDlV5D.js";import{t as i}from"./AppPickOverlay-CtzGwNQR.js";import{r as a,t as o}from"./Field-qIe6nXe-.js";import{t as s}from"./SettingsActionRow-WEnvUpHH.js";import{t as c}from"./SettingsGroup-DRPxa0no.js";import{t as l}from"./SettingsGroupItem-C_AtaPvC.js";import{t as u}from"./SettingsSubPage-CsY5FsJd.js";import{r as d,t as f}from"./bytes-x4W1Vnrb.js";import{Di as p,Fs as m,Pu as h,ju as g}from"./appRestorePoint-xxog5I94.js";import{l as _}from"./runtime-DIFY18xI.js";import{i as v}from"./hostPermissions-BI3Xv8qP.js";import{n as y,t as b}from"./nativeHostBridge-CLvpnWE8.js";import{c as x}from"./pocketPackHost-DH6WRLZf.js";import{t as S}from"./htmlEscape-D1Fx-kBx.js";import{i as ee,n as C,r as te}from"./codes-Ca7wHtPY.js";import{n as w,r as T}from"./userFacingError-BjR3Aqq1.js";import{Q as ne,et as re}from"./cloud-CHPjyxNz.js";import{r as ie}from"./hostQrScan-CImwAfXr.js";import{i as ae}from"./react-D7DReQiW.js";import{t as E}from"./jsx-runtime-lTuChwRC.js";var D=e(),O=16e3,oe=`__sepzok/display-storage.json`;function se(e){let t=String(e||``).replace(/\\/g,`/`).replace(/^\/+/,``).trim();return!t||t.length>240||t.includes(`..`)||t.includes(`\0`)||/[<>:"|?*]/.test(t)?null:t}function k(e){let t=e.files&&typeof e.files==`object`?e.files:{},n=[];for(let[e,r]of Object.entries(t)){let t=se(e);t&&typeof r==`string`&&n.push({path:t,text:r})}let r=se(e.entry||`index.html`)||`index.html`;return!n.some(e=>e.path===r)&&!n.some(e=>e.path===`index.html`)&&n.unshift({path:`index.html`,text:`<!doctype html><html><body><p></p></body></html>`}),n}function A(e){return e===`base64`?`base64`:`utf8`}function j(e,t){return A(t)===`base64`?f(e):new TextEncoder().encode(e)}function M(e,t=O){let n=Math.max(1,t),r=Math.max(1,Math.ceil(e.length/n)),i=[];for(let t=0;t<r;t+=1)i.push(e.slice(t*n,(t+1)*n));return i}var ce=16e3;function N(e){let t={"Content-Type":`application/json`};return e.claimToken&&(t[`X-Sepzok-Display-Claim`]=e.claimToken),e.ownerToken&&(t[`X-Sepzok-Display-Owner`]=e.ownerToken),t}var P=class extends Error{status;code;constructor(e,t,n=`error`){super(t),this.status=e,this.code=n}};async function F(e){let t=await e.text();try{return JSON.parse(t)}catch{return{message:t}}}function le(e){let t=String(e||``).replace(/\/$/,``);return async(e,n={})=>{let r;try{r=await fetch(`${t}${e}`,n)}catch{throw new P(0,`连不上大屏，请再试一次`,`fetch_failed`)}return{status:r.status,data:await F(r)}}}function ue(e,t=le(e)){let n=String(e||``).replace(/\/$/,``);async function r(e,n={}){let{status:r,data:i}=await t(e,n);if(r<200||r>=300)throw new P(r,String(i.message||i.error||`HTTP ${r}`),String(i.error||`error`));return i}return{apiBase:n,async request(e){let t=await r(`/v1/display/r/${encodeURIComponent(e)}/request`,{method:`POST`,headers:{"Content-Type":`application/json`}});if(typeof t.requestId!=`string`||typeof t.matchCode!=`string`)throw new P(500,`申请没有返回号码`,`bad_response`);if(`claimToken`in t&&t.claimToken)throw new P(500,`申请不应带出场凭证`,`leaked_claim`);return{requestId:t.requestId,matchCode:t.matchCode}},async getRequest(e){let t=await r(`/v1/display/request/${encodeURIComponent(e)}`);return{status:String(t.status||``),matchCode:t.matchCode==null?void 0:String(t.matchCode),claimToken:t.status===`approved`&&typeof t.claimToken==`string`?t.claimToken:void 0,message:t.message==null?void 0:String(t.message)}},async putPackage(e){let t=new TextEncoder().encode(e.packageText).byteLength;if(t>33554432)throw new P(413,`应用包太大，换一个不超过 32MB 的`,`package_too_large`);let n={"Content-Type":`application/json`,"X-Sepzok-Display-Claim":e.claimToken},i=await r(`/v1/display/r/${encodeURIComponent(e.code)}/package/begin`,{method:`POST`,headers:n,body:JSON.stringify({bytes:t})}),a=String(i.uploadId||``),o=Math.max(1024,Math.min(ce,Number(i.chunkSize)||16e3));if(!a)throw new P(500,`上传没有开始`,`bad_response`);let s=e.packageText,c=Math.max(1,Math.ceil(s.length/o));e.onProgress?.({sentChunks:0,totalChunks:c,ratio:0});for(let t=0;t<c;t+=1)await r(`/v1/display/r/${encodeURIComponent(e.code)}/package/chunk`,{method:`POST`,headers:n,body:JSON.stringify({uploadId:a,index:t,total:c,data:s.slice(t*o,(t+1)*o)})}),e.onProgress?.({sentChunks:t+1,totalChunks:c,ratio:(t+1)/c});let l=await r(`/v1/display/r/${encodeURIComponent(e.code)}/package/commit`,{method:`POST`,headers:n,body:JSON.stringify({uploadId:a,appName:e.appName||``})});return{appName:String(l.appName||e.appName||``)}},async heartbeat(e,t){await r(`/v1/display/r/${encodeURIComponent(e)}/heartbeat`,{method:`POST`,headers:{"Content-Type":`application/json`,"X-Sepzok-Display-Claim":t},body:`{}`})},async release(e,t){let n=await r(`/v1/display/r/${encodeURIComponent(e)}/release`,{method:`POST`,headers:{"Content-Type":`application/json`,"X-Sepzok-Display-Claim":t},body:`{}`});return{claimNonce:n.claimNonce==null?void 0:String(n.claimNonce)}},async getState(e,t={}){return r(`/v1/display/r/${encodeURIComponent(e)}/state`,{headers:t})},async beginXfer(e){let t=await r(`/v1/display/r/${encodeURIComponent(e.code)}/xfer/begin`,{method:`POST`,headers:N(e),body:JSON.stringify({kind:e.kind,direction:e.direction,name:e.name,appId:e.appId||``,files:e.files})}),n=String(t.uploadId||``);if(!n)throw new P(500,`传输没有开始`,`bad_response`);return{uploadId:n}},async putXferText(e){let t=N(e),n=M(e.text),i=n.length;e.onProgress?.({sentChunks:0,totalChunks:i,ratio:0});for(let a=0;a<i;a+=1)await r(`/v1/display/r/${encodeURIComponent(e.code)}/xfer/chunk`,{method:`POST`,headers:t,body:JSON.stringify({uploadId:e.uploadId,path:e.path,index:a,total:i,data:n[a]})}),e.onProgress?.({sentChunks:a+1,totalChunks:i,ratio:(a+1)/i})},async commitXfer(e){await r(`/v1/display/r/${encodeURIComponent(e.code)}/xfer/commit`,{method:`POST`,headers:N(e),body:JSON.stringify({uploadId:e.uploadId})})},async getXferFile(e){let t=N(e),n=new URLSearchParams({uploadId:e.uploadId,path:e.path});e.ticket&&n.set(`ticket`,e.ticket);let i=await r(`/v1/display/r/${encodeURIComponent(e.code)}/xfer/file?${n.toString()}`,{headers:t});return String(i.data??``)},async ackXfer(e){await r(`/v1/display/r/${encodeURIComponent(e.code)}/xfer/ack`,{method:`POST`,headers:N(e),body:JSON.stringify({uploadId:e.uploadId})})}}}var de=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none" role="img" aria-label="Sepzok">
  <g transform="translate(0 -8.5)">
    <polygon points="60,20 25,70 55,65" fill="#3b82f6"/>
    <polygon points="25,70 55,65 60,100" fill="#1e40af"/>
    <polygon points="60,100 36.9,80.2 0,115" fill="#3574e0"/>
    <polygon points="60,20 95,70 65,65" fill="#93c5fd"/>
    <polygon points="95,70 65,65 60,100" fill="#60a5fa"/>
    <polygon points="60,100 83.1,80.2 120,115" fill="#5b9af8"/>
  </g>
</svg>
`;function I(){return`<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(de)}" />`}var fe=12e4,L=12e4,R=18e5,z=5e3;function B(e){var t=e||{},n=t.packageProgress||{};return JSON.stringify({status:t.status||``,hasPackage:t.hasPackage===!0,packageTicket:t.packageTicket||``,receivedChunks:Number(n.receivedChunks)||0,totalChunks:Number(n.totalChunks)||0})}function V(e){var t=e||{},n=t.status||``,r=t.pageHidden===!0,i=Number(t.unchangedMs)||0;return n===`occupied`&&r?{intervalMs:z,pause:!0,stop:!1}:n===`occupied`&&i>=18e5?{intervalMs:z,pause:!1,stop:!0}:n===`occupied`?{intervalMs:z,pause:!1,stop:!1}:n===`pending`&&i>=12e4||n===`waiting`&&i>=12e4?{intervalMs:800,pause:!1,stop:!0}:{intervalMs:800,pause:!1,stop:!1}}var pe=`(function(){
function Buffer(n){var u=new Uint8Array(n);u.copy=function(dest,ds,ss,se){dest.set(this.subarray(ss||0,se==null?this.length:se),ds||0);};u.toString=function(enc){if(enc!=="hex")return Object.prototype.toString.call(this);var s="";for(var i=0;i<this.length;i++)s+=this[i].toString(16).padStart(2,"0");return s;};return u;}
var mods=Object.create(null);
function req(n){if(n==="../package.json")return {version:"2.0.0",license:"MIT"};return mods[n];}
mods["./bitreader"]=(function(module,exports,require){
/*
node-bzip - a pure-javascript Node.JS module for decoding bzip2 data

Copyright (C) 2012 Eli Skeggs

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Adapted from bzip2.js, copyright 2011 antimatter15 (antimatter15@gmail.com).

Based on micro-bunzip by Rob Landley (rob@landley.net).

Based on bzip2 decompression code by Julian R Seward (jseward@acm.org),
which also acknowledges contributions by Mike Burrows, David Wheeler,
Peter Fenwick, Alistair Moffat, Radford Neal, Ian H. Witten,
Robert Sedgewick, and Jon L. Bentley.
*/

var BITMASK = [0x00, 0x01, 0x03, 0x07, 0x0F, 0x1F, 0x3F, 0x7F, 0xFF];

// offset in bytes
var BitReader = function(stream) {
  this.stream = stream;
  this.bitOffset = 0;
  this.curByte = 0;
  this.hasByte = false;
};

BitReader.prototype._ensureByte = function() {
  if (!this.hasByte) {
    this.curByte = this.stream.readByte();
    this.hasByte = true;
  }
};

// reads bits from the buffer
BitReader.prototype.read = function(bits) {
  var result = 0;
  while (bits > 0) {
    this._ensureByte();
    var remaining = 8 - this.bitOffset;
    // if we're in a byte
    if (bits >= remaining) {
      result <<= remaining;
      result |= BITMASK[remaining] & this.curByte;
      this.hasByte = false;
      this.bitOffset = 0;
      bits -= remaining;
    } else {
      result <<= bits;
      var shift = remaining - bits;
      result |= (this.curByte & (BITMASK[bits] << shift)) >> shift;
      this.bitOffset += bits;
      bits = 0;
    }
  }
  return result;
};

// seek to an arbitrary point in the buffer (expressed in bits)
BitReader.prototype.seek = function(pos) {
  var n_bit = pos % 8;
  var n_byte = (pos - n_bit) / 8;
  this.bitOffset = n_bit;
  this.stream.seek(n_byte);
  this.hasByte = false;
};

// reads 6 bytes worth of data using the read method
BitReader.prototype.pi = function() {
  var buf = new Buffer(6), i;
  for (i = 0; i < buf.length; i++) {
    buf[i] = this.read(8);
  }
  return buf.toString('hex');
};

module.exports = BitReader;

return module.exports;
})({exports:{}},{},req);
mods["./stream"]=(function(module,exports,require){
/* very simple input/output stream interface */
var Stream = function() {
};

// input streams //////////////
/** Returns the next byte, or -1 for EOF. */
Stream.prototype.readByte = function() {
  throw new Error("abstract method readByte() not implemented");
};
/** Attempts to fill the buffer; returns number of bytes read, or
 *  -1 for EOF. */
Stream.prototype.read = function(buffer, bufOffset, length) {
  var bytesRead = 0;
  while (bytesRead < length) {
    var c = this.readByte();
    if (c < 0) { // EOF
      return (bytesRead===0) ? -1 : bytesRead;
    }
    buffer[bufOffset++] = c;
    bytesRead++;
  }
  return bytesRead;
};
Stream.prototype.seek = function(new_pos) {
  throw new Error("abstract method seek() not implemented");
};

// output streams ///////////
Stream.prototype.writeByte = function(_byte) {
  throw new Error("abstract method readByte() not implemented");
};
Stream.prototype.write = function(buffer, bufOffset, length) {
  var i;
  for (i=0; i<length; i++) {
    this.writeByte(buffer[bufOffset++]);
  }
  return length;
};
Stream.prototype.flush = function() {
};

module.exports = Stream;

return module.exports;
})({exports:{}},{},req);
mods["./crc32"]=(function(module,exports,require){
/* CRC32, used in Bzip2 implementation.
 * This is a port of CRC32.java from the jbzip2 implementation at
 *   https://code.google.com/p/jbzip2
 * which is:
 *   Copyright (c) 2011 Matthew Francis
 *
 *   Permission is hereby granted, free of charge, to any person
 *   obtaining a copy of this software and associated documentation
 *   files (the "Software"), to deal in the Software without
 *   restriction, including without limitation the rights to use,
 *   copy, modify, merge, publish, distribute, sublicense, and/or sell
 *   copies of the Software, and to permit persons to whom the
 *   Software is furnished to do so, subject to the following
 *   conditions:
 *
 *   The above copyright notice and this permission notice shall be
 *   included in all copies or substantial portions of the Software.
 *
 *   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 *   EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES
 *   OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 *   NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
 *   HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
 *   WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 *   FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR
 *   OTHER DEALINGS IN THE SOFTWARE.
 * This JavaScript implementation is:
 *   Copyright (c) 2013 C. Scott Ananian
 * with the same licensing terms as Matthew Francis' original implementation.
 */
module.exports = (function() {

  /**
   * A static CRC lookup table
   */
  var crc32Lookup = new Uint32Array([
    0x00000000, 0x04c11db7, 0x09823b6e, 0x0d4326d9, 0x130476dc, 0x17c56b6b, 0x1a864db2, 0x1e475005,
    0x2608edb8, 0x22c9f00f, 0x2f8ad6d6, 0x2b4bcb61, 0x350c9b64, 0x31cd86d3, 0x3c8ea00a, 0x384fbdbd,
    0x4c11db70, 0x48d0c6c7, 0x4593e01e, 0x4152fda9, 0x5f15adac, 0x5bd4b01b, 0x569796c2, 0x52568b75,
    0x6a1936c8, 0x6ed82b7f, 0x639b0da6, 0x675a1011, 0x791d4014, 0x7ddc5da3, 0x709f7b7a, 0x745e66cd,
    0x9823b6e0, 0x9ce2ab57, 0x91a18d8e, 0x95609039, 0x8b27c03c, 0x8fe6dd8b, 0x82a5fb52, 0x8664e6e5,
    0xbe2b5b58, 0xbaea46ef, 0xb7a96036, 0xb3687d81, 0xad2f2d84, 0xa9ee3033, 0xa4ad16ea, 0xa06c0b5d,
    0xd4326d90, 0xd0f37027, 0xddb056fe, 0xd9714b49, 0xc7361b4c, 0xc3f706fb, 0xceb42022, 0xca753d95,
    0xf23a8028, 0xf6fb9d9f, 0xfbb8bb46, 0xff79a6f1, 0xe13ef6f4, 0xe5ffeb43, 0xe8bccd9a, 0xec7dd02d,
    0x34867077, 0x30476dc0, 0x3d044b19, 0x39c556ae, 0x278206ab, 0x23431b1c, 0x2e003dc5, 0x2ac12072,
    0x128e9dcf, 0x164f8078, 0x1b0ca6a1, 0x1fcdbb16, 0x018aeb13, 0x054bf6a4, 0x0808d07d, 0x0cc9cdca,
    0x7897ab07, 0x7c56b6b0, 0x71159069, 0x75d48dde, 0x6b93dddb, 0x6f52c06c, 0x6211e6b5, 0x66d0fb02,
    0x5e9f46bf, 0x5a5e5b08, 0x571d7dd1, 0x53dc6066, 0x4d9b3063, 0x495a2dd4, 0x44190b0d, 0x40d816ba,
    0xaca5c697, 0xa864db20, 0xa527fdf9, 0xa1e6e04e, 0xbfa1b04b, 0xbb60adfc, 0xb6238b25, 0xb2e29692,
    0x8aad2b2f, 0x8e6c3698, 0x832f1041, 0x87ee0df6, 0x99a95df3, 0x9d684044, 0x902b669d, 0x94ea7b2a,
    0xe0b41de7, 0xe4750050, 0xe9362689, 0xedf73b3e, 0xf3b06b3b, 0xf771768c, 0xfa325055, 0xfef34de2,
    0xc6bcf05f, 0xc27dede8, 0xcf3ecb31, 0xcbffd686, 0xd5b88683, 0xd1799b34, 0xdc3abded, 0xd8fba05a,
    0x690ce0ee, 0x6dcdfd59, 0x608edb80, 0x644fc637, 0x7a089632, 0x7ec98b85, 0x738aad5c, 0x774bb0eb,
    0x4f040d56, 0x4bc510e1, 0x46863638, 0x42472b8f, 0x5c007b8a, 0x58c1663d, 0x558240e4, 0x51435d53,
    0x251d3b9e, 0x21dc2629, 0x2c9f00f0, 0x285e1d47, 0x36194d42, 0x32d850f5, 0x3f9b762c, 0x3b5a6b9b,
    0x0315d626, 0x07d4cb91, 0x0a97ed48, 0x0e56f0ff, 0x1011a0fa, 0x14d0bd4d, 0x19939b94, 0x1d528623,
    0xf12f560e, 0xf5ee4bb9, 0xf8ad6d60, 0xfc6c70d7, 0xe22b20d2, 0xe6ea3d65, 0xeba91bbc, 0xef68060b,
    0xd727bbb6, 0xd3e6a601, 0xdea580d8, 0xda649d6f, 0xc423cd6a, 0xc0e2d0dd, 0xcda1f604, 0xc960ebb3,
    0xbd3e8d7e, 0xb9ff90c9, 0xb4bcb610, 0xb07daba7, 0xae3afba2, 0xaafbe615, 0xa7b8c0cc, 0xa379dd7b,
    0x9b3660c6, 0x9ff77d71, 0x92b45ba8, 0x9675461f, 0x8832161a, 0x8cf30bad, 0x81b02d74, 0x857130c3,
    0x5d8a9099, 0x594b8d2e, 0x5408abf7, 0x50c9b640, 0x4e8ee645, 0x4a4ffbf2, 0x470cdd2b, 0x43cdc09c,
    0x7b827d21, 0x7f436096, 0x7200464f, 0x76c15bf8, 0x68860bfd, 0x6c47164a, 0x61043093, 0x65c52d24,
    0x119b4be9, 0x155a565e, 0x18197087, 0x1cd86d30, 0x029f3d35, 0x065e2082, 0x0b1d065b, 0x0fdc1bec,
    0x3793a651, 0x3352bbe6, 0x3e119d3f, 0x3ad08088, 0x2497d08d, 0x2056cd3a, 0x2d15ebe3, 0x29d4f654,
    0xc5a92679, 0xc1683bce, 0xcc2b1d17, 0xc8ea00a0, 0xd6ad50a5, 0xd26c4d12, 0xdf2f6bcb, 0xdbee767c,
    0xe3a1cbc1, 0xe760d676, 0xea23f0af, 0xeee2ed18, 0xf0a5bd1d, 0xf464a0aa, 0xf9278673, 0xfde69bc4,
    0x89b8fd09, 0x8d79e0be, 0x803ac667, 0x84fbdbd0, 0x9abc8bd5, 0x9e7d9662, 0x933eb0bb, 0x97ffad0c,
    0xafb010b1, 0xab710d06, 0xa6322bdf, 0xa2f33668, 0xbcb4666d, 0xb8757bda, 0xb5365d03, 0xb1f740b4
  ]);

  var CRC32 = function() {
    /**
     * The current CRC
     */
    var crc = 0xffffffff;

    /**
     * @return The current CRC
     */
    this.getCRC = function() {
      return (~crc) >>> 0; // return an unsigned value
    };

    /**
     * Update the CRC with a single byte
     * @param value The value to update the CRC with
     */
    this.updateCRC = function(value) {
      crc = (crc << 8) ^ crc32Lookup[((crc >>> 24) ^ value) & 0xff];
    };

    /**
     * Update the CRC with a sequence of identical bytes
     * @param value The value to update the CRC with
     * @param count The number of bytes
     */
    this.updateCRCRun = function(value, count) {
      while (count-- > 0) {
        crc = (crc << 8) ^ crc32Lookup[((crc >>> 24) ^ value) & 0xff];
      }
    };
  };
  return CRC32;
})();

return module.exports;
})({exports:{}},{},req);
mods["./index"]=(function(module,exports,require){
/*
seek-bzip - a pure-javascript module for seeking within bzip2 data

Copyright (C) 2013 C. Scott Ananian
Copyright (C) 2012 Eli Skeggs
Copyright (C) 2011 Kevin Kwok

Permission is hereby granted, free of charge, to any person obtaining
a copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Adapted from node-bzip, copyright 2012 Eli Skeggs.
Adapted from bzip2.js, copyright 2011 Kevin Kwok (antimatter15@gmail.com).

Based on micro-bunzip by Rob Landley (rob@landley.net).

Based on bzip2 decompression code by Julian R Seward (jseward@acm.org),
which also acknowledges contributions by Mike Burrows, David Wheeler,
Peter Fenwick, Alistair Moffat, Radford Neal, Ian H. Witten,
Robert Sedgewick, and Jon L. Bentley.
*/

var BitReader = require('./bitreader');
var Stream = require('./stream');
var CRC32 = require('./crc32');
var pjson = { version: "2.0.0", license: "MIT" };

var MAX_HUFCODE_BITS = 20;
var MAX_SYMBOLS = 258;
var SYMBOL_RUNA = 0;
var SYMBOL_RUNB = 1;
var MIN_GROUPS = 2;
var MAX_GROUPS = 6;
var GROUP_SIZE = 50;

var WHOLEPI = "314159265359";
var SQRTPI = "177245385090";

var mtf = function(array, index) {
  var src = array[index], i;
  for (i = index; i > 0; i--) {
    array[i] = array[i-1];
  }
  array[0] = src;
  return src;
};

var Err = {
  OK: 0,
  LAST_BLOCK: -1,
  NOT_BZIP_DATA: -2,
  UNEXPECTED_INPUT_EOF: -3,
  UNEXPECTED_OUTPUT_EOF: -4,
  DATA_ERROR: -5,
  OUT_OF_MEMORY: -6,
  OBSOLETE_INPUT: -7,
  END_OF_BLOCK: -8
};
var ErrorMessages = {};
ErrorMessages[Err.LAST_BLOCK] =            "Bad file checksum";
ErrorMessages[Err.NOT_BZIP_DATA] =         "Not bzip data";
ErrorMessages[Err.UNEXPECTED_INPUT_EOF] =  "Unexpected input EOF";
ErrorMessages[Err.UNEXPECTED_OUTPUT_EOF] = "Unexpected output EOF";
ErrorMessages[Err.DATA_ERROR] =            "Data error";
ErrorMessages[Err.OUT_OF_MEMORY] =         "Out of memory";
ErrorMessages[Err.OBSOLETE_INPUT] = "Obsolete (pre 0.9.5) bzip format not supported.";

var _throw = function(status, optDetail) {
  var msg = ErrorMessages[status] || 'unknown error';
  if (optDetail) { msg += ': '+optDetail; }
  var e = new TypeError(msg);
  e.errorCode = status;
  throw e;
};

var Bunzip = function(inputStream, outputStream) {
  this.writePos = this.writeCurrent = this.writeCount = 0;

  this._start_bunzip(inputStream, outputStream);
};
Bunzip.prototype._init_block = function() {
  var moreBlocks = this._get_next_block();
  if ( !moreBlocks ) {
    this.writeCount = -1;
    return false; /* no more blocks */
  }
  this.blockCRC = new CRC32();
  return true;
};
/* XXX micro-bunzip uses (inputStream, inputBuffer, len) as arguments */
Bunzip.prototype._start_bunzip = function(inputStream, outputStream) {
  /* Ensure that file starts with "BZh['1'-'9']." */
  var buf = new Buffer(4);
  if (inputStream.read(buf, 0, 4) !== 4 ||
      String.fromCharCode(buf[0], buf[1], buf[2]) !== 'BZh')
    _throw(Err.NOT_BZIP_DATA, 'bad magic');

  var level = buf[3] - 0x30;
  if (level < 1 || level > 9)
    _throw(Err.NOT_BZIP_DATA, 'level out of range');

  this.reader = new BitReader(inputStream);

  /* Fourth byte (ascii '1'-'9'), indicates block size in units of 100k of
     uncompressed data.  Allocate intermediate buffer for block. */
  this.dbufSize = 100000 * level;
  this.nextoutput = 0;
  this.outputStream = outputStream;
  this.streamCRC = 0;
};
Bunzip.prototype._get_next_block = function() {
  var i, j, k;
  var reader = this.reader;
  // this is get_next_block() function from micro-bunzip:
  /* Read in header signature and CRC, then validate signature.
     (last block signature means CRC is for whole file, return now) */
  var h = reader.pi();
  if (h === SQRTPI) { // last block
    return false; /* no more blocks */
  }
  if (h !== WHOLEPI)
    _throw(Err.NOT_BZIP_DATA);
  this.targetBlockCRC = reader.read(32) >>> 0; // (convert to unsigned)
  this.streamCRC = (this.targetBlockCRC ^
                    ((this.streamCRC << 1) | (this.streamCRC>>>31))) >>> 0;
  /* We can add support for blockRandomised if anybody complains.  There was
     some code for this in busybox 1.0.0-pre3, but nobody ever noticed that
     it didn't actually work. */
  if (reader.read(1))
    _throw(Err.OBSOLETE_INPUT);
  var origPointer = reader.read(24);
  if (origPointer > this.dbufSize)
    _throw(Err.DATA_ERROR, 'initial position out of bounds');
  /* mapping table: if some byte values are never used (encoding things
     like ascii text), the compression code removes the gaps to have fewer
     symbols to deal with, and writes a sparse bitfield indicating which
     values were present.  We make a translation table to convert the symbols
     back to the corresponding bytes. */
  var t = reader.read(16);
  var symToByte = new Buffer(256), symTotal = 0;
  for (i = 0; i < 16; i++) {
    if (t & (1 << (0xF - i))) {
      var o = i * 16;
      k = reader.read(16);
      for (j = 0; j < 16; j++)
        if (k & (1 << (0xF - j)))
          symToByte[symTotal++] = o + j;
    }
  }

  /* How many different huffman coding groups does this block use? */
  var groupCount = reader.read(3);
  if (groupCount < MIN_GROUPS || groupCount > MAX_GROUPS)
    _throw(Err.DATA_ERROR);
  /* nSelectors: Every GROUP_SIZE many symbols we select a new huffman coding
     group.  Read in the group selector list, which is stored as MTF encoded
     bit runs.  (MTF=Move To Front, as each value is used it's moved to the
     start of the list.) */
  var nSelectors = reader.read(15);
  if (nSelectors === 0)
    _throw(Err.DATA_ERROR);

  var mtfSymbol = new Buffer(256);
  for (i = 0; i < groupCount; i++)
    mtfSymbol[i] = i;

  var selectors = new Buffer(nSelectors); // was 32768...

  for (i = 0; i < nSelectors; i++) {
    /* Get next value */
    for (j = 0; reader.read(1); j++)
      if (j >= groupCount) _throw(Err.DATA_ERROR);
    /* Decode MTF to get the next selector */
    selectors[i] = mtf(mtfSymbol, j);
  }

  /* Read the huffman coding tables for each group, which code for symTotal
     literal symbols, plus two run symbols (RUNA, RUNB) */
  var symCount = symTotal + 2;
  var groups = [], hufGroup;
  for (j = 0; j < groupCount; j++) {
    var length = new Buffer(symCount), temp = new Uint16Array(MAX_HUFCODE_BITS + 1);
    /* Read huffman code lengths for each symbol.  They're stored in
       a way similar to mtf; record a starting value for the first symbol,
       and an offset from the previous value for everys symbol after that. */
    t = reader.read(5); // lengths
    for (i = 0; i < symCount; i++) {
      for (;;) {
        if (t < 1 || t > MAX_HUFCODE_BITS) _throw(Err.DATA_ERROR);
        /* If first bit is 0, stop.  Else second bit indicates whether
           to increment or decrement the value. */
        if(!reader.read(1))
          break;
        if(!reader.read(1))
          t++;
        else
          t--;
      }
      length[i] = t;
    }

    /* Find largest and smallest lengths in this group */
    var minLen,  maxLen;
    minLen = maxLen = length[0];
    for (i = 1; i < symCount; i++) {
      if (length[i] > maxLen)
        maxLen = length[i];
      else if (length[i] < minLen)
        minLen = length[i];
    }

    /* Calculate permute[], base[], and limit[] tables from length[].
     *
     * permute[] is the lookup table for converting huffman coded symbols
     * into decoded symbols.  base[] is the amount to subtract from the
     * value of a huffman symbol of a given length when using permute[].
     *
     * limit[] indicates the largest numerical value a symbol with a given
     * number of bits can have.  This is how the huffman codes can vary in
     * length: each code with a value>limit[length] needs another bit.
     */
    hufGroup = {};
    groups.push(hufGroup);
    hufGroup.permute = new Uint16Array(MAX_SYMBOLS);
    hufGroup.limit = new Uint32Array(MAX_HUFCODE_BITS + 2);
    hufGroup.base = new Uint32Array(MAX_HUFCODE_BITS + 1);
    hufGroup.minLen = minLen;
    hufGroup.maxLen = maxLen;
    /* Calculate permute[].  Concurently, initialize temp[] and limit[]. */
    var pp = 0;
    for (i = minLen; i <= maxLen; i++) {
      temp[i] = hufGroup.limit[i] = 0;
      for (t = 0; t < symCount; t++)
        if (length[t] === i)
          hufGroup.permute[pp++] = t;
    }
    /* Count symbols coded for at each bit length */
    for (i = 0; i < symCount; i++)
      temp[length[i]]++;
    /* Calculate limit[] (the largest symbol-coding value at each bit
     * length, which is (previous limit<<1)+symbols at this level), and
     * base[] (number of symbols to ignore at each bit length, which is
     * limit minus the cumulative count of symbols coded for already). */
    pp = t = 0;
    for (i = minLen; i < maxLen; i++) {
      pp += temp[i];
      /* We read the largest possible symbol size and then unget bits
         after determining how many we need, and those extra bits could
         be set to anything.  (They're noise from future symbols.)  At
         each level we're really only interested in the first few bits,
         so here we set all the trailing to-be-ignored bits to 1 so they
         don't affect the value>limit[length] comparison. */
      hufGroup.limit[i] = pp - 1;
      pp <<= 1;
      t += temp[i];
      hufGroup.base[i + 1] = pp - t;
    }
    hufGroup.limit[maxLen + 1] = Number.MAX_VALUE; /* Sentinal value for reading next sym. */
    hufGroup.limit[maxLen] = pp + temp[maxLen] - 1;
    hufGroup.base[minLen] = 0;
  }
  /* We've finished reading and digesting the block header.  Now read this
     block's huffman coded symbols from the file and undo the huffman coding
     and run length encoding, saving the result into dbuf[dbufCount++]=uc */

  /* Initialize symbol occurrence counters and symbol Move To Front table */
  var byteCount = new Uint32Array(256);
  for (i = 0; i < 256; i++)
    mtfSymbol[i] = i;
  /* Loop through compressed symbols. */
  var runPos = 0, dbufCount = 0, selector = 0, uc;
  var dbuf = this.dbuf = new Uint32Array(this.dbufSize);
  symCount = 0;
  for (;;) {
    /* Determine which huffman coding group to use. */
    if (!(symCount--)) {
      symCount = GROUP_SIZE - 1;
      if (selector >= nSelectors) { _throw(Err.DATA_ERROR); }
      hufGroup = groups[selectors[selector++]];
    }
    /* Read next huffman-coded symbol. */
    i = hufGroup.minLen;
    j = reader.read(i);
    for (;;i++) {
      if (i > hufGroup.maxLen) { _throw(Err.DATA_ERROR); }
      if (j <= hufGroup.limit[i])
        break;
      j = (j << 1) | reader.read(1);
    }
    /* Huffman decode value to get nextSym (with bounds checking) */
    j -= hufGroup.base[i];
    if (j < 0 || j >= MAX_SYMBOLS) { _throw(Err.DATA_ERROR); }
    var nextSym = hufGroup.permute[j];
    /* We have now decoded the symbol, which indicates either a new literal
       byte, or a repeated run of the most recent literal byte.  First,
       check if nextSym indicates a repeated run, and if so loop collecting
       how many times to repeat the last literal. */
    if (nextSym === SYMBOL_RUNA || nextSym === SYMBOL_RUNB) {
      /* If this is the start of a new run, zero out counter */
      if (!runPos){
        runPos = 1;
        t = 0;
      }
      /* Neat trick that saves 1 symbol: instead of or-ing 0 or 1 at
         each bit position, add 1 or 2 instead.  For example,
         1011 is 1<<0 + 1<<1 + 2<<2.  1010 is 2<<0 + 2<<1 + 1<<2.
         You can make any bit pattern that way using 1 less symbol than
         the basic or 0/1 method (except all bits 0, which would use no
         symbols, but a run of length 0 doesn't mean anything in this
         context).  Thus space is saved. */
      if (nextSym === SYMBOL_RUNA)
        t += runPos;
      else
        t += 2 * runPos;
      runPos <<= 1;
      continue;
    }
    /* When we hit the first non-run symbol after a run, we now know
       how many times to repeat the last literal, so append that many
       copies to our buffer of decoded symbols (dbuf) now.  (The last
       literal used is the one at the head of the mtfSymbol array.) */
    if (runPos){
      runPos = 0;
      if (dbufCount + t > this.dbufSize) { _throw(Err.DATA_ERROR); }
      uc = symToByte[mtfSymbol[0]];
      byteCount[uc] += t;
      while (t--)
        dbuf[dbufCount++] = uc;
    }
    /* Is this the terminating symbol? */
    if (nextSym > symTotal)
      break;
    /* At this point, nextSym indicates a new literal character.  Subtract
       one to get the position in the MTF array at which this literal is
       currently to be found.  (Note that the result can't be -1 or 0,
       because 0 and 1 are RUNA and RUNB.  But another instance of the
       first symbol in the mtf array, position 0, would have been handled
       as part of a run above.  Therefore 1 unused mtf position minus
       2 non-literal nextSym values equals -1.) */
    if (dbufCount >= this.dbufSize) { _throw(Err.DATA_ERROR); }
    i = nextSym - 1;
    uc = mtf(mtfSymbol, i);
    uc = symToByte[uc];
    /* We have our literal byte.  Save it into dbuf. */
    byteCount[uc]++;
    dbuf[dbufCount++] = uc;
  }
  /* At this point, we've read all the huffman-coded symbols (and repeated
     runs) for this block from the input stream, and decoded them into the
     intermediate buffer.  There are dbufCount many decoded bytes in dbuf[].
     Now undo the Burrows-Wheeler transform on dbuf.
     See http://dogma.net/markn/articles/bwt/bwt.htm
  */
  if (origPointer < 0 || origPointer >= dbufCount) { _throw(Err.DATA_ERROR); }
  /* Turn byteCount into cumulative occurrence counts of 0 to n-1. */
  j = 0;
  for (i = 0; i < 256; i++) {
    k = j + byteCount[i];
    byteCount[i] = j;
    j = k;
  }
  /* Figure out what order dbuf would be in if we sorted it. */
  for (i = 0; i < dbufCount; i++) {
    uc = dbuf[i] & 0xff;
    dbuf[byteCount[uc]] |= (i << 8);
    byteCount[uc]++;
  }
  /* Decode first byte by hand to initialize "previous" byte.  Note that it
     doesn't get output, and if the first three characters are identical
     it doesn't qualify as a run (hence writeRunCountdown=5). */
  var pos = 0, current = 0, run = 0;
  if (dbufCount) {
    pos = dbuf[origPointer];
    current = (pos & 0xff);
    pos >>= 8;
    run = -1;
  }
  this.writePos = pos;
  this.writeCurrent = current;
  this.writeCount = dbufCount;
  this.writeRun = run;

  return true; /* more blocks to come */
};
/* Undo burrows-wheeler transform on intermediate buffer to produce output.
   If start_bunzip was initialized with out_fd=-1, then up to len bytes of
   data are written to outbuf.  Return value is number of bytes written or
   error (all errors are negative numbers).  If out_fd!=-1, outbuf and len
   are ignored, data is written to out_fd and return is RETVAL_OK or error.
*/
Bunzip.prototype._read_bunzip = function(outputBuffer, len) {
    var copies, previous, outbyte;
    /* james@jamestaylor.org: writeCount goes to -1 when the buffer is fully
       decoded, which results in this returning RETVAL_LAST_BLOCK, also
       equal to -1... Confusing, I'm returning 0 here to indicate no
       bytes written into the buffer */
  if (this.writeCount < 0) { return 0; }

  var gotcount = 0;
  var dbuf = this.dbuf, pos = this.writePos, current = this.writeCurrent;
  var dbufCount = this.writeCount, outputsize = this.outputsize;
  var run = this.writeRun;

  while (dbufCount) {
    dbufCount--;
    previous = current;
    pos = dbuf[pos];
    current = pos & 0xff;
    pos >>= 8;
    if (run++ === 3){
      copies = current;
      outbyte = previous;
      current = -1;
    } else {
      copies = 1;
      outbyte = current;
    }
    this.blockCRC.updateCRCRun(outbyte, copies);
    while (copies--) {
      this.outputStream.writeByte(outbyte);
      this.nextoutput++;
    }
    if (current != previous)
      run = 0;
  }
  this.writeCount = dbufCount;
  // check CRC
  if (this.blockCRC.getCRC() !== this.targetBlockCRC) {
    _throw(Err.DATA_ERROR, "Bad block CRC "+
           "(got "+this.blockCRC.getCRC().toString(16)+
           " expected "+this.targetBlockCRC.toString(16)+")");
  }
  return this.nextoutput;
};

var coerceInputStream = function(input) {
  if ('readByte' in input) { return input; }
  var inputStream = new Stream();
  inputStream.pos = 0;
  inputStream.readByte = function() { return input[this.pos++]; };
  inputStream.seek = function(pos) { this.pos = pos; };
  inputStream.eof = function() { return this.pos >= input.length; };
  return inputStream;
};
var coerceOutputStream = function(output) {
  var outputStream = new Stream();
  var resizeOk = true;
  if (output) {
    if (typeof(output)==='number') {
      outputStream.buffer = new Buffer(output);
      resizeOk = false;
    } else if ('writeByte' in output) {
      return output;
    } else {
      outputStream.buffer = output;
      resizeOk = false;
    }
  } else {
    outputStream.buffer = new Buffer(16384);
  }
  outputStream.pos = 0;
  outputStream.writeByte = function(_byte) {
    if (resizeOk && this.pos >= this.buffer.length) {
      var newBuffer = new Buffer(this.buffer.length*2);
      this.buffer.copy(newBuffer);
      this.buffer = newBuffer;
    }
    this.buffer[this.pos++] = _byte;
  };
  outputStream.getBuffer = function() {
    // trim buffer
    if (this.pos !== this.buffer.length) {
      if (!resizeOk)
        throw new TypeError('outputsize does not match decoded input');
      var newBuffer = new Buffer(this.pos);
      this.buffer.copy(newBuffer, 0, 0, this.pos);
      this.buffer = newBuffer;
    }
    return this.buffer;
  };
  outputStream._coerced = true;
  return outputStream;
};

/* Static helper functions */
Bunzip.Err = Err;
// 'input' can be a stream or a buffer
// 'output' can be a stream or a buffer or a number (buffer size)
Bunzip.decode = function(input, output, multistream) {
  // make a stream from a buffer, if necessary
  var inputStream = coerceInputStream(input);
  var outputStream = coerceOutputStream(output);

  var bz = new Bunzip(inputStream, outputStream);
  while (true) {
    if ('eof' in inputStream && inputStream.eof()) break;
    if (bz._init_block()) {
      bz._read_bunzip();
    } else {
      var targetStreamCRC = bz.reader.read(32) >>> 0; // (convert to unsigned)
      if (targetStreamCRC !== bz.streamCRC) {
        _throw(Err.DATA_ERROR, "Bad stream CRC "+
               "(got "+bz.streamCRC.toString(16)+
               " expected "+targetStreamCRC.toString(16)+")");
      }
      if (multistream &&
          'eof' in inputStream &&
          !inputStream.eof()) {
        // note that start_bunzip will also resync the bit reader to next byte
        bz._start_bunzip(inputStream, outputStream);
      } else break;
    }
  }
  if ('getBuffer' in outputStream)
    return outputStream.getBuffer();
};
Bunzip.decodeBlock = function(input, pos, output) {
  // make a stream from a buffer, if necessary
  var inputStream = coerceInputStream(input);
  var outputStream = coerceOutputStream(output);
  var bz = new Bunzip(inputStream, outputStream);
  bz.reader.seek(pos);
  /* Fill the decode buffer for the block */
  var moreBlocks = bz._get_next_block();
  if (moreBlocks) {
    /* Init the CRC for writing */
    bz.blockCRC = new CRC32();

    /* Zero this so the current byte from before the seek is not written */
    bz.writeCopies = 0;

    /* Decompress the block and write to stdout */
    bz._read_bunzip();
    // XXX keep writing?
  }
  if ('getBuffer' in outputStream)
    return outputStream.getBuffer();
};
/* Reads bzip2 file from stream or buffer \`input\`, and invoke
 * \`callback(position, size)\` once for each bzip2 block,
 * where position gives the starting position (in *bits*)
 * and size gives uncompressed size of the block (in *bytes*). */
Bunzip.table = function(input, callback, multistream) {
  // make a stream from a buffer, if necessary
  var inputStream = new Stream();
  inputStream.delegate = coerceInputStream(input);
  inputStream.pos = 0;
  inputStream.readByte = function() {
    this.pos++;
    return this.delegate.readByte();
  };
  if (inputStream.delegate.eof) {
    inputStream.eof = inputStream.delegate.eof.bind(inputStream.delegate);
  }
  var outputStream = new Stream();
  outputStream.pos = 0;
  outputStream.writeByte = function() { this.pos++; };

  var bz = new Bunzip(inputStream, outputStream);
  var blockSize = bz.dbufSize;
  while (true) {
    if ('eof' in inputStream && inputStream.eof()) break;

    var position = inputStream.pos*8 + bz.reader.bitOffset;
    if (bz.reader.hasByte) { position -= 8; }

    if (bz._init_block()) {
      var start = outputStream.pos;
      bz._read_bunzip();
      callback(position, outputStream.pos - start);
    } else {
      var crc = bz.reader.read(32); // (but we ignore the crc)
      if (multistream &&
          'eof' in inputStream &&
          !inputStream.eof()) {
        // note that start_bunzip will also resync the bit reader to next byte
        bz._start_bunzip(inputStream, outputStream);
        console.assert(bz.dbufSize === blockSize,
                       "shouldn't change block size within multistream file");
      } else break;
    }
  }
};

Bunzip.Stream = Stream;

Bunzip.version = pjson.version;
Bunzip.license = pjson.license;

module.exports = Bunzip;

return module.exports;
})({exports:{}},{},req);
var Bunzip=mods["./index"];
if(typeof globalThis!=="undefined")globalThis.Bunzip=Bunzip;
else if(typeof window!=="undefined")window.Bunzip=Bunzip;
})();
`,H=`function extractTarBz2(archive) {
    var BunzipImpl = typeof Bunzip !== 'undefined' ? Bunzip : null
    if (!BunzipImpl || typeof BunzipImpl.decode !== 'function') {
      throw new Error('缺少解压模块')
    }
    var decoded = BunzipImpl.decode(archive)
    var tar = decoded instanceof Uint8Array ? decoded : new Uint8Array(decoded)
    function readOctal(bytes, start, len) {
      var text = ''
      for (var i = 0; i < len; i++) {
        var c = bytes[start + i]
        if (!c || c === 0 || c === 32) continue
        text += String.fromCharCode(c)
      }
      var n = parseInt(text.trim(), 8)
      return isFinite(n) ? n : 0
    }
    function readCString(bytes, start, len) {
      var end = start
      var last = start + len
      while (end < last && bytes[end]) end += 1
      return new TextDecoder().decode(bytes.subarray(start, end))
    }
    var out = {}
    var offset = 0
    while (offset + 512 <= tar.length) {
      var header = tar.subarray(offset, offset + 512)
      var name = readCString(header, 0, 100)
      if (!name) break
      var size = readOctal(header, 124, 12)
      var type = header[156]
      offset += 512
      var prefix = readCString(header, 345, 155)
      var path = prefix ? prefix + '/' + name : name
      if (type === 0 || type === 48) {
        out[path.replace(/^\\.\\//, '')] = tar.slice(offset, offset + size)
      }
      offset += Math.ceil(size / 512) * 512
    }
    return out
  }
`,U={packId:`speech-engine-ondevice-wasm`,file:`sherpa-onnx-wasm-nodejs.wasm`,version:`1.13.7`,bytes:14869504,sha256:`ef5926d45aae2738dabf649a5f626cf9827ba18f45453840c56eebb31ca2dd1b`},W=[`sherpa-onnx-wasm-nodejs.js`,`sherpa-onnx-asr.js`,`sherpa-onnx-tts.js`,`sherpa-onnx-wave.js`,`sepzok-speech-worker.js`],G={id:`speech-asr-ondevice-zh`,file:`sherpa-onnx-paraformer-zh-small-2024-03-09.tar.bz2`,bytes:77920048,sha256:`da92b3db5218c5be53aad53e57d1b6e63e7fc98a0e054fbdd6dbe18e9c6b1450`,files:[{role:`model`,names:[`model.int8.onnx`,`model.onnx`]},{role:`tokens`,names:[`tokens.txt`]},{role:`am`,names:[`am.mvn`]}]},K={id:`speech-tts-ondevice-xiaoya`,file:`vits-piper-zh_CN-xiao_ya-medium.tar.bz2`,bytes:60462944,sha256:`9396a3dffbb95b037acaa18094500f58d0db9a7c4f2689554e2539717cf0db65`,files:[{role:`model`,names:[`zh_CN-xiao_ya-medium.onnx`]},{role:`tokens`,names:[`tokens.txt`]},{role:`lexicon`,names:[`lexicon.txt`]},{role:`rules`,names:[`phone.fst`,`date.fst`,`number.fst`]}]},q=x;function J(){return!1}function me(){return``}function he(){let e=J(),t=(t,n)=>e?me(t,n):``;return{enabled:e,packsBase:e?q:``,engine:{...U,url:t(U.packId,U.file)},glue:W.map(e=>({file:e,url:t(U.packId,e)})),asr:{...G,url:t(G.id,G.file)},tts:{...K,url:t(K.id,K.file)}}}function ge(){var e=GUEST_SPEECH_CFG,t=`sepzok-speech-ondevice`,n=`packs`,r=`engine`,i=`wasm`,a=null,o=Object.create(null),s=Object.create(null),c=0,l=!1,u=``,d=``,f=0,p=null;function m(){return Date.now().toString(16)+`-`+Math.random().toString(16).slice(2)}function h(e){return crypto.subtle.digest(`SHA-256`,e.slice().buffer).then(function(e){return Array.from(new Uint8Array(e)).map(function(e){return e.toString(16).padStart(2,`0`)}).join(``)})}function g(){return new Promise(function(e,i){var a=indexedDB.open(t,1);a.onupgradeneeded=function(){var e=a.result;e.objectStoreNames.contains(n)||e.createObjectStore(n),e.objectStoreNames.contains(r)||e.createObjectStore(r)},a.onsuccess=function(){e(a.result)},a.onerror=function(){i(a.error||Error(`打不开本地语音缓存`))}})}function _(e,t){return g().then(function(n){return new Promise(function(r,i){var a=n.transaction(e).objectStore(e).get(t);a.onsuccess=function(){n.close(),r(a.result||null)},a.onerror=function(){n.close(),i(a.error||Error(`读取语音缓存失败`))}})})}function v(e,t,n){return g().then(function(r){return new Promise(function(i,a){var o=r.transaction(e,`readwrite`).objectStore(e).put(n,t);o.onsuccess=function(){r.close(),i()},o.onerror=function(){r.close(),a(o.error||Error(`写入语音缓存失败`))}})})}function y(e,t,n,r,i){return fetch(e,i?{signal:i}:void 0).then(function(e){if(!e.ok)throw Error(`下载失败 `+e.status);var i=e.body&&e.body.getReader?e.body.getReader():null;if(!i)return e.arrayBuffer().then(function(e){var i=new Uint8Array(e);return r&&r(i.byteLength,n||i.byteLength),h(i).then(function(e){if(e!==t)throw Error(`模型校验失败`);return i})});var a=[],o=0,s=Number(e.headers.get(`content-length`)||n||0);function c(){return i.read().then(function(e){if(e.done){for(var i=new Uint8Array(o),l=0,u=0;u<a.length;u++)i.set(a[u],l),l+=a[u].byteLength;return h(i).then(function(e){if(e!==t)throw Error(`模型校验失败`);return i})}return e.value&&(a.push(e.value),o+=e.value.byteLength,r&&r(o,s||n||o)),c()})}return c()})}function b(e){var t=String(e||``).split(/[/\\]/);return t[t.length-1]||e}function x(e,t){for(var n=Object.keys(e),r=0;r<t.length;r++)for(var i=0;i<n.length;i++)if(b(n[i])===t[r])return n[i];return``}function S(e,t){for(var n=e&&e.files||[],r=0;r<n.length;r++)if(n[r].role===t&&n[r].names&&n[r].names.length)return n[r].names;return[]}function ee(t){var n=x(t,S(e.asr,`model`)),r=x(t,S(e.asr,`tokens`));if(!n||!r)throw Error(`找不到听写模型文件`);return{model:n,tokens:r}}function C(t){var n=S(e.tts,`rules`),r=x(t,S(e.tts,`model`)),i=x(t,S(e.tts,`tokens`)),a=x(t,S(e.tts,`lexicon`)),o=x(t,n.length?[n[0]]:[]),s=x(t,n.length>1?[n[1]]:[]),c=x(t,n.length>2?[n[2]]:[]);if(!r||!i||!a||!o||!s||!c)throw Error(`找不到朗读模型文件`);return{model:r,tokens:i,lexicon:a,phone:o,date:s,number:c}}function te(e){var t={};return Object.keys(e).forEach(function(n){t[n]=e[n].slice().buffer}),t}function w(e){var t=e.requestId||m(),n=Object.assign({},e,{requestId:t});return new Promise(function(e,r){o[t]=function(t){t.type===`error`?r(Error(String(t.error||`语音推理失败`))):e(t)},a.postMessage(n)})}function T(e,t,n){if(a)return Promise.resolve();var r=t.join(`
;
`)+`
`+String(n||``).replace(/importScripts\([^)]*\)/g,``),i=new Blob([r],{type:`text/javascript`}),s=URL.createObjectURL(i);return a=new Worker(s),a.onmessage=function(e){var t=e.data||{},n=typeof t.requestId==`string`?t.requestId:``,r=o[n];r&&(delete o[n],r(t))},w({type:`init`,wasm:e}).catch(function(e){try{a.terminate()}catch{}throw a=null,e})}function ne(e,t){var n=e.byteLength,r=new Uint8Array(44+n),i=new DataView(r.buffer);function a(e,t){for(var n=0;n<t.length;n++)i.setUint8(e+n,t.charCodeAt(n))}return a(0,`RIFF`),i.setUint32(4,36+n,!0),a(8,`WAVE`),a(12,`fmt `),i.setUint32(16,16,!0),i.setUint16(20,1,!0),i.setUint16(22,1,!0),i.setUint32(24,t,!0),i.setUint32(28,t*2,!0),i.setUint16(32,2,!0),i.setUint16(34,16,!0),a(36,`data`),i.setUint32(40,n,!0),r.set(new Uint8Array(e.buffer,e.byteOffset,n),44),r}function re(e,t){var n=16e3;if(!e.length||t<=0)return new Float32Array;if(t===n)return e;for(var r=t/n,i=Math.max(1,Math.round(e.length/r)),a=new Float32Array(i),o=0;o<i;o++){for(var s=Math.floor(o*r),c=Math.min(e.length,Math.floor((o+1)*r)),l=0,u=0,d=s;d<c;d++)l+=e[d]||0,u++;a[o]=u?l/u:e[s]||0}return a}function ie(e){for(var t=new Int16Array(e.length),n=0;n<e.length;n++){var r=Math.max(-1,Math.min(1,e[n]||0));t[n]=Math.round(r<0?r*32768:r*32767)}return t}function ae(e){for(var t=[],n=32768,r=0;r<e.length;r+=n)t.push(String.fromCharCode.apply(null,e.subarray(r,r+n)));return btoa(t.join(``))}function E(e,t){for(var n=0,r=0;r<e.length;r++)n+=e[r].length;for(var i=new Float32Array(n),a=0,o=0;o<e.length;o++)i.set(e[o],a),a+=e[o].length;var s=ie(re(i,t));return{audioBase64:ae(ne(s,16e3)),format:`wav`,sampleRate:16e3,pcmBytes:s.byteLength}}function D(){return!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia?Promise.reject(Error(`打不开麦克风`)):navigator.mediaDevices.getUserMedia({audio:{channelCount:1}}).then(function(e){var t=new(window.AudioContext||window.webkitAudioContext);return(t.state===`suspended`&&t.resume?t.resume():Promise.resolve()).then(function(){var n=t.createMediaStreamSource(e),r=t.createGain();r.gain.value=0;var i=[],a=t.createScriptProcessor(4096,1,1);a.onaudioprocess=function(e){i.push(new Float32Array(e.inputBuffer.getChannelData(0)))},n.connect(a),a.connect(r),r.connect(t.destination);var o=String(++c);return s[o]={stop:function(){a.disconnect(),n.disconnect(),e.getTracks().forEach(function(e){e.stop()});var r=t.sampleRate||48e3;if(t.close(),delete s[o],!i.length)throw Error(`没有录到声音`);return E(i,r)},cancel:function(){a.disconnect(),n.disconnect(),e.getTracks().forEach(function(e){e.stop()}),t.close(),delete s[o]},snapshot:function(){return i.length?E(i,t.sampleRate||48e3):null}},{sessionId:o}})}).catch(function(e){throw e&&e.name&&String(e.name),Error(`打不开麦克风`)})}function O(e,t,n,r){var i=e.source;i&&i.postMessage({source:`sepzok-speech-record`,type:`response`,id:t,result:n,error:r||null},`*`)}function oe(t,n){var r=n.method,i=n.params||{},a=n.id;function o(e){O(t,a,e,null)}function c(e){O(t,a,null,e&&e.message?e.message:String(e||`语音失败`))}if(!l&&r!==`requestPermission`)c(Error(`设备内语音还没准备好`));else if(r===`requestPermission`){if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){o(`denied`);return}navigator.mediaDevices.getUserMedia({audio:!0}).then(function(e){e.getTracks().forEach(function(e){e.stop()}),o(`granted`)}).catch(function(){o(`denied`)})}else if(r===`start`)D().then(o).catch(c);else if(r===`stop`||r===`cancel`||r===`snapshot`){var f=s[String(i.sessionId||``)];if(!f){c(Error(`录音已经结束`));return}try{r===`cancel`?(f.cancel(),o({cancelled:!0})):o(r===`snapshot`?f.snapshot():f.stop())}catch(e){c(e)}}else if(r===`getSpeechProviders`){var p=i.kind===`tts`?`tts`:`asr`;o({kind:p,selectedId:p===`tts`?e.tts.id:e.asr.id,options:[{id:p===`tts`?e.tts.id:e.asr.id,label:p===`tts`?`小雅`:`中文听写`,selected:!0}]})}else if(r===`selectSpeechProvider`||r===`selectSpeaker`||r===`selectEmotion`)o({ok:!0});else if(r===`getSpeakers`)o({selectedId:`xiaoya`,options:[{id:`xiaoya`,label:`小雅`,selected:!0}]});else if(r===`getEmotions`)o({selectedId:``,options:[]});else if(r===`speak`){var m=String(i.text||``).trim();if(!m){c(Error(`需要朗读文本`));return}w({type:`speak`,packId:d||e.tts.id,text:m,speed:typeof i.speed==`number`?i.speed:1}).then(function(e){o({audioBase64:String(e.audioBase64||``),mimeType:e.mimeType||`audio/wav`})}).catch(c)}else if(r===`recognize`){if(!i.audioBase64){c(Error(`需要录音`));return}w({type:`recognize`,packId:u||e.asr.id,audioBase64:String(i.audioBase64||``)}).then(function(e){o({text:String(e.text||``),utterances:[]})}).catch(c)}else c(Error(`不支持这个语音操作`))}window.addEventListener(`message`,function(e){var t=document.getElementById(`frame`);if(t&&e.source===t.contentWindow){var n=e.data;n&&n.source===`sepzok-speech-record`&&n.type===`request`&&oe(e,n)}}),window.__sepzokDisplaySpeech={isReady:function(){return l},teardown:function(){if(f+=1,l=!1,u=``,d=``,p){try{p.abort()}catch{}p=null}if(Object.keys(s).forEach(function(e){try{s[e].cancel()}catch{}}),a){try{a.terminate()}catch{}a=null}},prepare:function(t){if(e.enabled===!1||!e.engine||!e.engine.url)return Promise.reject(Error(`无法下载`));if(p)try{p.abort()}catch{}p=typeof AbortController==`function`?new AbortController:null;var a=p?p.signal:null,o=++f;function s(){return o!==f}function c(){if(s())throw Error(`已取消`)}var m=0,h=e.engine.bytes+e.asr.bytes+e.tts.bytes;function g(e,n){m+=e,t&&t(Math.min(1,m/Math.max(1,h)),n)}function b(){return Promise.all(e.glue.map(function(e){return fetch(e.url,a?{signal:a}:void 0).then(function(e){if(!e.ok)throw Error(`下载失败 `+e.status);return e.text()})}))}function x(){return _(r,i).then(function(t){if(t&&t.sha256===e.engine.sha256&&t.wasm)return g(e.engine.bytes,e.engine.bytes),t.wasm;var n=0;return y(e.engine.url,e.engine.sha256,e.engine.bytes,function(e,t){g(e-n,t),n=e},a).then(function(t){var n=t.slice().buffer;return v(r,i,{sha256:e.engine.sha256,version:e.engine.version,wasm:n}).then(function(){return n})})})}function S(e,t){return _(n,e.id).then(function(r){if(r&&r.sha256===e.sha256&&r.files)return g(e.bytes,e.bytes),r;var i=0;return y(e.url,e.sha256,e.bytes,function(e,t){g(e-i,t),i=e},a).then(function(r){var i=extractTarBz2(r),a={};Object.keys(i).forEach(function(e){a[e]=i[e].slice().buffer});var o={id:e.id,sha256:e.sha256,files:a,kind:t};return v(n,e.id,o).then(function(){return o})})})}return Promise.all([x(),b(),S(e.asr,`asr`),S(e.tts,`tts`)]).then(function(t){c();var n=t[0],r=t[1],i=t[2],a=t[3],o=r[r.length-1];return T(n,r.slice(0,-1),o).then(function(){c();var t={};Object.keys(i.files).forEach(function(e){t[e]=new Uint8Array(i.files[e])});var n={};Object.keys(a.files).forEach(function(e){n[e]=new Uint8Array(a.files[e])});var r=ee(t),o=C(n);return w({type:`load`,kind:`asr`,packId:e.asr.id,paths:r,files:te(t)}).then(function(){return c(),u=e.asr.id,w({type:`load`,kind:`tts`,packId:e.tts.id,paths:o,files:te(n)})})})}).then(function(){return c(),d=e.tts.id,l=!0,!0}).catch(function(e){try{window.__sepzokDisplaySpeech.teardown()}catch{}throw e})}}}function _e(){let e=he();return(pe+`var GUEST_SPEECH_CFG = `+JSON.stringify(e)+`;
`+H+ge.toString()+`
installGuestSpeechHost();
`).replace(/<\/script/gi,`<\\/script`)}function Y(e){var t=`<script>(function(){window.sepzok=window.sepzok||{};var pending=Object.create(null);var seq=0;window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.source!=="sepzok-speech-record")return;if(d.type!=="response")return;var e=pending[d.id];if(!e)return;delete pending[d.id];if(d.error)e.reject(new Error(d.error));else e.resolve(d.result);});function call(method,params){return new Promise(function(resolve,reject){var id=++seq;pending[id]={resolve:resolve,reject:reject};try{parent.postMessage({source:"sepzok-speech-record",type:"request",id:id,method:method,params:params||{}},"*");}catch(err){delete pending[id];reject(err);}})};function failReady(){return Promise.reject(new Error("设备内语音还没准备好"));}window.sepzok.speech={record:function(){return call("start").then(function(started){var sid=started&&started.sessionId;if(!sid)throw new Error("打不开麦克风");return{stop:function(){return call("stop",{sessionId:sid});},cancel:function(){return call("cancel",{sessionId:sid});},snapshot:function(){return call("snapshot",{sessionId:sid});}};});},speak:function(opts){opts=opts||{};return call("speak",opts).then(function(data){var b64=data&&data.audioBase64;if(!b64)throw new Error("朗读没有返回音频");return{dataUrl:"data:"+(data.mimeType||"audio/wav")+";base64,"+b64,mimeType:data.mimeType||"audio/wav"};});},recognize:function(opts){opts=opts||{};return call("recognize",opts).then(function(data){return{text:(data&&data.text)||"",utterances:(data&&data.utterances)||[]};});},prepare:function(items){var list=Array.isArray(items)?items:[];var ready=0;var tasks=[];for(var i=0;i<list.length;i++){var t=String((list[i]||{}).text||"").trim();if(!t)continue;tasks.push(window.sepzok.speech.speak({text:t,speed:list[i].speed}).then(function(){ready+=1;}));}return Promise.all(tasks).then(function(){return{ready:ready,pending:tasks.length};});},getProviders:function(kind){return call("getSpeechProviders",{kind:kind||"asr"});},selectProvider:function(kind,pluginId){return call("selectSpeechProvider",{kind:kind||"asr",pluginId:pluginId});},getSpeakers:function(){return call("getSpeakers");},selectSpeaker:function(speakerId){return call("selectSpeaker",{speakerId:speakerId});},getEmotions:function(){return call("getEmotions");},selectEmotion:function(emotionId){return call("selectEmotion",{emotionId:emotionId});},onProvidersChange:function(){return function(){};},listen:function(options){var opts=options||{};return window.sepzok.speech.record().then(function(rec){var timer=0;var busy=false;var stopped=false;var lastPcm=0;function clip(wav){return window.sepzok.speech.recognize({audioBase64:wav.audioBase64,format:wav.format||"wav",sampleRate:wav.sampleRate||16000});}function tick(){if(stopped||busy||typeof rec.snapshot!=="function")return;busy=true;Promise.resolve(rec.snapshot()).then(function(wav){if(stopped||!wav||!wav.audioBase64)return;var pcm=typeof wav.pcmBytes==="number"?wav.pcmBytes:0;if(pcm&&pcm<12800)return;if(pcm&&lastPcm&&pcm-lastPcm<5760)return;return clip(wav).then(function(result){if(stopped)return;if(pcm)lastPcm=pcm;var text=result&&result.text?String(result.text):"";if(text&&opts.onPartial)opts.onPartial(text);});}).catch(function(){}).then(function(){busy=false;});}timer=setInterval(tick,650);tick();return{stop:function(){stopped=true;if(timer)clearInterval(timer);return Promise.resolve(rec.stop()).then(function(wav){return clip(wav).then(function(result){if(opts.onFinal)opts.onFinal(result.text||"",result.utterances);return result;});});},cancel:function(){stopped=true;if(timer)clearInterval(timer);rec.cancel();}};});},recognizeStream:function(options){var opts=options||{};return window.sepzok.speech.recognize(opts).then(function(result){if(opts.onFinal)opts.onFinal(result.text||"",result.utterances);if(opts.onDone)opts.onDone();return result;});}};if(typeof window.requestHostPermission!=="function"){window.requestHostPermission=function(name){if(name&&name!=="microphone")return Promise.resolve("unsupported");return call("requestPermission",{name:"microphone"});};}void failReady;})();<\/script>`;return/<head[^>]*>/i.test(e)?e.replace(/<head[^>]*>/i,function(e){return e+t}):t+e}function X(){return Y.toString()+`
`}function ve(e,t,n){var r=`<script>(function(){var store=`+t+`;function k(x){return String(x||"");}window.sepzok=window.sepzok||{};window.sepzok.cloud={getApiBase:function(){return `+n+`;}};window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.source!=="pocket-display-store")return;if(d.type==="snapshot"){store=d.snapshot||{};}});parent.postMessage({source:"pocket-display-app",type:"ready"},"*");var mem={getItem:function(key){return Object.prototype.hasOwnProperty.call(store,k(key))?store[k(key)]:null;},setItem:function(key,val){store[k(key)]=String(val);parent.postMessage({source:"pocket-display-app",type:"set",key:k(key),value:String(val)},"*");},removeItem:function(key){delete store[k(key)];parent.postMessage({source:"pocket-display-app",type:"remove",key:k(key)},"*");},clear:function(){store={};parent.postMessage({source:"pocket-display-app",type:"clear"},"*");},key:function(i){return Object.keys(store)[i]||null;}};Object.defineProperty(mem,"length",{get:function(){return Object.keys(store).length;}});try{Object.defineProperty(window,"localStorage",{value:mem});}catch(e){window.localStorage=mem;}})();<\/script>`;return/<head[^>]*>/i.test(e)?e.replace(/<head[^>]*>/i,function(e){return e+r}):r+e}function ye(e,t,n){var r=e&&e.app?e.app:null;if(!r||!r.files)throw Error(`包不完整`);var i=r.files,a=r.entry||`index.html`;if(!i[a]&&!i[`index.html`])throw Error(`缺少 index.html`);var o=t==null?`null`:JSON.stringify(String(t)),s={};e&&e.displayStorage&&typeof e.displayStorage==`object`&&!Array.isArray(e.displayStorage)&&Object.keys(e.displayStorage).forEach(function(t){typeof e.displayStorage[t]==`string`&&(s[t]=e.displayStorage[t])});var c=JSON.stringify(s).replace(/</g,`\\u003c`),l=ve(g(i,a),c,o);return n&&n.speech&&(l=Y(l)),l}function be(){return(h()+`
`+X()+ve.toString()+`
`+ye.toString()).replace(/<\/script/gi,`<\\/script`)}be();var xe=`allow-scripts allow-forms allow-modals allow-popups`,Se=`
:root {
  --paper: oklch(96% 0.012 95);
  --ink: oklch(24% 0.03 70);
  --muted: oklch(48% 0.02 80);
  --line: oklch(86% 0.016 90);
  --focus: oklch(32% 0.04 70);
  --font: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --display: "Songti SC", "Palatino Linotype", serif;

  --edge-line: rgba(15, 23, 42, 0.16);
  --edge-line-strong: rgba(15, 23, 42, 0.26);
  --edge-line-soft: rgba(15, 23, 42, 0.09);
  --surface-raised: oklch(99% 0.006 95);
  --depth-inset: inset 0 1px 2px rgba(15, 23, 42, 0.1), inset 0 0 0 1px rgba(15, 23, 42, 0.02);
  --depth-control: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 1px rgba(15, 23, 42, 0.07), 0 1px 3px rgba(15, 23, 42, 0.08);
  --depth-card: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 1px 2px rgba(15, 23, 42, 0.07), 0 4px 14px rgba(15, 23, 42, 0.08);
  --depth-float: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 2px 4px rgba(15, 23, 42, 0.07), 0 16px 44px rgba(15, 23, 42, 0.22);

}
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; background: var(--paper); color: var(--ink); font-family: var(--font); }
button { font: inherit; color: inherit; appearance: none; -webkit-appearance: none; border: 0; background: none; cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.app { min-height: 100dvh; display: flex; flex-direction: column; }
.stage { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 28px 20px 40px; text-align: center; gap: 16px; }
h1 { font-family: var(--display); font-size: 1.6rem; margin: 0; font-weight: 650; }
.lead { margin: 0; color: var(--muted); max-width: 28rem; line-height: 1.5; }
.qr { width: min(240px, 70vw); height: auto; background: var(--surface-raised); padding: 10px; border: 1px solid var(--edge-line); box-shadow: var(--depth-card); }
.code { font-variant-numeric: tabular-nums; letter-spacing: 0.12em; font-size: 1.25rem; }
.match { font-variant-numeric: tabular-nums; font-size: 3rem; letter-spacing: 0.16em; font-weight: 700; }
.row { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; align-items: center; }
input { font: inherit; color: inherit; }
.desk { min-height: 44px; padding: 0 12px; border: 1px solid var(--edge-line-strong); background: var(--surface-raised); box-shadow: var(--depth-inset); letter-spacing: 0.16em; text-align: center; width: min(16rem, 100%); }
.btn { min-height: 44px; padding: 0 18px; border: 1px solid var(--ink); background: var(--ink); color: var(--paper); box-shadow: var(--depth-control); }
.btn.ghost { background: var(--surface-raised); color: var(--ink); border-color: var(--edge-line); box-shadow: var(--depth-control); }
.pending { width: min(420px, 100%); display: grid; gap: 12px; }
.card { border: 1px solid var(--edge-line); background: var(--surface-raised); box-shadow: var(--depth-card); padding: 16px; display: grid; gap: 10px; justify-items: center; }
/* safe-area-exempt: .frame 投屏客页全屏铺底 */
.frame { position: fixed; inset: 0; border: 0; width: 100%; height: 100%; background: #fff; }
.bar { position: fixed; top: 0; right: 0; z-index: 2; padding: max(10px, var(--safe-top, env(safe-area-inset-top, 0px))) 10px 10px; display: flex; gap: 8px; flex-wrap: wrap; }
.speech-bar { position: fixed; top: 0; left: 0; z-index: 2; padding: max(10px, var(--safe-top, env(safe-area-inset-top, 0px))) 10px 10px; }
.dock { position: fixed; bottom: 0; left: 0; right: 0; z-index: 2; padding: 10px 10px max(10px, var(--safe-bottom, env(safe-area-inset-bottom, 0px))); display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
.xfer-progress { position: fixed; left: 50%; bottom: 72px; transform: translateX(-50%); width: min(28rem, calc(100% - 32px)); z-index: 3; display: grid; gap: 10px; padding: 12px 14px; background: var(--surface-raised); border: 1px solid var(--edge-line); box-shadow: var(--depth-float); text-align: left; }
.xfer-track { height: 8px; border: 1px solid var(--edge-line-soft); background: rgba(15, 23, 42, 0.035); box-shadow: var(--depth-inset); overflow: hidden; }
.xfer-fill { height: 100%; background: var(--ink); width: 0; }
.hidden { display: none !important; }
.url { word-break: break-all; font-size: 0.85rem; color: var(--muted); max-width: 28rem; }
`,Ce=`
${be()}
${_e()}
function createSessionStore(prefix) {
  var snap = {}
  function load() { try { snap = JSON.parse(sessionStorage.getItem(prefix) || '{}') || {} } catch (e) { snap = {} } }
  function save() { try { sessionStorage.setItem(prefix, JSON.stringify(snap)) } catch (e) {} }
  load()
  window.addEventListener('message', function (ev) {
    var d = ev.data
    if (!d || d.source !== 'sepzok-display-app') return
    if (d.type === 'ready') ev.source.postMessage({ source: 'sepzok-display-store', type: 'snapshot', snapshot: snap }, '*')
    else if (d.type === 'set') { snap[d.key] = d.value; save() }
    else if (d.type === 'remove') { delete snap[d.key]; save() }
    else if (d.type === 'clear') { snap = {}; save() }
  })
  return {
    replace: function (next) {
      snap = next && typeof next === 'object' ? Object.assign({}, next) : {}
      save()
    }
  }
}
`;function we(e){let t=JSON.stringify({apiBase:String(e.apiBase||``).replace(/\/$/,``)});return`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>投到大屏</title>
  ${I()}
  <style>${Se}</style>
</head>
<body>
  <div class="app"><div class="stage">
    <h1>投到大屏</h1>
    <p class="lead" id="lead">输入手机上的核对码。</p>
    <input class="desk" id="desk" inputmode="numeric" autocomplete="one-time-code" maxlength="8" />
    <button class="btn" type="button" id="go">打开大屏</button>
  </div></div>
  <script>
  var BOOT = ${t}
  function go(code) { location.replace((BOOT.apiBase || '') + '/v1/display/r/' + encodeURIComponent(code)) }
  async function main() {
    var input = document.getElementById('desk')
    var btn = document.getElementById('go')
    var lead = document.getElementById('lead')
    btn.addEventListener('click', async function () {
      var code = String(input.value || '').replace(/\\s/g, '')
      if (!code) { lead.textContent = '请输入核对码'; return }
      btn.disabled = true
      try {
        var res = await fetch((BOOT.apiBase || '') + '/v1/display/desk', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deskCode: code })
        })
        var data = await res.json()
        if (!res.ok || !data.code || data.ownerToken || data.claimNonce) {
          throw new Error(data.message || '核对码不正确')
        }
        go(data.code)
      } catch (err) {
        lead.textContent = String(err.message || err)
        btn.disabled = false
      }
    })
  }
  main()
  <\/script>
</body>
</html>`}function Te(e){let t=JSON.stringify({apiBase:String(e.apiBase||``).replace(/\/$/,``),code:e.code,claimUrl:e.claimUrl||``,cloudApiBase:e.cloudApiBase||null});return`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <title>投到大屏</title>
  ${I()}
  <style>${Se}</style>
</head>
<body>
  <div class="app" id="app">
    <section class="stage" id="wait">
      <h1>投到大屏</h1>
      <p class="lead">用随造扫码。扫码只是申请，还要在这台电脑上核对四位数字并点允许。</p>
      <img class="qr" id="qr" alt="" />
      <p class="code" id="nonce"></p>
      <p class="url" id="claimUrl"></p>
    </section>
    <section class="stage hidden" id="idle">
      <h1>投到大屏</h1>
      <p class="lead">已经暂停等待。</p>
      <button class="btn" type="button" id="resumeWait">继续等待</button>
    </section>
    <section class="stage hidden" id="pending">
      <h1>有人要投屏</h1>
      <p class="lead">看自己手机上的四位数字，点对应那一行。</p>
      <div class="pending" id="pendingList"></div>
    </section>
    <section class="stage hidden" id="hold">
      <h1>等对方选出应用</h1>
      <p class="lead">已经允许。应用马上会出现在这台大屏上。</p>
    </section>
    <iframe class="frame hidden" id="frame" sandbox="${xe}" title="投屏应用"></iframe>
    <div class="speech-bar" id="speechBar">
      <button class="btn ghost" type="button" id="speechToggle">设备内语音</button>
    </div>
    <div class="bar hidden" id="endBar">
      <button class="btn ghost" type="button" id="busyHint">投屏进行中</button>
      <button class="btn hidden" type="button" id="resumeCast">继续</button>
    </div>
    <div class="dock hidden" id="dock">
      <input class="hidden" id="pcFile" type="file" />
      <button class="btn ghost" type="button" id="sendFile">传给手机</button>
    </div>
    <div class="xfer-progress hidden" id="xferProgress" role="progressbar" aria-valuemin="0" aria-valuemax="100">
      <p class="lead" id="xferProgressLead"></p>
      <div class="xfer-track"><div class="xfer-fill" id="xferProgressFill"></div></div>
    </div>
  </div>
  <script>
  var BOOT = ${t}
  ${Ce}
  var displayStore = createSessionStore('pocket-display-store:' + BOOT.code)
  function $(id) { return document.getElementById(id) }
  function setXferProgress(ratio, label) {
    var box = $('xferProgress')
    if (!box) return
    var pct = Math.round(Math.max(0, Math.min(1, Number(ratio) || 0)) * 100)
    box.classList.remove('hidden')
    box.setAttribute('aria-valuenow', String(pct))
    var text = String(label || '正在接收 {percent}%').replace('{percent}', String(pct))
    box.setAttribute('aria-label', text)
    $('xferProgressLead').textContent = text
    $('xferProgressFill').style.width = pct + '%'
  }
  function hideXferProgress() {
    var box = $('xferProgress')
    if (box) box.classList.add('hidden')
  }
  function xferRatioFromState(xfer) {
    if (!xfer) return 0
    if (xfer.status === 'ready') return 1
    var total = Number(xfer.totalBytes) || 0
    var got = Number(xfer.receivedBytes) || 0
    return total > 0 ? Math.min(1, got / total) : 0
  }
  function headers(extra) {
    return Object.assign({ 'Content-Type': 'application/json' }, extra || {})
  }
  function api(path, opts) {
    var next = Object.assign({ credentials: 'same-origin' }, opts || {})
    return fetch((BOOT.apiBase || '') + path, next)
  }
  var castGen = 0
  var ticking = false
  var lastXfer = ''
  var lastCastBlob = ''
  var lastLivePkg = null
  var speechOn = false
  var speechBusy = false
  var speechGen = 0
  function setSpeechLabel(extra) {
    var btn = $('speechToggle')
    if (!btn) return
    if (extra) { btn.textContent = extra; return }
    if (speechBusy) btn.textContent = '正在准备语音'
    else if (speechOn) btn.textContent = '关闭设备内语音'
    else btn.textContent = '设备内语音'
  }
  function persistSpeech(on) {
    try {
      if (on) localStorage.setItem('sepzok-display-speech', '1')
      else localStorage.removeItem('sepzok-display-speech')
    } catch (e) {}
  }
  function applyLivePkg(pkg) {
    lastLivePkg = pkg
    var html = buildGuestSrcdoc(pkg, BOOT.cloudApiBase, { speech: speechOn })
    if (lastCastBlob) { try { URL.revokeObjectURL(lastCastBlob) } catch (e) {} }
    lastCastBlob = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    var frame = $('frame')
    try { frame.removeAttribute('srcdoc') } catch (e) {}
    frame.src = lastCastBlob
    ;['wait','pending','hold','idle'].forEach(function (k) { $(k).classList.add('hidden') })
    frame.classList.remove('hidden')
    $('endBar').classList.remove('hidden')
    $('dock').classList.remove('hidden')
  }
  function turnSpeechOn() {
    if (speechBusy || speechOn) return
    if (!window.__sepzokDisplaySpeech || typeof window.__sepzokDisplaySpeech.prepare !== 'function') {
      setSpeechLabel('语音没准备好')
      return
    }
    var gen = ++speechGen
    speechBusy = true
    setSpeechLabel()
    window.__sepzokDisplaySpeech.prepare(function (ratio) {
      if (gen !== speechGen) return
      setSpeechLabel('正在准备语音 ' + Math.round((Number(ratio) || 0) * 100) + '%')
    }).then(function () {
      if (gen !== speechGen) return
      speechOn = true
      speechBusy = false
      persistSpeech(true)
      setSpeechLabel()
      if (lastLivePkg) applyLivePkg(lastLivePkg)
    }).catch(function (err) {
      if (gen !== speechGen) return
      speechBusy = false
      speechOn = false
      persistSpeech(false)
      var name = err && err.name ? String(err.name) : ''
      var msg = err && err.message ? String(err.message) : ''
      if (name === 'AbortError' || msg === '已取消') {
        setSpeechLabel()
        return
      }
      setSpeechLabel('语音没准备好')
      showPushError(err)
    })
  }
  function turnSpeechOff() {
    speechGen += 1
    speechOn = false
    speechBusy = false
    persistSpeech(false)
    if (window.__sepzokDisplaySpeech && window.__sepzokDisplaySpeech.teardown) {
      window.__sepzokDisplaySpeech.teardown()
    }
    setSpeechLabel()
    if (lastLivePkg) applyLivePkg(lastLivePkg)
  }
  function wipeCast() {
    castGen += 1
    lastXfer = ''
    lastLivePkg = null
    displayStore.replace({})
    try { sessionStorage.removeItem('pocket-display-store:' + BOOT.code) } catch (e) {}
    if (lastCastBlob) {
      try { URL.revokeObjectURL(lastCastBlob) } catch (e) {}
      lastCastBlob = ''
    }
    hideXferProgress()
    var frame = $('frame')
    if (!frame) return
    try { frame.srcdoc = '' } catch (e) {}
    try { frame.removeAttribute('srcdoc') } catch (e) {}
    try { frame.src = 'about:blank' } catch (e) {}
  }
  function show(id) {
    wipeCast()
    ;['wait','pending','hold','idle'].forEach(function (k) { $(k).classList.toggle('hidden', k !== id) })
    $('frame').classList.add('hidden')
    $('endBar').classList.add('hidden')
    $('dock').classList.add('hidden')
  }
  function revealHold() {
    var frame = $('frame')
    var src = frame.getAttribute('src') || ''
    var live = !frame.classList.contains('hidden') && ((src && src !== 'about:blank') || frame.getAttribute('srcdoc'))
    if (live) return
    ;['wait','pending','idle'].forEach(function (k) { $(k).classList.add('hidden') })
    $('hold').classList.remove('hidden')
  }
  async function loadState() {
    var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/state', { headers: headers() })
    if (!res.ok) throw new Error('投屏已经结束')
    return res.json()
  }
  async function approve(requestId) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/approve', {
      method: 'POST', headers: headers(), body: JSON.stringify({ requestId: requestId })
    })
  }
  async function deny(requestId) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/deny', {
      method: 'POST', headers: headers(), body: JSON.stringify({ requestId: requestId })
    })
  }
  function renderPending(list) {
    var box = $('pendingList')
    box.innerHTML = ''
    ;(list || []).forEach(function (row) {
      var card = document.createElement('div')
      card.className = 'card'
      var n = document.createElement('div')
      n.className = 'match'
      n.textContent = row.matchCode
      var actions = document.createElement('div')
      actions.className = 'row'
      if (row.requestId) {
        var ok = document.createElement('button')
        ok.className = 'btn'
        ok.type = 'button'
        ok.textContent = '允许'
        ok.addEventListener('click', function () {
          approve(row.requestId).catch(function (e) {
            $('wait').querySelector('.lead').textContent = String(e.message || e)
          })
        })
        var no = document.createElement('button')
        no.className = 'btn ghost'
        no.type = 'button'
        no.textContent = '拒绝'
        no.addEventListener('click', function () {
          deny(row.requestId).catch(function (e) {
            $('wait').querySelector('.lead').textContent = String(e.message || e)
          })
        })
        actions.appendChild(ok)
        actions.appendChild(no)
      } else {
        var p = document.createElement('p')
        p.className = 'lead'
        p.textContent = '请在打开大屏的这台电脑上点允许'
        actions.appendChild(p)
      }
      card.appendChild(n)
      card.appendChild(actions)
      box.appendChild(card)
    })
  }
  async function fetchPackageText(ticket) {
    var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/package?ticket=' + encodeURIComponent(ticket || ''), {
      headers: headers()
    })
    var data = await res.json()
    if (!res.ok) throw new Error(data.message || '拉包失败')
    if (typeof data.packageText === 'string' && data.packageText) return data.packageText
    var total = Number(data.total) || 0
    if (total < 1) throw new Error('还没有应用包')
    var parts = []
    for (var i = 0; i < total; i++) {
      var rowRes = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/package?ticket=' + encodeURIComponent(ticket || '') + '&index=' + i, {
        headers: headers()
      })
      var row = await rowRes.json()
      if (!rowRes.ok) throw new Error(row.message || '拉包失败')
      parts.push(String(row.data || ''))
      setXferProgress((i + 1) / total, '正在接收 {percent}%')
    }
    return parts.join('')
  }
  async function runPackage(ticket) {
    var gen = castGen
    setXferProgress(0, '正在接收 {percent}%')
    var packageText = await fetchPackageText(ticket)
    if (gen !== castGen) return
    var live = await loadState()
    if (gen !== castGen || live.status !== 'occupied' || !live.hasPackage || live.packageTicket !== ticket) return
    var pkg = JSON.parse(packageText)
    var storage = {}
    if (pkg.displayStorage && typeof pkg.displayStorage === 'object' && !Array.isArray(pkg.displayStorage)) {
      Object.keys(pkg.displayStorage).forEach(function (key) {
        if (typeof pkg.displayStorage[key] === 'string') storage[key] = pkg.displayStorage[key]
      })
    }
    displayStore.replace(storage)
    applyLivePkg(pkg)
    hideXferProgress()
  }
  function bytesToB64(bytes) {
    var out = []
    var step = 0x8000
    for (var i = 0; i < bytes.length; i += step) {
      out.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)))
    }
    return btoa(out.join(''))
  }
  function b64ToBytes(raw) {
    var bin = atob(String(raw || ''))
    var bytes = new Uint8Array(bin.length)
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes
  }
  async function fetchXferEntries(xfer) {
    var rows = []
    var total = Math.max(1, (xfer.files || []).length)
    for (var i = 0; i < (xfer.files || []).length; i++) {
      setXferProgress(i / total, '正在接收 {percent}%')
      var meta = xfer.files[i]
      var res = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/file?uploadId=' + encodeURIComponent(xfer.uploadId) + '&path=' + encodeURIComponent(meta.path) + '&ticket=' + encodeURIComponent(xfer.ticket || ''), { headers: headers() })
      var data = await res.json()
      if (!res.ok) throw new Error(data.message || '拉文件失败')
      rows.push({ path: meta.path, encoding: meta.encoding === 'base64' ? 'base64' : 'utf8', data: String(data.data || '') })
      setXferProgress((i + 1) / total, '正在接收 {percent}%')
    }
    return rows
  }
  function entriesToTextFiles(rows) {
    var files = {}
    rows.forEach(function (row) {
      if (row.path === '__sepzok/display-storage.json') return
      files[row.path] = row.encoding === 'base64' ? new TextDecoder().decode(b64ToBytes(row.data)) : row.data
    })
    return files
  }
  async function ackXfer(xfer) {
    await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/ack', {
      method: 'POST', headers: headers(), body: JSON.stringify({ uploadId: xfer.uploadId })
    })
  }
  async function runCastXfer(xfer) {
    var gen = castGen
    var rows = await fetchXferEntries(xfer)
    if (gen !== castGen) return
    var files = entriesToTextFiles(rows)
    var storage = {}
    rows.forEach(function (row) {
      if (row.path !== '__sepzok/display-storage.json') return
      try {
        var parsed = JSON.parse(row.encoding === 'base64' ? new TextDecoder().decode(b64ToBytes(row.data)) : row.data)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) storage = parsed
      } catch (e) {}
    })
    applyLivePkg({ app: { files: files, entry: files['index.html'] ? 'index.html' : Object.keys(files)[0] }, displayStorage: storage })
    await ackXfer(xfer)
    hideXferProgress()
  }
  async function takeFileXfer(xfer) {
    var rows = await fetchXferEntries(xfer)
    rows.forEach(function (row) {
      var payload = row.encoding === 'base64' ? b64ToBytes(row.data) : row.data
      var a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([payload], { type: 'application/octet-stream' }))
      a.download = row.path.split('/').pop() || xfer.name || 'file'
      a.click()
    })
    await ackXfer(xfer)
    hideXferProgress()
  }
  async function handleXfer(xfer) {
    if (!xfer || xfer.status !== 'ready' || xfer.direction !== 'to-pc') return
    var key = xfer.uploadId + ':' + xfer.kind
    if (key === lastXfer) return
    lastXfer = key
    try {
      if (xfer.kind === 'cast') await runCastXfer(xfer)
      else if (xfer.kind === 'file') await takeFileXfer(xfer)
    } catch (e) {
      lastXfer = ''
      hideXferProgress()
      showPushError(e)
    }
  }
  async function pushXfer(kind, name, files, appId, extra) {
    extra = extra || {}
    var encodings = extra.encodings || {}
    var sizes = extra.sizes || {}
    var metas = Object.keys(files).map(function (path) {
      var encoding = encodings[path] === 'base64' ? 'base64' : 'utf8'
      var bytes = sizes[path] != null ? sizes[path] : (encoding === 'base64' ? Math.floor(files[path].length * 3 / 4) : new TextEncoder().encode(files[path]).length)
      return { path: path, bytes: bytes, encoding: encoding }
    })
    var begin = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/begin', {
      method: 'POST', headers: headers(), body: JSON.stringify({
        kind: kind, direction: 'to-phone', name: name, appId: appId || '', files: metas
      })
    })
    var data = await begin.json()
    if (!begin.ok) throw new Error(data.message || '传输出不去')
    var uploadId = data.uploadId
    var chunk = 16000
    var paths = Object.keys(files)
    var jobs = 0
    for (var c = 0; c < paths.length; c++) jobs += Math.max(1, Math.ceil(files[paths[c]].length / chunk))
    var sent = 0
    setXferProgress(0, '正在发给手机 {percent}%')
    for (var i = 0; i < paths.length; i++) {
      var path = paths[i]
      var text = files[path]
      var total = Math.max(1, Math.ceil(text.length / chunk))
      for (var index = 0; index < total; index++) {
        await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/chunk', {
          method: 'POST', headers: headers(), body: JSON.stringify({
            uploadId: uploadId, path: path, index: index, total: total,
            data: text.slice(index * chunk, (index + 1) * chunk)
          })
        })
        sent += 1
        setXferProgress(sent / Math.max(1, jobs), '正在发给手机 {percent}%')
      }
    }
    var done = await api('/v1/display/r/' + encodeURIComponent(BOOT.code) + '/xfer/commit', {
      method: 'POST', headers: headers(), body: JSON.stringify({ uploadId: uploadId })
    })
    if (!done.ok) throw new Error('传输没完成')
    hideXferProgress()
  }
  function showPushError(e) {
    var msg = String(e.message || e)
    var hint = $('busyHint')
    if (hint) hint.textContent = msg
    var hold = $('hold').querySelector('.lead')
    if (hold) hold.textContent = msg
  }
  $('speechToggle').addEventListener('click', function () {
    if (speechOn || speechBusy) turnSpeechOff()
    else turnSpeechOn()
  })
  try {
    if (localStorage.getItem('sepzok-display-speech') === '1') turnSpeechOn()
  } catch (e) {}
  $('sendFile').addEventListener('click', function () { $('pcFile').click() })
  $('pcFile').addEventListener('change', function () {
    var file = $('pcFile').files && $('pcFile').files[0]
    if (!file) return
    file.arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf)
      var files = {}
      files[file.name] = bytesToB64(bytes)
      var encodings = {}
      encodings[file.name] = 'base64'
      var sizes = {}
      sizes[file.name] = bytes.length
      return pushXfer('file', file.name, files, '', { encodings: encodings, sizes: sizes })
    }).catch(function (e) { hideXferProgress(); showPushError(e) })
  })
  var lastTicket = ''
  var DISPLAY_GUEST_POLL_MS = 800
  var DISPLAY_GUEST_WAIT_IDLE_MS = ${fe}
  var DISPLAY_GUEST_PENDING_IDLE_MS = ${L}
  var DISPLAY_GUEST_OCCUPIED_POLL_MS = ${z}
  var DISPLAY_GUEST_OCCUPIED_IDLE_MS = ${R}
  ${V.toString()}
  ${B.toString()}
  var lastStatus = ''
  var unchangedKey = ''
  var unchangedSince = 0
  var pollInterval = DISPLAY_GUEST_POLL_MS
  var pollTimer = 0
  var holdIdle = false
  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = 0 }
  }
  function hideOccupiedContinue() {
    var button = $('resumeCast')
    if (button) button.classList.add('hidden')
  }
  function showOccupiedContinue() {
    hideOccupiedContinue()
    $('resumeCast').classList.remove('hidden')
    $('endBar').classList.remove('hidden')
  }
  function pauseWait() {
    holdIdle = true
    stopPoll()
    hideOccupiedContinue()
    show('idle')
  }
  function armInterval(ms) {
    if (pollTimer && pollInterval === ms) return
    pollInterval = ms
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = setInterval(tick, pollInterval)
  }
  function startPoll() {
    holdIdle = false
    hideOccupiedContinue()
    unchangedKey = ''
    unchangedSince = 0
    lastStatus = ''
    stopPoll()
    pollInterval = DISPLAY_GUEST_POLL_MS
    pollTimer = setInterval(tick, pollInterval)
    tick()
  }
  function noteState(key) {
    if (key !== unchangedKey) {
      unchangedKey = key
      unchangedSince = Date.now()
    }
    if (!unchangedSince) unchangedSince = Date.now()
  }
  function applyPlan(plan) {
    if (plan.pause) {
      pollInterval = plan.intervalMs
      hideOccupiedContinue()
      stopPoll()
      return
    }
    if (plan.stop) {
      pollInterval = plan.intervalMs
      holdIdle = true
      stopPoll()
      if (lastStatus === 'occupied') showOccupiedContinue()
      else pauseWait()
      return
    }
    holdIdle = false
    hideOccupiedContinue()
    armInterval(plan.intervalMs)
  }
  function occupiedStateKey(st) {
    var xfer = st.xfer || {}
    return displayGuestOccupiedStateKey(st)
      + '|' + String(xfer.status || '')
      + '|' + String(xfer.direction || '')
      + '|' + String(xfer.uploadId || '')
      + '|' + String(Number(xfer.receivedBytes) || 0)
  }
  $('qr').addEventListener('error', function () { $('qr').classList.add('hidden') })
  $('resumeWait').addEventListener('click', function () { startPoll() })
  $('resumeCast').addEventListener('click', function () { startPoll() })
  async function tick() {
    if (ticking) return
    if (document.hidden && lastStatus === 'occupied' && !holdIdle) {
      stopPoll()
      return
    }
    ticking = true
    try {
      var st = await loadState()
      lastStatus = st.status || ''
      if (st.claimNonce) {
        $('nonce').textContent = st.claimNonce
        $('qr').classList.remove('hidden')
        $('qr').src = (BOOT.apiBase || '') + '/v1/display/r/' + encodeURIComponent(BOOT.code) + '/qr.svg'
      }
      $('claimUrl').textContent = BOOT.claimUrl
      var stateKey = st.status === 'occupied'
        ? occupiedStateKey(st)
        : String(st.status || '')
      noteState(stateKey)
      var plan = displayGuestPollPlan({
        status: st.status,
        pageHidden: document.hidden === true,
        unchangedMs: Date.now() - unchangedSince
      })
      if (st.status === 'waiting') {
        lastTicket = ''
        if (plan.stop) { pauseWait(); return }
        show('wait')
      } else if (st.status === 'pending') {
        lastTicket = ''
        if (plan.stop) { pauseWait(); return }
        show('pending')
        renderPending(st.pending)
      } else if (st.status === 'occupied') {
        $('dock').classList.remove('hidden')
        $('endBar').classList.remove('hidden')
        if (st.xfer && st.xfer.status === 'uploading' && st.xfer.direction === 'to-pc') {
          revealHold()
          setXferProgress(xferRatioFromState(st.xfer), '正在接收 {percent}%')
        } else if (st.xfer && st.xfer.status === 'ready' && st.xfer.direction === 'to-pc') {
          await handleXfer(st.xfer)
        } else if (st.packageProgress && !st.hasPackage) {
          revealHold()
          setXferProgress(Number(st.packageProgress.ratio) || 0, '正在接收 {percent}%')
        } else if (st.hasPackage && st.packageTicket && st.packageTicket !== lastTicket) {
          lastTicket = st.packageTicket
          await runPackage(st.packageTicket)
        } else if (!st.hasPackage && !st.xfer) {
          lastTicket = ''
          hideXferProgress()
          if (!$('frame').getAttribute('src') || $('frame').classList.contains('hidden')) show('hold')
        }
      }
      applyPlan(plan)
    } catch (err) {
      lastTicket = ''
      lastStatus = 'waiting'
      noteState('waiting')
      var errorPlan = displayGuestPollPlan({
        status: 'waiting',
        pageHidden: false,
        unchangedMs: Date.now() - unchangedSince
      })
      if (errorPlan.stop) { pauseWait(); return }
      show('wait')
      $('wait').querySelector('.lead').textContent = String(err.message || err)
      applyPlan(errorPlan)
    } finally {
      ticking = false
    }
  }
  startPoll()
  document.addEventListener('visibilitychange', function () {
    if (holdIdle) return
    if (document.hidden) {
      if (lastStatus === 'occupied') stopPoll()
      return
    }
    if (!pollTimer) {
      pollTimer = setInterval(tick, pollInterval)
      tick()
    }
  })
  window.addEventListener('pagehide', function () { stopPoll(); wipeCast() })
  <\/script>
</body>
</html>`}function Ee(e){let t=!!e.occupied,n=S(e.code),r=t?`已经有人在用`:`用随造打开`,i=t?`这块大屏已经有人在投。等对方结束后再扫新码。`:`打开随造扫这个码。扫码只是申请，还要电脑点允许。`;return`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${r}</title>
  ${I()}
  <style>${Se}</style>
</head>
<body>
  <div class="app">
    <div class="stage">
      <h1>${r}</h1>
      <p class="lead">${i}</p>
      <p class="code">${n}</p>
    </div>
  </div>
</body>
</html>`}function De(){return{landingHtml:we({apiBase:``}),guestHtml:Te({apiBase:``,code:`__CODE__`,claimUrl:`__CLAIM_URL__`,cloudApiBase:null}),claimHtml:Ee({code:`__CODE__`,occupied:!1})}}function Z(e,t={}){let n=y(`displayLanRpc`,e,JSON.stringify(t));if(n==null)throw Error(_(`errors.display.bridgeUnavailable`));let r;try{r=JSON.parse(n)}catch{throw Error(_(`errors.display.bridgeInvalidJson`))}if(typeof r?.ok!=`boolean`||typeof r?.status!=`number`)throw Error(_(`errors.display.bridgeInvalidEnvelope`));return r.body&&typeof r.body==`object`||(r.body={}),r}function Q(e){if(!e.ok)throw Error(e.body.error||_(`errors.display.failedHttp`,{status:e.status}));return e.body}function Oe(){return{kind:`native-bridge`,async isAvailable(){try{return Q(Z(`available`)).available===!0}catch{return!1}},async start(){await v(`nearby_wifi`);let e=De(),t=Q(Z(`start`,{landingHtml:e.landingHtml,guestHtml:e.guestHtml,claimHtml:e.claimHtml})),n=String(t.lanUrl||``),r=String(t.loopbackUrl||``),i=Number(t.port||0);if(!n||!r||!i)throw Error(_(`errors.display.lanStartFailed`));return{lanUrl:n,loopbackUrl:r,port:i}},async status(){let e=Q(Z(`status`));return{available:e.available===!0,listening:e.listening===!0,lanUrl:e.lanUrl==null?void 0:String(e.lanUrl),loopbackUrl:e.loopbackUrl==null?void 0:String(e.loopbackUrl),port:e.port==null?void 0:Number(e.port),roomCode:e.roomCode==null?null:String(e.roomCode),deskCode:e.deskCode==null?null:String(e.deskCode),claimNonce:e.claimNonce==null?null:String(e.claimNonce),phase:e.phase==null?void 0:String(e.phase)}},async stop(){Q(Z(`stop`))}}}function ke(e){return{kind:`unavailable`,async isAvailable(){return!1},async start(){throw Error(e)},async status(){return{available:!1,listening:!1}},async stop(){}}}var Ae=`/__sepzok_display_lan`;async function je(e,t){let n=`${Ae}/${e}`,r=e===`available`||e===`status`?{method:`GET`}:{method:`POST`,headers:{"Content-Type":`application/json`},body:JSON.stringify(t||{})},i;try{i=await fetch(n,r)}catch{throw Error(_(`errors.display.lanWebOnly`))}let a={};try{a=await i.json()}catch{a={}}if(!i.ok)throw Error(String(a.error||a.message||_(`errors.display.lanStartFailed`)));return a}function Me(){return{kind:`preview`,async isAvailable(){try{return(await je(`available`)).available===!0}catch{return!1}},async start(){let e=await je(`start`,De()),t=String(e.lanUrl||``),n=String(e.loopbackUrl||``),r=Number(e.port||0);if(!t||!n||!r)throw Error(_(`errors.display.lanStartFailed`));return{lanUrl:t,loopbackUrl:n,port:r}},async status(){try{let e=await je(`status`);return{available:e.available===!0,listening:e.listening===!0,lanUrl:e.lanUrl==null?void 0:String(e.lanUrl),loopbackUrl:e.loopbackUrl==null?void 0:String(e.loopbackUrl),port:e.port==null?void 0:Number(e.port),roomCode:e.roomCode==null?null:String(e.roomCode),deskCode:e.deskCode==null?null:String(e.deskCode),claimNonce:e.claimNonce==null?null:String(e.claimNonce),phase:e.phase==null?void 0:String(e.phase)}}catch{return{available:!1,listening:!1}}},async stop(){try{await je(`stop`)}catch{return}}}}var Ne=null;function Pe(){if(Ne!=null)return Ne;try{return!1}catch{return!1}}function Fe(){return b(`displayLanRpc`)?Oe():Pe()?Me():ke(_(`errors.display.lanWebOnly`))}function Ie(){if(!b(`displayLanRpc`))return null;try{let e=Q(Z(`takeIncoming`));return e.kind!==`file`||!e.fileName?{ok:!1}:{ok:!0,fileName:String(e.fileName),where:e.where===`pictures`?`pictures`:`downloads`}}catch{return{ok:!1}}}function Le(){return async(e,t={})=>{let n={},r=t.headers;if(r&&typeof r==`object`&&!Array.isArray(r)){if(r instanceof Headers)r.forEach((e,t)=>{n[t]=e});else for(let[e,t]of Object.entries(r))typeof t==`string`&&(n[e]=t)}let i=Z(`http`,{method:String(t.method||`GET`),path:e,headers:n,body:typeof t.body==`string`?t.body:``});return{status:i.status,data:i.body}}}var Re=[`192.168`,`10.0`,`10.1`,`172.16`,`10.10`,`172.17`,`10.20`,`172.20`],ze=1e7,Be=6777216;function Ve(e){let t=String(e||``).trim().split(`.`);if(t.length!==4)return null;let n=t.map(e=>Number(e));return n.some(e=>!Number.isInteger(e)||e<0||e>255)?null:[n[0],n[1],n[2],n[3]]}function He(e,t,n,r){return(e<<24|t<<16|n<<8|r)>>>0}function Ue(e){let t=String(e||``).replace(/\D/g,``);return t.length===6?`${t.slice(0,3)} ${t.slice(3)}`:t.length===8?`${t.slice(0,4)} ${t.slice(4)}`:t}function We(e){let t=Ve(e);if(!t)return null;let n=Re.indexOf(`${t[0]}.${t[1]}`);if(n>=0){let e=t[2]*256+t[3];return`${n}${String(e).padStart(5,`0`)}`}if(t[0]===10){let e=He(0,t[1],t[2],t[3]);return e<ze?`8${String(e).padStart(7,`0`)}`:`9${String(e-ze).padStart(7,`0`)}`}if(t[0]===172&&t[1]>=16&&t[1]<=31){let e=t[1]-16<<16|t[2]<<8|t[3];return`9${String(Be+e).padStart(7,`0`)}`}return null}function Ge(e){try{return We(new URL(e).hostname)}catch{return null}}var Ke=/token|secret|password|passwd|passphrase|apikey|api[_-]?key|authorization|bearer|credential|refresh|private[_-]?key|access[_-]?key|session/i,qe=/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/,Je=/^sk-[A-Za-z0-9]{20,}$/,Ye=/-----BEGIN [A-Z ]*PRIVATE KEY-----/;function Xe(e){return Ke.test(String(e||``))}function Ze(e){let t=String(e||``);return!!(qe.test(t.trim())||Je.test(t.trim())||Ye.test(t))}function Qe(e){let t={};if(!e)return t;let n=Object.keys(e).sort(),r=0,i=0;for(let a of n){if(i>=200)break;if(!a||a.length>200||Xe(a))continue;let n=String(e[a]??``);if(n.length>65536||Ze(n))continue;let o=r+a.length+n.length;o>524288||(t[a]=n,r=o,i+=1)}return t}function $e(e,t){return{...e,app:{...e.app,messages:[],createPrompt:void 0,appSpec:void 0},displayStorage:Qe(t)}}async function et(e){return JSON.stringify($e(p(e),await r(e.id)))}function tt(e){if(!e||typeof e!=`object`)return null;let t=e;if(t.status!==`uploading`&&t.status!==`ready`)return null;let n=Math.max(0,Number(t.receivedBytes)||0),r=Math.max(0,Number(t.totalBytes)||0);return{direction:t.direction===`to-phone`?`to-phone`:`to-pc`,status:t.status,receivedBytes:n,totalBytes:r,ratio:r>0?Math.min(1,n/r):+(t.status===`ready`)}}function nt(e){if(!e||typeof e!=`object`)return null;let t=e;if(t.status!==`ready`)return null;let n=Array.isArray(t.files)?t.files.map(e=>{if(!e||typeof e!=`object`)return null;let t=e,n=String(t.path||``);return n?{path:n,bytes:Number(t.bytes)||0,encoding:A(t.encoding)}:null}).filter(e=>!!e):[];return{uploadId:String(t.uploadId||``),kind:t.kind,direction:t.direction===`to-phone`?`to-phone`:`to-pc`,name:String(t.name||``),appId:t.appId==null?void 0:String(t.appId),status:`ready`,files:n,ticket:String(t.ticket||``)}}async function rt(e,t){let n=k(t.app);if(t.kind===`cast`){let e={};try{e=Qe(await r(t.app.id))}catch{e={}}n.push({path:oe,text:JSON.stringify(e)})}let i={name:t.app.name,appId:t.app.id,files:n.map(e=>({path:e.path,bytes:new TextEncoder().encode(e.text).byteLength,encoding:`utf8`}))},{uploadId:a}=await e.beginXfer({code:t.code,claimToken:t.claimToken,kind:t.kind,direction:`to-pc`,name:t.app.name,appId:t.app.id,files:i.files}),o=0,s=Math.max(1,n.length);for(let r of n)await e.putXferText({code:t.code,claimToken:t.claimToken,uploadId:a,path:r.path,text:r.text}),o+=1,t.onProgress?.({sentChunks:o,totalChunks:s,ratio:o/s});await e.commitXfer({code:t.code,claimToken:t.claimToken,uploadId:a})}async function it(e,t){let n=t.fileName.replace(/\\/g,`/`).split(`/`).pop()||`file`,r=d(t.bytes),{uploadId:i}=await e.beginXfer({code:t.code,claimToken:t.claimToken,kind:`file`,direction:`to-pc`,name:n,files:[{path:n,bytes:t.bytes.byteLength,encoding:`base64`}]});await e.putXferText({code:t.code,claimToken:t.claimToken,uploadId:i,path:n,text:r,onProgress:t.onProgress}),await e.commitXfer({code:t.code,claimToken:t.claimToken,uploadId:i})}async function at(e,t){let n=await ot(e,t);if(!n)return null;if(n.kind!==`file`)return await e.ackXfer({code:t.code,uploadId:n.uploadId,claimToken:t.claimToken}),null;let r={},i=Math.max(1,n.files.length);t.onProgress?.({sentChunks:0,totalChunks:i,ratio:0});let a=0;for(let o of n.files){let s=await e.getXferFile({code:t.code,uploadId:n.uploadId,path:o.path,ticket:n.ticket,claimToken:t.claimToken});r[o.path]=s,a+=1,t.onProgress?.({sentChunks:a,totalChunks:i,ratio:a/i})}let o=n.files[0],s=o?.path||n.name||`file`;return{kind:`file`,fileName:s.split(`/`).pop()||`file`,bytes:j(r[s]||r[Object.keys(r)[0]]||``,o?.encoding),uploadId:n.uploadId}}async function ot(e,t){let{offer:n}=await st(e,t);return n}async function st(e,t){let n=await e.getState(t.code),r=nt(n.xfer),i=tt(n.xfer);return{offer:r&&r.direction===`to-phone`&&r.uploadId?r:null,watch:i&&i.direction===`to-phone`?i:null}}var $=E();function ct({apps:e,onBack:r,onGoSettings:d}){let f=ae(),p=(e,t=``)=>w(e,t,{kind:`host`,tags:[`display-cast`]}),h=(0,D.useMemo)(()=>te(),[]),[g,_]=(0,D.useState)(h.path===`cloud`||h.code?`cloud-scan`:`lan-wait-pc`),v=(0,D.useMemo)(()=>{let e=ne()?.replace(/\/$/,``);return e?`${e}/v1/display`:``},[]),[y,b]=(0,D.useState)(``),[x,S]=(0,D.useState)(!1),[E,O]=(0,D.useState)(h.code||``),[oe,se]=(0,D.useState)(``),[k,A]=(0,D.useState)(``),[j,M]=(0,D.useState)(``),[ce,N]=(0,D.useState)(``),[P,F]=(0,D.useState)(!1),[de,I]=(0,D.useState)(``),[fe,L]=(0,D.useState)(!1),[R,z]=(0,D.useState)(null),B=(0,D.useRef)(null),V=(0,D.useRef)(null),pe=(0,D.useRef)(h.seedAppId||``),H=(0,D.useRef)(null),U=(0,D.useRef)(0),W=(0,D.useRef)(null),G=(0,D.useRef)(null),K=(0,D.useRef)(!1),q=(0,D.useRef)(!1),J=(0,D.useRef)(null),me=(0,D.useMemo)(()=>m(e),[e]);function he(){J.current!=null&&window.clearInterval(J.current),W.current!=null&&window.clearInterval(W.current),G.current!=null&&window.clearInterval(G.current),J.current=null,W.current=null,G.current=null}(0,D.useEffect)(()=>()=>{he(),H.current?.()},[]),(0,D.useEffect)(()=>{h.path===`cloud`||h.code?_e(h.code):Y()},[]);function ge(){U.current+=1,J.current!=null&&window.clearInterval(J.current),J.current=null,H.current?.(),H.current=null,A(``),M(``),N(``),F(!1)}async function _e(e){b(``),ge();let t=ne(),n=re();if(!t||!n)_(`cloud-login`);else{if(B.current=ue(t),V.current={path:`cloud`,code:``},e){let t=C(e);if(t){await X(t);return}}_(`cloud-scan`)}}async function Y(){let e=++U.current;b(``),S(!0);try{let n=Fe(),r=await n.isAvailable();if(e!==U.current)return;if(!r){_(`lan-unavailable`);return}let i=await n.start();if(e!==U.current){n.stop();return}H.current=()=>{n.stop()},B.current=ue(i.loopbackUrl,n.kind===`native-bridge`?Le():le(i.loopbackUrl)),V.current={path:`lan`,code:``},A(i.lanUrl),M(Ge(i.lanUrl)||``),F(!0),_(`lan-wait-pc`);try{let t=await n.status();e===U.current&&N(t.deskCode||``)}catch(t){e===U.current&&b(T(t,{tags:[`DisplayCastView`]}))}J.current=window.setInterval(()=>{(async()=>{if(!t()&&e===U.current&&V.current?.path===`lan`)try{let t=await n.status();if(e!==U.current||V.current?.path!==`lan`)return;F(t.listening===!0),t.lanUrl&&(A(t.lanUrl),M(Ge(t.lanUrl)||``)),N(t.deskCode||``),t.roomCode&&V.current&&!V.current.code&&await X(t.roomCode)}catch(t){if(e!==U.current)return;b(T(t,{tags:[`DisplayCastView`]}))}})()},1500)}catch(t){if(e!==U.current)return;b(p(t)),_(`lan-unavailable`)}finally{S(!1)}}async function X(e){let n=B.current;if(n){S(!0),b(``);try{let r=await n.request(e);V.current={path:V.current?.path||`cloud`,code:e,requestId:r.requestId},se(r.matchCode),_(`wait-approve`),J.current!=null&&window.clearInterval(J.current),J.current=window.setInterval(()=>{t()||ve()},1200)}catch(e){b(p(e))}finally{S(!1)}}}async function ve(){let e=B.current,t=V.current;if(e&&t?.requestId)try{let n=await e.getRequest(t.requestId);if(n.status===`approved`&&n.claimToken){t.claimToken=n.claimToken,J.current!=null&&window.clearInterval(J.current),J.current=null,ye();let e=pe.current?me.find(e=>e.id===pe.current):null;e?t.path===`lan`?await xe(e):await Ce(e):t.path===`lan`?_(`hub`):(_(`hub`),L(!0))}else(n.status===`denied`||n.status===`expired`)&&(J.current!=null&&window.clearInterval(J.current),J.current=null,b(p(n.status===`denied`?f(`display.cast.denied`):f(`display.cast.expired`))),t.requestId=void 0,t.path===`lan`&&t.code?await X(t.code):(t.code=``,_(`cloud-scan`)))}catch(e){b(T(e,{tags:[`DisplayCastView`]}))}}function ye(){W.current!=null&&window.clearInterval(W.current),W.current=window.setInterval(()=>{if(t())return;let e=B.current,n=V.current;e&&n?.claimToken&&n.code&&e.heartbeat(n.code,n.claimToken).catch(()=>void 0)},2e4),G.current!=null&&window.clearInterval(G.current),G.current=window.setInterval(()=>{t()||V.current?.path===`lan`&&be()},800),V.current?.path===`lan`&&be()}async function be(){let e=B.current,t=V.current;if(e&&t?.claimToken&&t.code&&t.path===`lan`&&!K.current){K.current=!0;try{let{offer:n,watch:r}=await st(e,{code:t.code,claimToken:t.claimToken});if(r&&!q.current?z({role:`receive`,ratio:r.ratio}):!n&&!q.current&&z(null),!n)return;if(n.kind===`file`){let e=Ie();if(e?.ok&&e.fileName){q.current||z(null),b(f(`display.cast.fileReceivedAt`,{name:e.fileName,where:e.where===`pictures`?f(`display.cast.wherePictures`):f(`display.cast.whereDownloads`)}));return}}let i=await at(e,{code:t.code,claimToken:t.claimToken,onProgress:e=>{q.current||z({role:`receive`,ratio:e.ratio})}});if(!i){q.current||z(null);return}q.current||z(null);let a=new ArrayBuffer(i.bytes.byteLength);new Uint8Array(a).set(i.bytes);let o=new Blob([a],{type:`application/octet-stream`}),s=URL.createObjectURL(o),c=document.createElement(`a`);c.href=s,c.download=i.fileName,c.click(),URL.revokeObjectURL(s),await e.ackXfer({code:t.code,uploadId:i.uploadId,claimToken:t.claimToken}),b(f(`display.cast.fileReceived`,{name:i.fileName}))}catch(e){q.current||z(null),b(T(e,{tags:[`DisplayCastView`]}))}finally{K.current=!1}}}async function xe(e){let t=await n(e.id);if(!t){b(p(f(`errors.home.appNotFound`)));return}let r=B.current,i=V.current;if(!r||!i?.claimToken||!i.code)b(p(f(`display.cast.needApprove`)));else if(i.path!==`lan`)await Ce(t);else{S(!0),q.current=!0,b(``),z({role:`send`,ratio:0});try{await rt(r,{code:i.code,claimToken:i.claimToken,app:t,kind:`cast`,onProgress:e=>z({role:`send`,ratio:e.ratio})}),I(t.name),z(null),_(`casting`)}catch(e){b(p(e)),z(null)}finally{q.current=!1,S(!1)}}}async function Se(e){let t=B.current,n=V.current;if(!t||!n?.claimToken||!n.code)b(p(f(`display.cast.needApprove`)));else{S(!0),q.current=!0,b(``),z({role:`send`,ratio:0});try{let r=new Uint8Array(await e.arrayBuffer());if(r.byteLength>268435456)throw Error(f(`display.cast.fileTooLarge`));await it(t,{code:n.code,claimToken:n.claimToken,fileName:e.name,bytes:r,onProgress:e=>z({role:`send`,ratio:e.ratio})}),z(null),b(f(`display.cast.fileSent`)),_(`hub`)}catch(e){b(p(e)),z(null)}finally{q.current=!1,S(!1)}}}async function Ce(e){let t=await n(e.id);if(!t){b(p(f(`errors.home.appNotFound`)));return}let r=B.current,i=V.current;if(!r||!i?.claimToken||!i.code)b(p(f(`display.cast.needApprove`)));else{S(!0),q.current=!0,b(``),z({role:`send`,ratio:0});try{let e=await et(t),n=await r.putPackage({code:i.code,claimToken:i.claimToken,packageText:e,appName:t.name,onProgress:e=>z({role:`send`,ratio:e.ratio})});I(n.appName||t.name),z(null),_(`casting`)}catch(e){b(p(e)),z(null)}finally{q.current=!1,S(!1)}}}async function we(){let e=B.current,t=V.current;if(e&&t?.claimToken&&t.code)try{await e.release(t.code,t.claimToken)}catch{}he(),H.current?.(),H.current=null,B.current=null;let n=t?.path;V.current=null,se(``),A(``),M(``),N(``),F(!1),I(``),q.current=!1,z(null),n===`cloud`?_(`cloud-scan`):Y()}async function Te(){b(``);try{let e=await ie();if(e.cancelled)return;let t=C(e.rawValue||``);if(!t){b(p(f(`display.cast.badCode`)));return}await X(t)}catch(e){b(p(e))}}return(0,$.jsx)(`div`,{className:`page settings-page display-cast`,children:(0,$.jsx)(u,{title:f(`display.cast.title`),onBack:()=>{we().then(()=>{ee(),r()})},children:(0,$.jsxs)(`div`,{className:`settings-stack display-cast-body`,children:[y?(0,$.jsx)(`p`,{className:`display-cast-error`,children:y}):null,g===`cloud-login`?(0,$.jsxs)(c,{footer:f(`display.cast.needLogin`),children:[(0,$.jsx)(s,{title:f(`display.cast.goSettings`),onClick:d}),(0,$.jsx)(s,{title:f(`display.cast.back`),onClick:()=>void Y()})]}):null,g===`cloud-scan`?(0,$.jsxs)(c,{title:f(`display.cast.group.connect`),hint:f(`display.cast.cloudLead`),children:[(0,$.jsx)(s,{title:f(`display.cast.scan`),disabled:x,onClick:()=>void Te()}),(0,$.jsx)(o,{label:f(`display.cast.codeLabel`),children:(0,$.jsx)(a,{value:E,onChange:e=>O(e.target.value),autoCapitalize:`none`,autoCorrect:`off`,spellCheck:!1})}),(0,$.jsx)(s,{title:f(`display.cast.connect`),disabled:x,onClick:()=>{let e=C(E);e?X(e):b(p(f(`display.cast.badCode`)))}})]}):null,g===`lan-unavailable`?(0,$.jsxs)(c,{footer:f(`display.cast.lanUnavailable`),children:[(0,$.jsx)(s,{title:f(`display.cast.goOnline`),disabled:x,onClick:()=>void _e()}),(0,$.jsx)(s,{title:f(`display.cast.back`),onClick:r})]}):null,g===`lan-wait-pc`?(0,$.jsxs)(c,{title:f(`display.cast.group.lan`),hint:f(`display.cast.lanLead`),footer:f(P?`display.cast.lanReady`:`display.cast.lanNotReady`),children:[P&&j?(0,$.jsxs)(l,{children:[(0,$.jsx)(`p`,{className:`settings-pref-label`,children:f(`display.cast.codeLabel`)}),(0,$.jsx)(`p`,{className:`display-cast-match`,children:Ue(j)})]}):null,P&&ce?(0,$.jsxs)(l,{children:[(0,$.jsx)(`p`,{className:`settings-pref-label`,children:f(`display.cast.deskCode`)}),(0,$.jsx)(`p`,{className:`display-cast-match`,"aria-label":f(`display.cast.deskCode`),children:ce})]}):null,(0,$.jsx)(s,{title:f(`display.cast.copyCode`),disabled:!P||!j&&!k,onClick:()=>void navigator.clipboard?.writeText(j||k)}),k||v?(0,$.jsxs)(`details`,{className:`settings-disclosure display-cast-addresses`,children:[(0,$.jsx)(`summary`,{children:f(`display.cast.addresses`)}),k?(0,$.jsx)(`p`,{className:`display-cast-url`,children:k}):null,v?(0,$.jsx)(`p`,{className:`display-cast-url`,children:v}):null,k?(0,$.jsx)(s,{title:f(`display.cast.copyUrl`),onClick:()=>void navigator.clipboard?.writeText(k)}):null]}):null,(0,$.jsx)(s,{title:f(`display.cast.goOnline`),disabled:x,onClick:()=>void _e()})]}):null,g===`wait-approve`?(0,$.jsx)(c,{footer:f(`display.cast.waitApprove`),children:(0,$.jsx)(l,{children:(0,$.jsx)(`p`,{className:`display-cast-match`,children:oe})})}):null,g===`hub`?(0,$.jsxs)($.Fragment,{children:[(0,$.jsxs)(c,{footer:f(`display.cast.hubLead`),children:[(0,$.jsx)(s,{title:f(`display.cast.actionCast`),disabled:x,onClick:()=>L(!0)}),(0,$.jsx)(s,{title:f(`display.cast.actionFiles`),disabled:x,onClick:()=>_(`pick-file`)})]}),(0,$.jsx)(c,{children:(0,$.jsx)(s,{title:f(`display.cast.end`),danger:!0,disabled:x,onClick:()=>void we()})})]}):null,g===`pick-file`?(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`input`,{id:`display-cast-file`,className:`display-cast-file-hidden`,type:`file`,disabled:x,onChange:e=>{let t=e.target.files?.[0];t&&Se(t)}}),(0,$.jsxs)(c,{footer:f(`display.cast.pickFile`),children:[(0,$.jsx)(s,{title:f(`display.cast.chooseFile`),disabled:x,onClick:()=>document.getElementById(`display-cast-file`)?.click()}),(0,$.jsx)(s,{title:f(`display.cast.back`),onClick:()=>_(`hub`)})]})]}):null,fe?(0,$.jsx)(i,{title:f(`display.cast.actionCast`),apps:me,emptyTitle:f(`display.cast.emptyLibrary`),hint:f(`display.cast.pickApp`),busy:x,onPick:([e])=>{e&&(L(!1),xe(e))},onCancel:()=>L(!1)}):null,R==null?null:(0,$.jsxs)(`div`,{className:`display-cast-progress`,role:`progressbar`,"aria-valuemin":0,"aria-valuemax":100,"aria-valuenow":Math.round(R.ratio*100),"aria-label":f(R.role===`receive`?`display.cast.receiving`:`display.cast.sending`,{percent:String(Math.round(R.ratio*100))}),children:[(0,$.jsx)(`p`,{className:`settings-section-preview`,children:f(R.role===`receive`?`display.cast.receiving`:`display.cast.sending`,{percent:String(Math.round(R.ratio*100))})}),(0,$.jsx)(`div`,{className:`display-cast-progress-track`,children:(0,$.jsx)(`div`,{className:`display-cast-progress-fill`,style:{width:`${Math.round(R.ratio*100)}%`}})})]}),g===`casting`?(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(c,{footer:f(`display.cast.casting`,{name:de}),children:(0,$.jsx)(s,{title:f(`display.cast.swap`),disabled:x,onClick:()=>V.current?.path===`lan`?_(`hub`):L(!0)})}),(0,$.jsx)(c,{children:(0,$.jsx)(s,{title:f(`display.cast.end`),danger:!0,disabled:x,onClick:()=>void we()})})]}):null]})})})}export{ct as DisplayCastView};