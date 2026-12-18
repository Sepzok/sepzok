import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/** Mulberry32 — deterministic [0, 1) stream from a 32-bit seed. */
export function mulberry32(seed) {
  let a = seed >>> 0
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Write only when bytes change, so generate does not dirty git on no-op. */
export function writeTextIfChanged(path, text, encoding = 'utf8') {
  if (existsSync(path) && readFileSync(path, encoding) === text) return false
  writeFileSync(path, text, encoding)
  return true
}
