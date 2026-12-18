/**
 * Node-only: read seek-bzip from node_modules and wrap it as classic-script text.
 * Do not import this file from the host SPA or guestHtml — WebView has no createRequire.
 * Host/guest pages use guestSpeechBzip.generated.js (node scripts/bake-guest-speech-bzip.mjs).
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const SEEK_DIR = dirname(require.resolve('seek-bzip'))

function wrapCjs(name, src) {
  return (
    'mods[' +
    JSON.stringify(name) +
    ']=(function(module,exports,require){\n' +
    src +
    '\nreturn module.exports;\n})({exports:{}},{},req);\n'
  )
}

/** Classic-script IIFE that sets globalThis.Bunzip = seek-bzip exports. */
export function getSeekBzipBrowserJs() {
  const bitreader = readFileSync(join(SEEK_DIR, 'bitreader.js'), 'utf8')
  const stream = readFileSync(join(SEEK_DIR, 'stream.js'), 'utf8')
  const crc32 = readFileSync(join(SEEK_DIR, 'crc32.js'), 'utf8')
  const index = readFileSync(join(SEEK_DIR, 'index.js'), 'utf8').replace(
    "var pjson = require('../package.json');",
    'var pjson = { version: "2.0.0", license: "MIT" };',
  )
  return (
    '(function(){\n' +
    'function Buffer(n){var u=new Uint8Array(n);u.copy=function(dest,ds,ss,se){dest.set(this.subarray(ss||0,se==null?this.length:se),ds||0);};u.toString=function(enc){if(enc!=="hex")return Object.prototype.toString.call(this);var s="";for(var i=0;i<this.length;i++)s+=this[i].toString(16).padStart(2,"0");return s;};return u;}\n' +
    'var mods=Object.create(null);\n' +
    'function req(n){if(n==="../package.json")return {version:"2.0.0",license:"MIT"};return mods[n];}\n' +
    wrapCjs('./bitreader', bitreader) +
    wrapCjs('./stream', stream) +
    wrapCjs('./crc32', crc32) +
    wrapCjs('./index', index) +
    'var Bunzip=mods["./index"];\n' +
    'if(typeof globalThis!=="undefined")globalThis.Bunzip=Bunzip;\n' +
    'else if(typeof window!=="undefined")window.Bunzip=Bunzip;\n' +
    '})();\n'
  )
}

export function extractTarBz2Fn() {
  return function extractTarBz2(archive) {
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
        out[path.replace(/^\.\//, '')] = tar.slice(offset, offset + size)
      }
      offset += Math.ceil(size / 512) * 512
    }
    return out
  }
}

export function getExtractTarBz2Js() {
  return extractTarBz2Fn().toString() + '\n'
}
