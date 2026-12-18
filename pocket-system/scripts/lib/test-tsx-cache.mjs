// Share transpilation only. Every test still loads and evaluates its own modules.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

function hash(text) {
  return createHash('sha256').update(text).digest('hex')
}

export function cachedTranspiler(directory, version, compile) {
  const compiler = hash(version + compile.toString())
  let enabled = true
  function disable(error) {
    enabled = false
    console.warn('Test TSX cache disabled:', error.message)
  }

  return (path, source) => {
    if (!enabled) return compile(path, source)
    // Keep one entry per source path, even when editing the file repeatedly.
    const file = join(directory, hash(path))
    const key = compiler + hash(source) + '\n'
    try {
      const entry = readFileSync(file, 'utf8')
      if (entry.startsWith(key)) return entry.slice(key.length)
    } catch (error) {
      if (error.code !== 'ENOENT') disable(error)
    }
    const output = compile(path, source)
    if (enabled) {
      try {
        mkdirSync(directory, { recursive: true })
        const temp = file + '.' + process.pid
        writeFileSync(temp, key + output)
        renameSync(temp, file)
      } catch (error) {
        disable(error)
      }
    }
    return output
  }
}
