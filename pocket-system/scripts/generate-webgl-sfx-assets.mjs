#!/usr/bin/env node
/**
 * Generate src/lib/presets/webgl-shared/sfxAssets.js
 * Self-authored short PCM WAV data URLs (no third-party samples).
 * Qualities: low(SR=16000, 0.85× dur) | medium(SR=22050).
 *
 * Usage: node scripts/generate-webgl-sfx-assets.mjs
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mulberry32, writeTextIfChanged } from './lib/seeded-random.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'src/lib/presets/webgl-shared/sfxAssets.js')
const random = mulberry32(0x53465831)

function env(t, attack, release, dur) {
  if (t < attack) return t / attack
  if (t > dur - release) return Math.max(0, (dur - t) / release)
  return 1
}

/** Build clip table at sample rate SR with duration scale (1 = medium baseline). */
function buildUrls(SR, durScale) {
  function encodeWav(samples) {
    const n = samples.length
    const dataSize = n * 2
    const buf = Buffer.alloc(44 + dataSize)
    buf.write('RIFF', 0)
    buf.writeUInt32LE(36 + dataSize, 4)
    buf.write('WAVE', 8)
    buf.write('fmt ', 12)
    buf.writeUInt32LE(16, 16)
    buf.writeUInt16LE(1, 20) // PCM
    buf.writeUInt16LE(1, 22) // mono
    buf.writeUInt32LE(SR, 24)
    buf.writeUInt32LE(SR * 2, 28)
    buf.writeUInt16LE(2, 32)
    buf.writeUInt16LE(16, 34)
    buf.write('data', 36)
    buf.writeUInt32LE(dataSize, 40)
    for (let i = 0; i < n; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]))
      buf.writeInt16LE((s * 32767) | 0, 44 + i * 2)
    }
    return 'data:audio/wav;base64,' + buf.toString('base64')
  }

  function synth(duration, fn) {
    const dur = duration * durScale
    const n = Math.floor(SR * dur)
    const samples = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const t = i / SR
      samples[i] = fn(t, i, n, dur)
    }
    return encodeWav(samples)
  }

  return {
    'sfx.pickup': synth(0.18, (t, _i, _n, dur) => {
      const e = env(t, 0.005 * durScale, 0.08 * durScale, dur)
      return (
        e *
        0.35 *
        (Math.sin(2 * Math.PI * (660 + t * 900) * t) * 0.7 +
          Math.sin(2 * Math.PI * 1320 * t) * 0.3)
      )
    }),
    'sfx.step': synth(0.09, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.06 * durScale, dur)
      const noise = random() * 2 - 1
      return e * 0.22 * (noise * 0.65 + Math.sin(2 * Math.PI * 90 * t) * 0.35)
    }),
    'sfx.jump': synth(0.22, (t, _i, _n, dur) => {
      const e = env(t, 0.01 * durScale, 0.1 * durScale, dur)
      const f = 280 + t * 420
      return e * 0.3 * Math.sin(2 * Math.PI * f * t)
    }),
    'sfx.hit': synth(0.16, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.12 * durScale, dur)
      const noise = random() * 2 - 1
      return e * 0.4 * (noise * 0.8 + Math.sin(2 * Math.PI * 120 * t) * 0.2)
    }),
    'sfx.ui_click': synth(0.06, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.04 * durScale, dur)
      return e * 0.25 * Math.sin(2 * Math.PI * 880 * t)
    }),
    'sfx.win': synth(0.45, (t, _i, _n, dur) => {
      const e = env(t, 0.01 * durScale, 0.15 * durScale, dur)
      const notes = [523.25, 659.25, 783.99]
      const idx = Math.min(2, Math.floor(t / (0.12 * durScale)))
      return e * 0.28 * Math.sin(2 * Math.PI * notes[idx] * t)
    }),
    'sfx.lose': synth(0.4, (t, _i, _n, dur) => {
      const e = env(t, 0.01 * durScale, 0.2 * durScale, dur)
      const f = 220 - t * 120
      return e * 0.28 * Math.sin(2 * Math.PI * f * t)
    }),
    'sfx.coin': synth(0.2, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.1 * durScale, dur)
      return (
        e *
        0.32 *
        (Math.sin(2 * Math.PI * 988 * t) + Math.sin(2 * Math.PI * 1318 * t) * 0.5)
      )
    }),
    'sfx.zone': synth(0.35, (t, _i, _n, dur) => {
      const e = env(t, 0.02 * durScale, 0.15 * durScale, dur)
      const noise = random() * 2 - 1
      return e * 0.22 * (Math.sin(2 * Math.PI * 70 * t) * 0.5 + noise * 0.5)
    }),
    'sfx.loot': synth(0.22, (t, _i, _n, dur) => {
      const e = env(t, 0.005 * durScale, 0.1 * durScale, dur)
      return e * 0.3 * Math.sin(2 * Math.PI * (520 + t * 600) * t)
    }),
    'sfx.fire': synth(0.12, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.08 * durScale, dur)
      const noise = random() * 2 - 1
      return e * 0.38 * (noise * 0.7 + Math.sin(2 * Math.PI * 180 * t) * 0.3)
    }),
    'sfx.eliminated': synth(0.5, (t, _i, _n, dur) => {
      const e = env(t, 0.01 * durScale, 0.2 * durScale, dur)
      return e * 0.3 * Math.sin(2 * Math.PI * (160 - t * 80) * t)
    }),
    'sfx.countdown': synth(0.1, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.05 * durScale, dur)
      return e * 0.28 * Math.sin(2 * Math.PI * 440 * t)
    }),
    'sfx.reload': synth(0.28, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.08 * durScale, dur)
      const click = Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 40)
      const slide = Math.sin(2 * Math.PI * (220 - t * 80) * t) * 0.45
      const noise = (random() * 2 - 1) * Math.exp(-t * 12) * 0.25
      return e * 0.34 * (click * 0.55 + slide + noise)
    }),
    'sfx.dash': synth(0.22, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.1 * durScale, dur)
      const whoosh = (random() * 2 - 1) * Math.exp(-t * 8)
      const tone = Math.sin(2 * Math.PI * (400 + t * 900) * t) * 0.4
      return e * 0.32 * (whoosh * 0.7 + tone)
    }),
    'sfx.heal': synth(0.4, (t, _i, _n, dur) => {
      const e = env(t, 0.01 * durScale, 0.15 * durScale, dur)
      const a = Math.sin(2 * Math.PI * 523.25 * t)
      const b = Math.sin(2 * Math.PI * 659.25 * t) * 0.6
      const shimmer = Math.sin(2 * Math.PI * 1046.5 * t) * Math.exp(-t * 4) * 0.35
      return e * 0.28 * (a * 0.5 + b * 0.35 + shimmer)
    }),
    'sfx.block': synth(0.18, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.1 * durScale, dur)
      const clang = Math.sin(2 * Math.PI * 980 * t) * Math.exp(-t * 18)
      const body = Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t * 10)
      const grit = (random() * 2 - 1) * Math.exp(-t * 20) * 0.35
      return e * 0.38 * (clang * 0.55 + body * 0.35 + grit)
    }),
    'sfx.menu_open': synth(0.14, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.06 * durScale, dur)
      const up = Math.sin(2 * Math.PI * (520 + t * 1200) * t)
      const soft = Math.sin(2 * Math.PI * 780 * t) * 0.4
      return e * 0.26 * (up * 0.7 + soft)
    }),
    'sfx.whoosh': synth(0.26, (t, _i, _n, dur) => {
      const e = env(t, 0.005 * durScale, 0.12 * durScale, dur)
      const band = (random() * 2 - 1) * Math.sin(2 * Math.PI * (200 + t * 600) * t)
      const air = Math.sin(2 * Math.PI * (90 + t * 40) * t) * 0.3
      return e * 0.3 * (band * 0.75 + air)
    }),
    'sfx.explosion_soft': synth(0.55, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.25 * durScale, dur)
      const boom = Math.sin(2 * Math.PI * (70 - t * 40) * t) * Math.exp(-t * 3)
      const crack = (random() * 2 - 1) * Math.exp(-t * 8) * 0.55
      const rumble = Math.sin(2 * Math.PI * 40 * t) * Math.exp(-t * 2) * 0.4
      return e * 0.4 * (boom * 0.45 + crack + rumble)
    }),
    'sfx.ui_confirm': synth(0.12, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.05 * durScale, dur)
      const a = Math.sin(2 * Math.PI * 880 * t)
      const b = Math.sin(2 * Math.PI * 1174.66 * t) * 0.55
      return e * 0.27 * (a * 0.6 + b)
    }),
    'sfx.discover': synth(0.42, (t, _i, _n, dur) => {
      const e = env(t, 0.008 * durScale, 0.14 * durScale, dur)
      const a = Math.sin(2 * Math.PI * 523.25 * t)
      const b = Math.sin(2 * Math.PI * 783.99 * t) * 0.65
      const c = Math.sin(2 * Math.PI * 1046.5 * t) * Math.exp(-t * 4) * 0.4
      return e * 0.28 * (a * 0.4 + b * 0.35 + c)
    }),
    'sfx.collect': synth(0.22, (t, _i, _n, dur) => {
      const e = env(t, 0.002 * durScale, 0.1 * durScale, dur)
      const sparkle =
        Math.sin(2 * Math.PI * (880 + t * 1400) * t) * 0.55 +
        Math.sin(2 * Math.PI * 1320 * t) * 0.35
      return e * 0.3 * sparkle
    }),
    'sfx.soft_hit': synth(0.12, (t, _i, _n, dur) => {
      const e = env(t, 0.001 * durScale, 0.08 * durScale, dur)
      const soft = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 16)
      const tick = (random() * 2 - 1) * Math.exp(-t * 24) * 0.3
      return e * 0.32 * (soft * 0.7 + tick)
    }),
  }
}

const mediumUrls = buildUrls(22050, 1)
// Full low for every medium id (no medium alias). Cap raised in build-asset-kits.
const lowUrls = buildUrls(16000, 0.85)
const byQ = { low: lowUrls, medium: mediumUrls }
const ids = Object.keys(byQ.medium).sort()
const qEntries = ['low', 'medium']
  .map((q) => {
    const qIds = Object.keys(byQ[q]).sort()
    const inner = qIds
      .map((id) => `      ${JSON.stringify(id)}: ${JSON.stringify(byQ[q][id])}`)
      .join(',\n')
    return `    ${JSON.stringify(q)}: {\n${inner}\n    }`
  })
  .join(',\n')

const body = `/**
 * Sepzok WebGL SFX pack — short WAV data URLs for srcdoc sandboxes.
 * Generated by scripts/generate-webgl-sfx-assets.mjs — do not hand-edit URLs.
 * Qualities: low(SR=16000, all clips) · medium(SR=22050).
 * Relative ./sfx.mp3 invalid; use PocketWebGLSfx.url(id) + createPlayer().
 */
;(function (global) {
  var QUALITIES = ['low', 'medium', 'high']
  var URLS_BY_Q = {
${qEntries}
  }
  var IDS = ${JSON.stringify(ids)}

  function resolveQuality(q) {
    var quality = q || 'medium'
    if (QUALITIES.indexOf(quality) < 0) {
      throw new Error('PocketWebGLSfx: 未知 quality「' + quality + '」。可用：' + QUALITIES.join(' | '))
    }
    return quality
  }

  function url(id, opts) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PocketWebGLSfx.url: id 必填')
    }
    var q = resolveQuality(opts && opts.quality)
    if (q === 'high') q = 'medium'
    var u = URLS_BY_Q[q][id]
    if (!u) {
      throw new Error(
        'PocketWebGLSfx: 未知音效 id「' +
          id +
          '」或该 quality 无独立样本。可用：' +
          IDS.join(', '),
      )
    }
    return u
  }

  /**
   * WebAudio player. Call unlock() from a user gesture first.
   * @param {{ quality?: 'low'|'medium'|'high' }} [opts]
   * @returns {{ unlock: function(): void, play: function(string, number=): void, ready: function(): boolean }}
   */
  function createPlayer(opts) {
    var boundQuality = resolveQuality(opts && opts.quality)
    var ctx = null
    var ready = false
    var blocked = false
    var cache = Object.create(null)

    function ensure() {
      if (ready || blocked) return
      try {
        var AC = global.AudioContext || global.webkitAudioContext
        if (!AC) {
          blocked = true
          return
        }
        ctx = new AC()
        if (ctx.state === 'suspended') ctx.resume()
        ready = true
      } catch (e) {
        blocked = true
      }
    }

    function decode(id) {
      if (cache[id]) return Promise.resolve(cache[id])
      ensure()
      if (!ready || !ctx) {
        return Promise.reject(new Error('PocketWebGLSfx: AudioContext 不可用'))
      }
      var raw = url(id, { quality: boundQuality })
      var b64 = raw.split(',')[1]
      var bin = atob(b64)
      var bytes = new Uint8Array(bin.length)
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      return ctx.decodeAudioData(bytes.buffer.slice(0)).then(function (buf) {
        cache[id] = buf
        return buf
      })
    }

    return {
      unlock: function () {
        ensure()
        if (ctx && ctx.state === 'suspended') ctx.resume()
      },
      ready: function () {
        return ready
      },
      play: function (id, gain) {
        // Unknown id must throw synchronously (no silent no-op).
        url(id, { quality: boundQuality })
        ensure()
        if (!ready || !ctx) return
        var g = typeof gain === 'number' ? gain : 0.7
        decode(id)
          .then(function (buf) {
            var src = ctx.createBufferSource()
            var gainNode = ctx.createGain()
            src.buffer = buf
            gainNode.gain.value = g
            src.connect(gainNode)
            gainNode.connect(ctx.destination)
            src.start(0)
          })
          .catch(function () {
            /* decode fail — keep silent, do not fake success */
          })
      },
    }
  }

  global.PocketWebGLSfx = {
    version: 2,
    qualities: QUALITIES.slice(),
    ids: IDS.slice(),
    url: url,
    list: function () {
      return IDS.slice()
    },
    createPlayer: createPlayer,
  }
})(typeof globalThis !== 'undefined' ? globalThis : this)
`

const changed = writeTextIfChanged(OUT, body, 'utf8')
const bytes = Buffer.byteLength(body)
const kb = Math.round(bytes / 1024)
console.log(
  `${changed ? 'Wrote' : 'Unchanged'} ${OUT} (${ids.length} sfx × low+medium, ~${kb} KB)`,
)
const HARD_CAP = 750 * 1024
if (bytes > HARD_CAP) {
  console.error(`FAIL: sfx-core ${bytes} bytes exceeds hard cap ${HARD_CAP}`)
  process.exit(1)
}
