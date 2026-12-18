/**
 * Path globs where dot-named files and directories match like any other name.
 * `node:path` matchesGlob skips them under `**`, so `dir/**` leaves `dir/.env` behind.
 * Supported: `**` (any depth), `*` (inside one segment), `?` (one character).
 */
const cache = new Map()

function toRegExp(glob) {
  let out = ''
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i]
    if (ch === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') {
        out += '(?:.*/)?'
        i += 2
      } else {
        out += '.*'
        i += 1
      }
    } else if (ch === '*') {
      out += '[^/]*'
    } else if (ch === '?') {
      out += '[^/]'
    } else {
      out += ch.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    }
  }
  return new RegExp(`^${out}$`)
}

export function matchesGlob(path, glob) {
  let re = cache.get(glob)
  if (!re) {
    re = toRegExp(glob)
    cache.set(glob, re)
  }
  return re.test(path)
}
